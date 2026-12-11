package org.example.edushare.feature.report.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.example.edushare.feature.report.entity.ReportReason;
import org.example.edushare.feature.report.entity.ReportTargetType;

public record CreateReportRequest(
        @NotNull(message = "Loại nội dung báo cáo không hợp lệ.")
        ReportTargetType targetType,
        @NotBlank(message = "Thiếu mã nội dung cần báo cáo.")
        String targetId,
        @NotNull(message = "Vui lòng chọn lý do báo cáo.")
        ReportReason reason,
        @Size(max = 1000, message = "Mô tả chi tiết tối đa 1.000 ký tự.")
        String description
) {
}
