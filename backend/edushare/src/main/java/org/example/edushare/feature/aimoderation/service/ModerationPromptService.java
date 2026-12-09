package org.example.edushare.feature.aimoderation.service;

import tools.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
public class ModerationPromptService {
    public static final String VERSION = "v2";
    private static final Set<String> SUPPORTED_VERSIONS = Set.of("v1", VERSION);
    private final ObjectMapper mapper;
    private final Map<String, String> systems;
    private final String template;
    private final Map<String, Object> schema;

    public ModerationPromptService(ObjectMapper mapper) throws IOException {
        this.mapper = mapper;
        String base = read("system-v1.txt") + "\n";
        this.systems = Map.of(
                "v1", base + read("policy-v1.txt"),
                VERSION, base + read("policy-v2.txt"));
        this.template = read("user-v1.txt");
        this.schema = mapper.readValue(read("schema-v1.json"), Map.class);
    }

    private static String read(String file) throws IOException {
        return new ClassPathResource("ai-moderation/" + file)
                .getContentAsString(StandardCharsets.UTF_8);
    }

    public static boolean supports(String version) {
        return version != null && SUPPORTED_VERSIONS.contains(version);
    }
    public String system() { return system(VERSION); }
    public String system(String version) {
        String prompt = systems.get(version);
        if (prompt == null) throw new IllegalArgumentException("Unsupported moderation prompt version");
        return prompt;
    }
    public Map<String, Object> schema() { return schema; }

    public String user(Map<String, ?> metadata) {
        try {
            return template.formatted(mapper.writeValueAsString(metadata));
        } catch (RuntimeException exception) {
            throw new IllegalStateException("Cannot serialize moderation metadata", exception);
        }
    }
}
