package org.example.edushare.feature.report.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.example.edushare.feature.report.entity.ReportResolutionAction;

public record ResolveReportRequest(
        @NotNull(message = "Vui lòng chọn hướng xử lý báo cáo.")
        ReportResolutionAction action,
        @NotBlank(message = "Vui lòng nhập ghi chú xử lý.")
        @Size(max = 1000, message = "Ghi chú xử lý tối đa 1.000 ký tự.")
        String resolutionNote,
        Boolean closeOtherOpenReports
) {
}
