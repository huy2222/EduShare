package org.example.edushare.feature.aimoderation.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.example.edushare.feature.aimoderation.dto.ModerationResult;
import org.example.edushare.feature.aimoderation.entity.ModerationCheck;
import org.example.edushare.feature.aimoderation.entity.ModerationSeverity;
import org.example.edushare.feature.aimoderation.entity.ModerationSource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
public class ModerationJsonValidator {
    public static final Set<String> CHECKS = Set.of("educationalRelevance", "spam",
            "inappropriateContent", "titleConsistency", "descriptionConsistency",
            "subjectConsistency", "documentTypeConsistency", "personalInformation");
    private final ObjectMapper mapper;

    public ModerationJsonValidator(ObjectMapper mapper) { this.mapper = mapper; }

    public ModerationResult parse(String json, Integer inputTokens, Integer outputTokens) {
        if (json == null || json.length() > 100_000) throw invalid();
        try {
            JsonNode root = mapper.readTree(json);
            if (!root.isObject() || !fields(root).equals(Set.of("summary", "checks", "findings", "recommendation"))) throw invalid();
            String summary = text(root, "summary", 12000);
            String recommendation = text(root, "recommendation", 4000);
            JsonNode checksNode = root.get("checks");
            if (!checksNode.isObject() || !fields(checksNode).equals(CHECKS)) throw invalid();
            Map<String, ModerationCheck> checks = new LinkedHashMap<>();
            for (String key : CHECKS) checks.put(key, ModerationCheck.valueOf(text(checksNode, key, 20)));
            JsonNode findingsNode = root.get("findings");
            if (!findingsNode.isArray() || findingsNode.size() > 100) throw invalid();
            List<ModerationResult.Finding> findings = new ArrayList<>();
            for (JsonNode item : findingsNode) {
                Set<String> allowed = Set.of("category", "severity", "source", "pageNumber", "description", "evidence");
                if (!item.isObject() || !fields(item).containsAll(Set.of("category", "severity", "source", "description", "evidence"))
                        || !allowed.containsAll(fields(item))) throw invalid();
                Integer page = null;
                JsonNode pageNode = item.get("pageNumber");
                if (pageNode != null && !pageNode.isNull()) {
                    if (!pageNode.isIntegralNumber() || pageNode.intValue() < 1) throw invalid();
                    page = pageNode.intValue();
                }
                findings.add(new ModerationResult.Finding(text(item, "category", 80),
                        ModerationSeverity.valueOf(text(item, "severity", 20)),
                        ModerationSource.valueOf(text(item, "source", 20)), page,
                        redact(text(item, "description", 2000)), redact(text(item, "evidence", 2000))));
            }
            return new ModerationResult(redact(summary), checks, findings,
                    redact(recommendation), inputTokens, outputTokens);
        } catch (RuntimeException exception) {
            throw invalid();
        }
    }

    private static Set<String> fields(JsonNode node) {
        java.util.Set<String> names = new java.util.HashSet<>();
        node.propertyNames().forEach(names::add);
        return names;
    }

    private static String text(JsonNode node, String name, int maxLength) {
        JsonNode value = node.get(name);
        if (value == null || !value.isTextual() || value.textValue().isBlank()
                || value.textValue().length() > maxLength) throw invalid();
        return value.textValue();
    }

    private static String redact(String text) {
        return text.replaceAll("(?i)[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}", "[email đã che]")
                .replaceAll("(?<!\\d)(?:\\+?84|0)[0-9 .-]{8,13}(?!\\d)", "[số điện thoại đã che]");
    }

    private static IllegalArgumentException invalid() { return new IllegalArgumentException("Invalid moderation response"); }
}
