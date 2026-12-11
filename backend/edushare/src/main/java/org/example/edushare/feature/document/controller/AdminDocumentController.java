package org.example.edushare.feature.document.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.document.dto.request.DocumentModerationRequest;
import org.example.edushare.feature.document.dto.response.DocumentModerationPageResponse;
import org.example.edushare.feature.document.dto.response.DocumentModerationResponse;
import org.example.edushare.feature.document.dto.response.DocumentModerationStatsResponse;
import org.example.edushare.feature.document.dto.response.DocumentVersionResponse;
import org.example.edushare.feature.document.dto.response.MyDocumentHistoryResponse;
import org.example.edushare.feature.document.service.DocumentModerationService;
import org.example.edushare.feature.document.service.DocumentPreviewService;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ContentDisposition;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.nio.charset.StandardCharsets;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.FileType;

@RestController
@RequestMapping("/api/v1/admin/documents")
@RequiredArgsConstructor
public class AdminDocumentController {

    private final DocumentModerationService moderationService;
    private final R2StorageService storageService;
    private final DocumentPreviewService previewService;

    @GetMapping
    public ApiResponse<DocumentModerationPageResponse> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) DocumentStatus status,
            @RequestParam(required = false) DocumentVersionStatus versionStatus,
            @RequestParam(required = false) FileType fileType,
            @RequestParam(required = false) String subjectId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate createdFrom) {
        int safeSize = Math.min(Math.max(size, 1), 50);
        return ApiResponse.<DocumentModerationPageResponse>builder()
                .result(moderationService.list(search, status, versionStatus, fileType, subjectId,
                        createdFrom == null ? null : createdFrom.atStartOfDay(),
                        PageRequest.of(Math.max(page, 0), safeSize,
                                Sort.by(Sort.Direction.DESC, "createdAt"))))
                .build();
    }

    @GetMapping("/stats")
    public ApiResponse<DocumentModerationStatsResponse> stats() {
        return ApiResponse.<DocumentModerationStatsResponse>builder()
                .result(moderationService.stats())
                .build();
    }

    @GetMapping(value = "/export", produces = "text/csv")
    public ResponseEntity<byte[]> export(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) DocumentStatus status,
            @RequestParam(required = false) DocumentVersionStatus versionStatus,
            @RequestParam(required = false) FileType fileType,
            @RequestParam(required = false) String subjectId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate createdFrom) {
        StringBuilder csv = new StringBuilder("\uFEFFTài liệu,Người đăng,Email,Môn học,Loại tài liệu,Trạng thái,Lượt xem,Lượt tải,Ngày tải\n");
        moderationService.export(search, status, versionStatus, fileType, subjectId,
                        createdFrom == null ? null : createdFrom.atStartOfDay())
                .forEach(item -> csv.append(csv(item.getTitle())).append(',')
                        .append(csv(item.getUploaderName())).append(',')
                        .append(csv(item.getUploaderEmail())).append(',')
                        .append(csv(item.getSubjectName())).append(',')
                        .append(csv(item.getDocumentType())).append(',')
                        .append(csv(item.getStatus())).append(',')
                        .append(item.getViewCount() == null ? 0 : item.getViewCount()).append(',')
                        .append(item.getDownloadCount() == null ? 0 : item.getDownloadCount()).append(',')
                        .append(csv(item.getCreatedAt())).append('\n'));
        byte[] body = csv.toString().getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .contentLength(body.length)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=edushare-documents.csv")
                .body(body);
    }

    private String csv(Object value) {
        return "\"" + String.valueOf(value == null ? "" : value).replace("\"", "\"\"") + "\"";
    }

    @GetMapping("/{id}")
    public ApiResponse<DocumentModerationResponse> detail(@PathVariable String id) {
        return ApiResponse.<DocumentModerationResponse>builder()
                .result(moderationService.detail(id))
                .build();
    }

    @GetMapping("/{id}/versions")
    public ApiResponse<List<DocumentVersionResponse>> versions(@PathVariable String id) {
        return ApiResponse.<List<DocumentVersionResponse>>builder()
                .result(moderationService.versions(id)).build();
    }

    @GetMapping("/{id}/history")
    public ApiResponse<List<MyDocumentHistoryResponse>> history(@PathVariable String id) {
        return ApiResponse.<List<MyDocumentHistoryResponse>>builder()
                .result(moderationService.activity(id)).build();
    }

    @GetMapping("/{id}/content")
    public ResponseEntity<byte[]> content(@PathVariable String id) {
        DocumentModerationResponse document = moderationService.detail(id);
        var object = storageService.getObjectBytes(document.getObjectKey());
        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        try {
            mediaType = document.getFileName().toLowerCase().endsWith(".pdf")
                    ? MediaType.APPLICATION_PDF
                    : MediaType.parseMediaType(object.response().contentType());
        } catch (Exception ignored) {
            // Keep the safe binary fallback when the stored content type is absent/invalid.
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .contentLength(object.asByteArray().length)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        inlineDisposition(document.getFileName()))
                .body(object.asByteArray());
    }

    @GetMapping("/{id}/preview")
    public ResponseEntity<byte[]> preview(@PathVariable String id) {
        DocumentModerationResponse document = moderationService.detail(id);
        var version = moderationService.latestVersion(id);
        String previewKey = version == null
                ? previewService.resolvePreviewObjectKey(moderationService.document(id))
                : previewService.resolvePreviewObjectKey(version);
        if (previewKey == null) {
            return ResponseEntity.noContent().build();
        }
        var object = storageService.getObjectBytes(previewKey);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(object.asByteArray().length)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        inlineDisposition("preview-" + document.getFileName() + ".pdf"))
                .body(object.asByteArray());
    }

    static String inlineDisposition(String filename) {
        return ContentDisposition.inline().filename(filename, StandardCharsets.UTF_8).build().toString();
    }

    @PostMapping("/{id}/moderate")
    public ApiResponse<Void> moderate(
            @PathVariable String id,
            @Valid @RequestBody DocumentModerationRequest request) {
        moderationService.moderate(id, request);
        return ApiResponse.<Void>builder().message("Document moderation updated").build();
    }
}
