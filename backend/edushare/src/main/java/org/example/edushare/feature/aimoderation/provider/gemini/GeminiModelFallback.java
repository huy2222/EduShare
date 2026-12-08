package org.example.edushare.feature.aimoderation.provider.gemini;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.stream.Stream;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.domain.ModerationResult;
import org.example.edushare.feature.aimoderation.provider.ProviderFailure;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

final class GeminiModelFallback {
    private static final Logger log = LoggerFactory.getLogger(GeminiModelFallback.class);
    private static final ZoneId PACIFIC = ZoneId.of("America/Los_Angeles");
    private final ModerationSettings settings;
    private final Clock clock;
    private final Map<String, Instant> limitedUntil = new ConcurrentHashMap<>();

    GeminiModelFallback(ModerationSettings settings) {
        this(settings, Clock.systemUTC());
    }

    GeminiModelFallback(ModerationSettings settings, Clock clock) {
        this.settings = settings;
        this.clock = clock;
    }

    List<String> models(String primary) {
        String fallbacks = settings.getFallbackModels() == null ? "" : settings.getFallbackModels();
        return Stream.concat(Stream.of(primary), Arrays.stream(fallbacks.split(",")))
                .filter(value -> value != null && !value.isBlank())
                .map(String::trim)
                .distinct()
                .toList();
    }

    ModerationResult run(String primary, Function<String, ModerationResult> analyze) {
        RuntimeException lastFailure = null;
        int attempts = 0;
        for (String model : models(primary)) {
            if (attempts >= settings.getMaxModelsPerAnalysis()) break;
            if (clock.instant().isBefore(limitedUntil.getOrDefault(model, Instant.EPOCH))) continue;
            attempts++;
            try {
                return analyze.apply(model).withModel(model);
            } catch (RuntimeException failure) {
                if (!canUseAnotherModel(failure)) throw new ProviderFailure(false, failure);
                if (isRateLimit(failure)) limitedUntil.put(model, rateLimitEnds(failure));
                lastFailure = failure;
                log.warn("Gemini model {} failed; trying another configured model if available ({})",
                        model, failure.getClass().getSimpleName());
            }
        }
        throw new ProviderFailure(false, lastFailure == null
                ? new IllegalStateException("No Gemini model is currently available") : lastFailure);
    }

    private Instant rateLimitEnds(RuntimeException failure) {
        String detail = detail(failure);
        if (detail.contains("per day") || detail.contains("per_day")
                || detail.contains("daily") || detail.contains("rpd")) {
            return ZonedDateTime.now(clock).withZoneSameInstant(PACIFIC).toLocalDate()
                    .plusDays(1).atStartOfDay(PACIFIC).toInstant();
        }
        return clock.instant().plus(Duration.ofMinutes(5));
    }

    private static boolean canUseAnotherModel(RuntimeException failure) {
        if (failure instanceof InvalidOutput) return true;
        String detail = detail(failure);
        if (hasStatus(detail, 400) || hasStatus(detail, 401) || hasStatus(detail, 403)) return false;
        if (hasStatus(detail, 404)) return detail.contains("model");
        if (detail.contains("max_tokens") || detail.contains("max tokens")) return true;
        if (detail.contains("resource_exhausted") || hasStatus(detail, 408)
                || hasStatus(detail, 429) || hasStatus(detail, 500)
                || hasStatus(detail, 502) || hasStatus(detail, 503) || hasStatus(detail, 504)) return true;
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            String name = cause.getClass().getSimpleName();
            if (name.contains("Timeout") || name.contains("ServerException")
                    || name.contains("IOException")) return true;
        }
        return false;
    }

    private static boolean isRateLimit(RuntimeException failure) {
        String detail = detail(failure);
        return hasStatus(detail, 429) || detail.contains("resource_exhausted");
    }

    private static boolean hasStatus(String detail, int status) {
        return detail.matches("(?s).*?(?<!\\d)" + status + "(?!\\d).*?");
    }

    private static String detail(Throwable failure) {
        StringBuilder detail = new StringBuilder();
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause.getMessage() != null) detail.append(' ').append(cause.getMessage());
        }
        return detail.toString().toLowerCase(Locale.ROOT);
    }

    static final class InvalidOutput extends RuntimeException {
        InvalidOutput(Throwable cause) { super("Gemini returned invalid moderation output", cause); }
    }
}
