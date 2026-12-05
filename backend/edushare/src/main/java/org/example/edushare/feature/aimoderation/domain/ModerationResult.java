package org.example.edushare.feature.aimoderation.domain;

import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Check;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Severity;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Source;

public record ModerationResult(String summary, Map<String, Check> checks,
                               List<Finding> findings, String recommendation,
                               Integer inputTokens, Integer outputTokens) {
    public record Finding(String category, Severity severity, Source source,
                          Integer pageNumber, String description, String evidence) {}
}
