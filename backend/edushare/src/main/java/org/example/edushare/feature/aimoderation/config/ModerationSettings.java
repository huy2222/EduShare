package org.example.edushare.feature.aimoderation.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "ai.moderation")
public class ModerationSettings {
    private boolean enabled;
    private boolean externalTransferAllowed;
    private String provider = "openai";
    private String model = "gpt-5.4-mini";
    private String fallbackModels = "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.6-flash";
    private int maxModelsPerAnalysis = 2;
    private Duration timeout = Duration.ofSeconds(120);
    private int maxRetries = 2;
    private int maxFileSizeMb = 20;
    private int maxPdfPages = 200;
    private int maxOutputTokens = 4096;
    private int maxConcurrentJobs = 2;

    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public boolean isExternalTransferAllowed() { return externalTransferAllowed; }
    public void setExternalTransferAllowed(boolean externalTransferAllowed) {
        this.externalTransferAllowed = externalTransferAllowed;
    }
    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public String getModel() { return model; }
    public void setModel(String model) { this.model = model; }
    public String getFallbackModels() { return fallbackModels; }
    public void setFallbackModels(String fallbackModels) { this.fallbackModels = fallbackModels; }
    public int getMaxModelsPerAnalysis() { return maxModelsPerAnalysis; }
    public void setMaxModelsPerAnalysis(int maxModelsPerAnalysis) {
        this.maxModelsPerAnalysis = maxModelsPerAnalysis;
    }
    public Duration getTimeout() { return timeout; }
    public void setTimeout(Duration timeout) { this.timeout = timeout; }
    public int getMaxRetries() { return maxRetries; }
    public void setMaxRetries(int maxRetries) { this.maxRetries = maxRetries; }
    public int getMaxFileSizeMb() { return maxFileSizeMb; }
    public void setMaxFileSizeMb(int maxFileSizeMb) { this.maxFileSizeMb = maxFileSizeMb; }
    public int getMaxPdfPages() { return maxPdfPages; }
    public void setMaxPdfPages(int maxPdfPages) { this.maxPdfPages = maxPdfPages; }
    public int getMaxOutputTokens() { return maxOutputTokens; }
    public void setMaxOutputTokens(int maxOutputTokens) { this.maxOutputTokens = maxOutputTokens; }
    public int getMaxConcurrentJobs() { return maxConcurrentJobs; }
    public void setMaxConcurrentJobs(int maxConcurrentJobs) { this.maxConcurrentJobs = maxConcurrentJobs; }
}
