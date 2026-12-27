package org.example.edushare.feature.aimoderation.controller;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.aimoderation.dto.response.ModerationReportResponse;
import org.example.edushare.feature.aimoderation.service.ModerationAdminService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminAiModerationController {
    private final ModerationAdminService service;

    @GetMapping("/posts/{id}/ai-moderation")
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public ApiResponse<ModerationReportResponse> post(@PathVariable String id) {
        return ApiResponse.<ModerationReportResponse>builder().result(service.post(id)).build();
    }

    @GetMapping("/posts/{id}/ai-moderation/reports/{reportId}")
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public ApiResponse<ModerationReportResponse> postReport(@PathVariable String id,
                                                             @PathVariable String reportId) {
        return ApiResponse.<ModerationReportResponse>builder()
                .result(service.postReport(id, reportId)).build();
    }

    @PostMapping("/posts/{id}/ai-moderation")
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public ApiResponse<ModerationReportResponse> reanalyzePost(@PathVariable String id) {
        return ApiResponse.<ModerationReportResponse>builder().result(service.reanalyzePost(id)).build();
    }

    @GetMapping("/documents/{id}/ai-moderation")
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE', 'DOCUMENT_DELETE_ANY')")
    public ApiResponse<ModerationReportResponse> document(@PathVariable String id) {
        return ApiResponse.<ModerationReportResponse>builder().result(service.document(id)).build();
    }

    @PostMapping("/documents/{id}/ai-moderation")
    @PreAuthorize("@adminAuthorization.has('DOCUMENT_APPROVE', 'DOCUMENT_REJECT', 'APPROVE_DOCUMENT', 'DOCUMENT_HIDE')")
    public ApiResponse<ModerationReportResponse> reanalyzeDocument(@PathVariable String id) {
        return ApiResponse.<ModerationReportResponse>builder().result(service.reanalyzeDocument(id)).build();
    }
}
