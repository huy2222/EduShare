package org.example.edushare.feature.aimoderation.provider;

import org.example.edushare.feature.aimoderation.domain.ModerationResult;

public interface AiModerationProvider {
    String providerId();
    ProviderCapabilities capabilities(String model);
    ModerationResult analyzeText(String model, String systemPrompt, String userPrompt);
    ModerationResult analyzePdf(String model, String systemPrompt, String userPrompt, byte[] pdf);
}
