package org.example.edushare.feature.report.dto.response;

import org.example.edushare.feature.report.entity.ContentReport;
import org.example.edushare.feature.report.entity.ReportReason;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;

import java.time.LocalDateTime;

public record ReportSubmissionResponse(
        String id,
        ReportTargetType targetType,
        String targetId,
        ReportReason reason,
        ReportStatus status,
        LocalDateTime createdAt
) {
    public static ReportSubmissionResponse from(ContentReport report) {
        return new ReportSubmissionResponse(
                report.getId(),
                report.getTargetType(),
                report.getTargetId(),
                report.getReason(),
                report.getStatus(),
                report.getCreatedAt()
        );
    }
}
