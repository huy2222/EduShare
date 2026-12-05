package org.example.edushare.feature.aimoderation.provider;

import jakarta.annotation.PostConstruct;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.springframework.stereotype.Component;

@Component
public class ProviderRegistry {
    private final ModerationSettings settings;
    private final Map<String, AiModerationProvider> providers;

    public ProviderRegistry(ModerationSettings settings, List<AiModerationProvider> providers) {
        this.settings = settings;
        this.providers = providers.stream().collect(Collectors.toUnmodifiableMap(
                AiModerationProvider::providerId, Function.identity()));
    }

    @PostConstruct
    void validate() {
        if (!settings.isEnabled()) return;
        if (!settings.isExternalTransferAllowed()) {
            throw new IllegalStateException("External AI transfer must be explicitly allowed before enabling moderation");
        }
        if (settings.getProvider() == null || settings.getModel() == null
                || settings.getModel().isBlank() || !providers.containsKey(settings.getProvider())) {
            throw new IllegalStateException("AI moderation provider/model is not configured or implemented");
        }
        if (settings.getMaxRetries() < 0 || settings.getMaxFileSizeMb() < 1
                || settings.getMaxPdfPages() < 1 || settings.getMaxOutputTokens() < 1
                || settings.getMaxConcurrentJobs() < 1 || settings.getTimeout() == null
                || settings.getTimeout().isNegative() || settings.getTimeout().isZero()) {
            throw new IllegalStateException("Invalid AI moderation limits");
        }
        ProviderCapabilities capability = selected().capabilities(settings.getModel());
        if (capability == null || capability.supported().isEmpty()
                || !capability.supports(ProviderCapabilities.Capability.STRUCTURED_OUTPUT)
                || capability.maxOutputTokens() < 1) {
            throw new IllegalStateException("AI moderation model is unsupported or has no structured output");
        }
    }

    public AiModerationProvider selected() {
        AiModerationProvider provider = providers.get(settings.getProvider());
        if (provider == null) throw new IllegalStateException("AI moderation provider is not implemented");
        return provider;
    }
}
