package org.example.edushare.feature.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.post.dto.request.PostModerationRequest;
import org.example.edushare.feature.post.dto.request.PostReviewDecisionRequest;
import org.example.edushare.feature.post.dto.response.PostReviewDecisionResponse;
import org.example.edushare.feature.post.dto.response.PostActivityResponse;
import org.example.edushare.feature.post.dto.response.PostModerationDetailResponse;
import org.example.edushare.feature.post.dto.response.PostModerationPageResponse;
import org.example.edushare.feature.post.dto.response.PostModerationStatsResponse;
import org.example.edushare.feature.post.service.PostModerationService;
import org.example.edushare.feature.document.dto.response.DocumentModerationResponse;
import org.example.edushare.feature.aimoderation.dto.response.ModerationReportResponse;
import org.example.edushare.feature.aimoderation.service.ModerationAdminService;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;
import java.util.List;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/v1/admin/posts")
@RequiredArgsConstructor
public class AdminPostController {
    private final PostModerationService service;
    private final ModerationAdminService aiService;
    private final R2StorageService storageService;

    @GetMapping
    public ApiResponse<PostModerationPageResponse> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate createdFrom) {
        return ApiResponse.<PostModerationPageResponse>builder()
                .result(service.list(search, status,
                        createdFrom == null ? null : createdFrom.atStartOfDay(), page, size)).build();
    }

    @GetMapping("/stats")
    public ApiResponse<PostModerationStatsResponse> stats() {
        return ApiResponse.<PostModerationStatsResponse>builder().result(service.stats()).build();
    }

    @GetMapping("/{id}")
    public ApiResponse<PostModerationDetailResponse> detail(@PathVariable String id) {
        return ApiResponse.<PostModerationDetailResponse>builder().result(service.detail(id)).build();
    }

    @GetMapping("/{id}/history")
    public ApiResponse<List<PostActivityResponse>> history(@PathVariable String id) {
        return ApiResponse.<List<PostActivityResponse>>builder().result(service.history(id)).build();
    }

    @GetMapping("/{id}/documents/{documentId}")
    public ApiResponse<DocumentModerationResponse> attachment(@PathVariable String id,
                                                                @PathVariable String documentId) {
        return ApiResponse.<DocumentModerationResponse>builder()
                .result(service.attachment(id, documentId).document()).build();
    }

    @GetMapping("/{id}/documents/{documentId}/preview")
    public ResponseEntity<byte[]> attachmentPreview(@PathVariable String id,
                                                     @PathVariable String documentId) {
        var attachment = service.attachment(id, documentId);
        if (attachment.previewObjectKey() == null) return ResponseEntity.noContent().build();
        var object = storageService.getObjectBytes(attachment.previewObjectKey());
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .contentLength(object.asByteArray().length)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename("preview-" + attachment.fileName() + ".pdf",
                                StandardCharsets.UTF_8).build().toString())
                .body(object.asByteArray());
    }

    @GetMapping("/{id}/documents/{documentId}/content")
    public ResponseEntity<byte[]> attachmentContent(@PathVariable String id,
                                                     @PathVariable String documentId) {
        var attachment = service.attachment(id, documentId);
        var object = storageService.getObjectBytes(attachment.contentObjectKey());
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
                .contentLength(object.asByteArray().length)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(attachment.fileName(), StandardCharsets.UTF_8)
                        .build().toString()).body(object.asByteArray());
    }

    @GetMapping("/{id}/documents/{documentId}/ai-moderation")
    public ApiResponse<ModerationReportResponse> attachmentAi(@PathVariable String id,
                                                                @PathVariable String documentId) {
        if (service.attachment(id, documentId).stale()) {
            throw new AppException(ErrorCode.POST_REVIEW_STALE);
        }
        return ApiResponse.<ModerationReportResponse>builder()
                .result(aiService.document(documentId)).build();
    }

    @PostMapping("/{id}/documents/{documentId}/ai-moderation")
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST')")
    public ApiResponse<ModerationReportResponse> reanalyzeAttachment(@PathVariable String id,
                                                                      @PathVariable String documentId) {
        if (service.attachment(id, documentId).stale()) {
            throw new AppException(ErrorCode.POST_REVIEW_STALE);
        }
        return ApiResponse.<ModerationReportResponse>builder()
                .result(aiService.reanalyzeDocument(documentId)).build();
    }

    @PostMapping("/{id}/moderate")
    public ApiResponse<Void> moderate(@PathVariable String id,
                                      @Valid @RequestBody PostModerationRequest request) {
        service.moderate(id, request);
        return ApiResponse.<Void>builder().message("Post moderation updated").build();
    }

    @org.springframework.web.bind.annotation.PutMapping("/{id}/review-decision")
    public ApiResponse<PostReviewDecisionResponse> reviewDecision(@PathVariable String id,
            @Valid @RequestBody PostReviewDecisionRequest request) {
        return ApiResponse.<PostReviewDecisionResponse>builder()
                .result(service.reviewDecision(id, request)).build();
    }
}
