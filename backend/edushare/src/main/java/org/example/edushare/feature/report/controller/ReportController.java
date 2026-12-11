package org.example.edushare.feature.report.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.report.dto.request.CreateReportRequest;
import org.example.edushare.feature.report.dto.response.ReportSubmissionResponse;
import org.example.edushare.feature.report.service.ContentReportService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ContentReportService reportService;

    @PostMapping
    public ResponseEntity<ApiResponse<ReportSubmissionResponse>> create(
            @Valid @RequestBody CreateReportRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.<ReportSubmissionResponse>builder()
                .message("Đã gửi báo cáo thành công.")
                .result(reportService.createReport(request))
                .build());
    }
}
