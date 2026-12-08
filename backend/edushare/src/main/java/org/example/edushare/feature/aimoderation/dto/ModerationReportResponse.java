package org.example.edushare.feature.aimoderation.dto;

import java.time.LocalDateTime;
import java.util.List;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Risk;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Status;

public record ModerationReportResponse(String id, String targetType, String provider, String model,
        String modelUsed,
        String promptVersion, Status status, Risk riskLevel, String summary, Object checks,
        Object findings, String recommendation, Object scope, String limitations,
        String errorMessage, Integer inputTokens, Integer outputTokens, Long processingMillis,
        LocalDateTime createdAt, List<DocumentResult> documents) {
    public record DocumentResult(String documentVersionId, String modelUsed,
            String pdfSha256, Integer pdfPages,
            boolean sentToProvider, Status status, Risk riskLevel, String summary,
            Object checks, Object findings, String recommendation, String limitations) {}
}
