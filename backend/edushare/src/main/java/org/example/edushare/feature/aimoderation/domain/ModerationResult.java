package org.example.edushare.feature.aimoderation.domain;

import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Check;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Severity;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Source;

public record ModerationResult(String summary, Map<String, Check> checks,
                               List<Finding> findings, String recommendation,
                               Integer inputTokens, Integer outputTokens, String modelUsed) {
    public ModerationResult(String summary, Map<String, Check> checks, List<Finding> findings,
                            String recommendation, Integer inputTokens, Integer outputTokens) {
        this(summary, checks, findings, recommendation, inputTokens, outputTokens, null);
    }

    public ModerationResult withModel(String model) {
        return new ModerationResult(summary, checks, findings, recommendation,
                inputTokens, outputTokens, model);
    }
    public record Finding(String category, Severity severity, Source source,
                          Integer pageNumber, String description, String evidence) {}
}
