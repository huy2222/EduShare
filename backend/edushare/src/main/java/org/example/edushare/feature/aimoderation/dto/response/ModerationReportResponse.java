package org.example.edushare.feature.aimoderation.dto.response;

import java.time.LocalDateTime;
import java.util.List;
import org.example.edushare.feature.aimoderation.entity.ModerationRisk;
import org.example.edushare.feature.aimoderation.entity.ModerationStatus;

public record ModerationReportResponse(String id, String targetType, String provider, String model,
        String modelUsed,
        String promptVersion, ModerationStatus status, ModerationRisk riskLevel, String summary, Object checks,
        Object findings, String recommendation, Object scope, String limitations,
        String errorMessage, Integer inputTokens, Integer outputTokens, Long processingMillis,
        LocalDateTime createdAt, LocalDateTime updatedAt, List<DocumentResult> documents,
        ContentResult contentResult) {
    public record ContentResult(ModerationStatus status, ModerationRisk riskLevel,
            String summary, Object checks, Object findings, String recommendation,
            String modelUsed) {}
    public record DocumentResult(String documentVersionId, String modelUsed,
            String pdfSha256, Integer pdfPages,
            boolean sentToProvider, ModerationStatus status, ModerationRisk riskLevel, String summary,
            Object checks, Object findings, String recommendation, String limitations) {}
}
