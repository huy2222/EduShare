package org.example.edushare.feature.report.dto.response;

import org.springframework.data.domain.Page;

import java.util.List;

public record AdminReportPageResponse(
        List<AdminReportListItemResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext
) {
    public static AdminReportPageResponse from(Page<AdminReportListItemResponse> page) {
        return new AdminReportPageResponse(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.hasNext()
        );
    }
}
