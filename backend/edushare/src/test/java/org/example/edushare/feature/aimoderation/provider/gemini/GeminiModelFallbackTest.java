package org.example.edushare.feature.aimoderation.provider.gemini;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.domain.ModerationResult;
import org.example.edushare.feature.aimoderation.provider.ProviderFailure;
import org.junit.jupiter.api.Test;

class GeminiModelFallbackTest {
    @Test
    void switchesAfterRateLimitAndSkipsLimitedModelForFollowingJobs() {
        GeminiModelFallback fallback = fallback(2);
        List<String> attempted = new ArrayList<>();

        ModerationResult first = fallback.run("gemini-4-hydrogen", model -> {
            attempted.add(model);
            if (model.equals("gemini-4-hydrogen")) {
                throw new IllegalStateException("HTTP 429 RESOURCE_EXHAUSTED per day");
            }
            return result();
        });
        assertEquals("gemini-3.5-flash-lite", first.modelUsed());
        assertEquals(List.of("gemini-4-hydrogen", "gemini-3.5-flash-lite"), attempted);

        attempted.clear();
        fallback.run("gemini-4-hydrogen", model -> {
            attempted.add(model);
            return result();
        });
        assertEquals(List.of("gemini-3.5-flash-lite"), attempted);
    }

    @Test
    void switchesAfterInvalidModelOutput() {
        GeminiModelFallback fallback = fallback(2);
        ModerationResult analyzed = fallback.run("gemini-4-hydrogen", model -> {
            if (model.equals("gemini-4-hydrogen")) {
                throw new GeminiModelFallback.InvalidOutput(new IllegalArgumentException("Invalid JSON"));
            }
            return result();
        });
        assertEquals("gemini-3.5-flash-lite", analyzed.modelUsed());
    }

    @Test
    void doesNotSpendAnotherAttemptOnInvalidRequest() {
        GeminiModelFallback fallback = fallback(2);
        List<String> attempted = new ArrayList<>();
        ProviderFailure failure = assertThrows(ProviderFailure.class,
                () -> fallback.run("gemini-4-hydrogen", model -> {
                    attempted.add(model);
                    throw new IllegalStateException("HTTP 400 invalid schema");
                }));
        assertFalse(failure.retryable());
        assertEquals(List.of("gemini-4-hydrogen"), attempted);
    }

    @Test
    void stopsAfterConfiguredNumberOfModels() {
        GeminiModelFallback fallback = fallback(2);
        List<String> attempted = new ArrayList<>();
        ProviderFailure failure = assertThrows(ProviderFailure.class,
                () -> fallback.run("gemini-4-hydrogen", model -> {
                    attempted.add(model);
                    throw new IllegalStateException("HTTP 503 unavailable");
                }));
        assertFalse(failure.retryable());
        assertEquals(List.of("gemini-4-hydrogen", "gemini-3.5-flash-lite"), attempted);
    }

    private static GeminiModelFallback fallback(int maxModels) {
        ModerationSettings settings = new ModerationSettings();
        settings.setFallbackModels("gemini-3.5-flash-lite,gemini-3.1-flash-lite");
        settings.setMaxModelsPerAnalysis(maxModels);
        return new GeminiModelFallback(settings,
                Clock.fixed(Instant.parse("2026-12-08T12:00:00Z"), ZoneOffset.UTC));
    }

    private static ModerationResult result() {
        return new ModerationResult("ok", Map.of(), List.of(), "review", 10, 20);
    }
}
