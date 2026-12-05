package org.example.edushare.feature.aimoderation.prompt;

import tools.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
public class ModerationPromptService {
    public static final String VERSION = "v1";
    private final ObjectMapper mapper;
    private final String system;
    private final String template;
    private final Map<String, Object> schema;

    public ModerationPromptService(ObjectMapper mapper) throws IOException {
        this.mapper = mapper;
        this.system = read("system-v1.txt") + "\n" + read("policy-v1.txt");
        this.template = read("user-v1.txt");
        this.schema = mapper.readValue(read("schema-v1.json"), Map.class);
    }

    private static String read(String file) throws IOException {
        return new ClassPathResource("ai-moderation/" + file)
                .getContentAsString(StandardCharsets.UTF_8);
    }

    public String system() { return system; }
    public Map<String, Object> schema() { return schema; }

    public String user(Map<String, ?> metadata) {
        try {
            return template.formatted(mapper.writeValueAsString(metadata));
        } catch (RuntimeException exception) {
            throw new IllegalStateException("Cannot serialize moderation metadata", exception);
        }
    }
}
