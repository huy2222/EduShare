package org.example.edushare.feature.aimoderation.provider.openai;

import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.domain.ModerationResult;
import org.example.edushare.feature.aimoderation.prompt.ModerationPromptService;
import org.example.edushare.feature.aimoderation.provider.AiModerationProvider;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities.Capability;
import org.example.edushare.feature.aimoderation.provider.ProviderFailure;
import org.example.edushare.feature.aimoderation.service.ModerationJsonValidator;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
public class OpenAiModerationProvider implements AiModerationProvider {
    private static final URI RESPONSES_URI = URI.create("https://api.openai.com/v1/responses");
    private static final long MAX_FILE_BYTES = 50L * 1024 * 1024 - 1;
    private final ModerationSettings settings;
    private final ModerationPromptService prompts;
    private final ModerationJsonValidator validator;
    private final ObjectMapper mapper;
    private HttpClient http;

    @Value("${ai.providers.openai.api-key:}")
    private String apiKey;

    @Autowired
    public OpenAiModerationProvider(ModerationSettings settings, ModerationPromptService prompts,
                                    ModerationJsonValidator validator, ObjectMapper mapper) {
        this(settings, prompts, validator, mapper,
                null);
    }

    OpenAiModerationProvider(ModerationSettings settings, ModerationPromptService prompts,
                              ModerationJsonValidator validator, ObjectMapper mapper, HttpClient http) {
        this.settings = settings;
        this.prompts = prompts;
        this.validator = validator;
        this.mapper = mapper;
        this.http = http;
    }

    @PostConstruct
    void initialize() {
        if (settings.isEnabled() && "openai".equals(settings.getProvider())) {
            if (apiKey == null || apiKey.isBlank()) {
                throw new IllegalStateException("AI_API_KEY (or OPENAI_API_KEY) is required when OpenAI moderation is enabled");
            }
            if (http == null) http = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(15)).build();
        }
    }

    @Override public String providerId() { return "openai"; }

    @Override
    public ProviderCapabilities capabilities(String model) {
        int context = switch (model) {
            case "gpt-5.4-mini" -> 400_000;
            case "gpt-6.1-terra" -> 1_050_000;
            default -> 0;
        };
        if (context == 0) return new ProviderCapabilities(Set.of(), 0, 0, 0, 0, Set.of());
        return new ProviderCapabilities(Set.of(Capability.TEXT_INPUT, Capability.PDF_INPUT,
                Capability.IMAGE_INPUT, Capability.FILE_UPLOAD, Capability.STRUCTURED_OUTPUT),
                MAX_FILE_BYTES, Integer.MAX_VALUE, context, 128_000, Set.of("application/pdf"));
    }

    @Override
    public ModerationResult analyzeText(String model, String systemPrompt, String userPrompt) {
        return analyze(model, systemPrompt, userPrompt, null);
    }

    @Override
    public ModerationResult analyzePdf(String model, String systemPrompt, String userPrompt, byte[] pdf) {
        return analyze(model, systemPrompt, userPrompt, pdf);
    }

    private ModerationResult analyze(String model, String systemPrompt, String userPrompt, byte[] pdf) {
        String payload = requestJson(model, systemPrompt, userPrompt, pdf);
        HttpRequest request = HttpRequest.newBuilder(RESPONSES_URI)
                .timeout(settings.getTimeout())
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
                .build();
        try {
            HttpResponse<String> response = http.send(request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                int status = response.statusCode();
                boolean retryable = status == 408 || status == 409 || status == 425
                        || status == 429 || status >= 500;
                throw new ProviderFailure(retryable, new IllegalStateException("OpenAI HTTP " + status));
            }
            return parseResponse(response.body());
        } catch (IOException exception) {
            throw new ProviderFailure(true, exception);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new ProviderFailure(true, exception);
        }
    }

    String requestJson(String model, String systemPrompt, String userPrompt, byte[] pdf) {
        List<Map<String, Object>> content = new ArrayList<>();
        content.add(Map.of("type", "input_text", "text", userPrompt));
        if (pdf != null) {
            content.add(Map.of("type", "input_file", "filename", "document.pdf",
                    "file_data", "data:application/pdf;base64," + Base64.getEncoder().encodeToString(pdf),
                    "detail", "high"));
        }
        Map<String, Object> format = Map.of("type", "json_schema", "name", "edushare_moderation",
                "strict", true, "schema", strictSchema(prompts.schema()));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("instructions", systemPrompt);
        body.put("input", List.of(Map.of("role", "user", "content", content)));
        body.put("text", Map.of("format", format));
        body.put("max_output_tokens", Math.min(settings.getMaxOutputTokens(), capabilities(model).maxOutputTokens()));
        body.put("store", false);
        body.put("truncation", "disabled");
        return mapper.writeValueAsString(body);
    }

    private static Object strictSchema(Object value) {
        if (value instanceof List<?> list) return list.stream().map(OpenAiModerationProvider::strictSchema).toList();
        if (!(value instanceof Map<?, ?> map)) return value;
        Map<String, Object> copy = new LinkedHashMap<>();
        map.forEach((key, item) -> copy.put(String.valueOf(key), strictSchema(item)));
        if ("object".equals(copy.get("type")) && copy.get("properties") instanceof Map<?, ?> properties) {
            copy.put("additionalProperties", false);
            copy.put("required", new ArrayList<>(properties.keySet()));
            Object page = properties.get("pageNumber");
            if (page instanceof Map<?, ?> pageMap) {
                @SuppressWarnings("unchecked") Map<String, Object> pageSchema = (Map<String, Object>) pageMap;
                pageSchema.put("type", List.of("integer", "null"));
            }
        }
        return copy;
    }

    ModerationResult parseResponse(String body) {
        try {
            if (body == null || body.length() > 200_000) throw new IllegalArgumentException("Invalid OpenAI response");
            JsonNode root = mapper.readTree(body);
            if (!"completed".equals(text(root.get("status")))) {
                throw new IllegalArgumentException("Incomplete OpenAI response");
            }
            JsonNode output = root.get("output");
            if (output == null || !output.isArray()) throw new IllegalArgumentException("Missing OpenAI output");
            String json = null;
            for (JsonNode item : output) {
                if (!"message".equals(text(item.get("type")))) continue;
                JsonNode parts = item.get("content");
                if (parts == null || !parts.isArray()) continue;
                for (JsonNode part : parts) {
                    if ("output_text".equals(text(part.get("type")))) {
                        if (json != null) throw new IllegalArgumentException("Multiple OpenAI outputs");
                        json = text(part.get("text"));
                    }
                }
            }
            if (json == null) throw new IllegalArgumentException("Missing OpenAI JSON output");
            JsonNode usage = root.get("usage");
            return validator.parse(json, integer(usage, "input_tokens"), integer(usage, "output_tokens"));
        } catch (RuntimeException exception) {
            if (exception instanceof IllegalArgumentException invalid) throw invalid;
            throw new IllegalArgumentException("Invalid OpenAI response", exception);
        }
    }

    private static String text(JsonNode node) {
        return node != null && node.isTextual() ? node.textValue() : null;
    }

    private static Integer integer(JsonNode node, String field) {
        if (node == null || !node.isObject()) return null;
        JsonNode value = node.get(field);
        return value != null && value.isIntegralNumber() ? value.intValue() : null;
    }
}
