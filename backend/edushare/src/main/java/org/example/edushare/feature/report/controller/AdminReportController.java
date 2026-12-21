package org.example.edushare.feature.report.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.report.dto.request.ResolveReportRequest;
import org.example.edushare.feature.report.dto.response.AdminReportDetailResponse;
import org.example.edushare.feature.report.dto.response.AdminReportListItemResponse;
import org.example.edushare.feature.report.dto.response.AdminReportPageResponse;
import org.example.edushare.feature.report.dto.response.AdminReportStatsResponse;
import org.example.edushare.feature.report.entity.ReportReason;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;
import org.example.edushare.feature.report.service.ContentReportService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/reports")
@RequiredArgsConstructor
public class AdminReportController {

    private final ContentReportService reportService;

    @GetMapping
    public ApiResponse<AdminReportPageResponse> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) ReportStatus status,
            @RequestParam(required = false) ReportTargetType targetType,
            @RequestParam(required = false) ReportReason reason
    ) {
        return ApiResponse.<AdminReportPageResponse>builder()
                .result(reportService.list(search, status, targetType, reason, page, size))
                .build();
    }

    @GetMapping("/stats")
    public ApiResponse<AdminReportStatsResponse> stats() {
        return ApiResponse.<AdminReportStatsResponse>builder()
                .result(reportService.stats())
                .build();
    }

    @GetMapping("/documents/{id}")
    public ApiResponse<List<AdminReportListItemResponse>> documentReports(@PathVariable String id) {
        return ApiResponse.<List<AdminReportListItemResponse>>builder()
                .result(reportService.reportsForDocument(id)).build();
    }

    @GetMapping("/documents/{id}/count")
    public ApiResponse<Long> documentReportCount(@PathVariable String id) {
        return ApiResponse.<Long>builder()
                .result(reportService.reportCountForDocument(id)).build();
    }

    @GetMapping("/posts/{id}")
    public ApiResponse<List<AdminReportListItemResponse>> postReports(@PathVariable String id) {
        return ApiResponse.<List<AdminReportListItemResponse>>builder()
                .result(reportService.reportsForPost(id)).build();
    }

    @GetMapping("/posts/{id}/count")
    public ApiResponse<Long> postReportCount(@PathVariable String id) {
        return ApiResponse.<Long>builder().result(reportService.reportCountForPost(id)).build();
    }

    @GetMapping("/{id}")
    public ApiResponse<AdminReportDetailResponse> detail(@PathVariable String id) {
        return ApiResponse.<AdminReportDetailResponse>builder()
                .result(reportService.detail(id))
                .build();
    }

    @GetMapping("/{id}/preview")
    public ResponseEntity<byte[]> preview(@PathVariable String id) {
        ContentReportService.PreviewFile preview = reportService.previewDocument(id);
        if (preview == null) {
            return ResponseEntity.noContent().build();
        }
        String disposition = ContentDisposition.inline()
                .filename("preview-" + preview.fileName() + ".pdf", StandardCharsets.UTF_8)
                .build()
                .toString();
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(preview.bytes().length)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                .body(preview.bytes());
    }

    @PostMapping("/{id}/review")
    public ApiResponse<AdminReportDetailResponse> startReview(@PathVariable String id) {
        return ApiResponse.<AdminReportDetailResponse>builder()
                .message("Đã chuyển báo cáo sang trạng thái đang xem xét.")
                .result(reportService.startReview(id))
                .build();
    }

    @PostMapping("/{id}/resolve")
    public ApiResponse<AdminReportDetailResponse> resolve(
            @PathVariable String id,
            @Valid @RequestBody ResolveReportRequest request
    ) {
        return ApiResponse.<AdminReportDetailResponse>builder()
                .message("Đã xử lý báo cáo vi phạm.")
                .result(reportService.resolve(id, request))
                .build();
    }

    public record RestoreTargetRequest(String reason) {}

    @PostMapping("/{id}/restore-target")
    public ApiResponse<AdminReportDetailResponse> restoreTarget(
            @PathVariable String id,
            @RequestBody RestoreTargetRequest request
    ) {
        return ApiResponse.<AdminReportDetailResponse>builder()
                .message("Đã khôi phục hiển thị nội dung.")
                .result(reportService.restoreTarget(id, request == null ? null : request.reason()))
                .build();
    }
}
