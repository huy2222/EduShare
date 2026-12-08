package org.example.edushare.feature.aimoderation.provider.gemini;

import com.google.genai.Client;
import com.google.genai.types.Content;
import com.google.genai.types.GenerateContentConfig;
import com.google.genai.types.GenerateContentResponse;
import com.google.genai.types.FileState;
import com.google.genai.types.HttpOptions;
import com.google.genai.types.Part;
import com.google.genai.types.UploadFileConfig;
import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Set;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.domain.ModerationResult;
import org.example.edushare.feature.aimoderation.prompt.ModerationPromptService;
import org.example.edushare.feature.aimoderation.provider.AiModerationProvider;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities.Capability;
import org.example.edushare.feature.aimoderation.provider.ProviderFailure;
import org.example.edushare.feature.aimoderation.service.ModerationJsonValidator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class GeminiModerationProvider implements AiModerationProvider {
    private final ModerationSettings settings;
    private final ModerationPromptService prompts;
    private final ModerationJsonValidator validator;
    private final GeminiModelFallback fallback;
    @Value("${ai.providers.gemini.api-key:}")
    private String apiKey;
    private Client client;

    public GeminiModerationProvider(ModerationSettings settings, ModerationPromptService prompts,
                                    ModerationJsonValidator validator) {
        this.settings = settings;
        this.prompts = prompts;
        this.validator = validator;
        this.fallback = new GeminiModelFallback(settings);
    }

    @PostConstruct
    void initialize() {
        if (!settings.isEnabled() || !"gemini".equals(settings.getProvider())) return;
        if (apiKey == null || apiKey.isBlank()) throw new IllegalStateException("AI_API_KEY (or GEMINI_API_KEY) is required when Gemini moderation is enabled");
        if (settings.getMaxModelsPerAnalysis() < 1 || settings.getMaxModelsPerAnalysis() > 3) {
            throw new IllegalStateException("AI_MAX_MODELS_PER_ANALYSIS must be between 1 and 3");
        }
        for (String model : fallback.models(settings.getModel())) {
            if (capabilities(model).supported().isEmpty()) {
                throw new IllegalStateException("Unsupported Gemini moderation model: " + model);
            }
        }
        client = Client.builder().apiKey(apiKey)
                .httpOptions(HttpOptions.builder().timeout((int) settings.getTimeout().toMillis()).build())
                .build();
    }

    @Override public String providerId() { return "gemini"; }

    @Override
    public ProviderCapabilities capabilities(String model) {
        // This allowlist records models whose PDF and structured-output support was verified.
        if (Set.of(
                "gemini-4-hydrogen",
                "gemini-3.8-flash",
                "gemini-3.6-flash",
                "gemini-3.5-flash-lite",
                "gemini-3.1-flash-lite",
                "gemini-3-flash-preview",
                "gemini-2.5-flash-lite"
        ).contains(model)) {
            return new ProviderCapabilities(Set.of(Capability.TEXT_INPUT, Capability.PDF_INPUT,
                    Capability.IMAGE_INPUT, Capability.FILE_UPLOAD, Capability.STRUCTURED_OUTPUT),
                    50L * 1024 * 1024, 1000, 1_048_576, 65_536, Set.of("application/pdf"));
        }
        return new ProviderCapabilities(Set.of(), 0, 0, 0, 0, Set.of());
    }

    @Override
    public ModerationResult analyzeText(String model, String systemPrompt, String userPrompt) {
        Content content = Content.fromParts(Part.fromText(userPrompt));
        return fallback.run(model, candidate -> generateOnce(candidate, systemPrompt, content));
    }

    @Override
    public ModerationResult analyzePdf(String model, String systemPrompt, String userPrompt, byte[] pdf) {
        Path temporary = null;
        String uploadedName = null;
        try {
            temporary = Files.createTempFile("edushare-moderation-", ".pdf");
            Files.write(temporary, pdf);
            var uploaded = client.files.upload(temporary.toString(),
                    UploadFileConfig.builder().mimeType("application/pdf").build());
            uploadedName = uploaded.name().orElseThrow();
            String uri = awaitActive(uploadedName, uploaded).uri().orElseThrow();
            Content content = Content.fromParts(
                    Part.fromText(userPrompt), Part.fromUri(uri, "application/pdf"));
            return fallback.run(model, candidate -> generateOnce(candidate, systemPrompt, content));
        } catch (IOException exception) {
            throw new ProviderFailure(true, exception);
        } catch (RuntimeException exception) {
            if (exception instanceof ProviderFailure failure) throw failure;
            throw providerFailure(exception);
        } finally {
            if (uploadedName != null) {
                try { client.files.delete(uploadedName, null); } catch (RuntimeException ignored) { /* Remote expiry is 48 hours. */ }
            }
            if (temporary != null) {
                try { Files.deleteIfExists(temporary); } catch (IOException ignored) { /* OS temp cleanup fallback. */ }
            }
        }
    }

    private com.google.genai.types.File awaitActive(String name, com.google.genai.types.File uploaded) {
        var file = uploaded;
        Instant deadline = Instant.now().plus(settings.getTimeout());
        while (Instant.now().isBefore(deadline)) {
            FileState.Known state = file.state().map(FileState::knownEnum)
                    .orElse(FileState.Known.STATE_UNSPECIFIED);
            if (state == FileState.Known.ACTIVE) return file;
            if (state == FileState.Known.FAILED) throw new ProviderFailure(false,
                    new IllegalStateException("Uploaded PDF processing failed"));
            try {
                Thread.sleep(500);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new ProviderFailure(true, interrupted);
            }
            file = client.files.get(name, null);
        }
        throw new ProviderFailure(true, new IllegalStateException("Uploaded PDF processing timed out"));
    }

    private ModerationResult generateOnce(String model, String systemPrompt, Content content) {
        var config = GenerateContentConfig.builder()
                .systemInstruction(Content.fromParts(Part.fromText(systemPrompt)))
                .responseMimeType("application/json")
                .responseJsonSchema(prompts.schema())
                .candidateCount(1)
                .maxOutputTokens(Math.min(settings.getMaxOutputTokens(), capabilities(model).maxOutputTokens()))
                .build();
        GenerateContentResponse response = client.models.generateContent(model, content, config);
        response.checkFinishReason();
        Integer input = response.usageMetadata().flatMap(value -> value.promptTokenCount()).orElse(null);
        Integer output = response.usageMetadata().flatMap(value -> value.candidatesTokenCount()).orElse(null);
        try {
            return validator.parse(response.text(), input, output);
        } catch (IllegalArgumentException invalid) {
            throw new GeminiModelFallback.InvalidOutput(invalid);
        }
    }

    private static ProviderFailure providerFailure(RuntimeException exception) {
        String name = exception.getClass().getSimpleName();
        String message = exception.getMessage() == null ? "" : exception.getMessage();
        boolean retryable = name.contains("ServerException") || name.contains("IOException")
                || message.contains("429") || message.contains("408") || message.contains("503");
        return new ProviderFailure(retryable, exception);
    }
}
