package org.example.edushare.feature.aimoderation.dto;

import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.entity.ModerationCheck;
import org.example.edushare.feature.aimoderation.entity.ModerationSeverity;
import org.example.edushare.feature.aimoderation.entity.ModerationSource;

public record ModerationResult(String summary, Map<String, ModerationCheck> checks,
                               List<Finding> findings, String recommendation,
                               Integer inputTokens, Integer outputTokens, String modelUsed) {
    public ModerationResult(String summary, Map<String, ModerationCheck> checks, List<Finding> findings,
                            String recommendation, Integer inputTokens, Integer outputTokens) {
        this(summary, checks, findings, recommendation, inputTokens, outputTokens, null);
    }

    public ModerationResult withModel(String model) {
        return new ModerationResult(summary, checks, findings, recommendation,
                inputTokens, outputTokens, model);
    }
    public record Finding(String category, ModerationSeverity severity, ModerationSource source,
                          Integer pageNumber, String description, String evidence) {}
}
