package org.example.edushare.feature.document.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.document.dto.request.DocumentCreateRequest;
import org.example.edushare.feature.document.dto.request.DocumentEditRequest;
import org.example.edushare.feature.document.dto.response.DocumentUploadResponse;
import org.example.edushare.feature.document.dto.response.DocumentScanStatusResponse;
import org.example.edushare.feature.document.dto.response.MyDocumentPageResponse;
import org.example.edushare.feature.document.dto.response.MyDocumentDetailResponse;
import org.example.edushare.feature.document.dto.response.DocumentVersionResponse;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.service.DocumentService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;
import java.util.List;
import org.springframework.web.bind.annotation.RequestParam;

@RestController
@RequestMapping("/api/v1/documents")
@RequiredArgsConstructor
public class DocumentController {

    private final DocumentService documentService;

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<DocumentUploadResponse> upload(
            @Valid @RequestPart("metadata") DocumentCreateRequest request,
            @RequestPart("file") MultipartFile file
    ) throws IOException {
        Document document = documentService.create(request, file);

        return ApiResponse.<DocumentUploadResponse>builder()
                .message("Document uploaded successfully and is pending virus scan")
                .result(DocumentUploadResponse.from(document))
                .build();
    }

    @GetMapping("/mine")
    public ApiResponse<MyDocumentPageResponse> mine(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "6") int size) {
        return ApiResponse.<MyDocumentPageResponse>builder()
                .result(documentService.getCurrentUserDocumentResponses(page, size))
                .build();
    }

    @GetMapping("/mine/{id}/detail")
    public ApiResponse<MyDocumentDetailResponse> mineDetail(@PathVariable UUID id) {
        return ApiResponse.<MyDocumentDetailResponse>builder()
                .result(documentService.getCurrentUserDocumentDetail(id))
                .build();
    }

    @GetMapping("/mine/{id}/edit")
    public ApiResponse<DocumentVersionResponse> edit(@PathVariable UUID id) {
        return ApiResponse.<DocumentVersionResponse>builder()
                .result(documentService.getCurrentUserDocumentEdit(id))
                .build();
    }

    @GetMapping("/mine/{id}/versions")
    public ApiResponse<List<DocumentVersionResponse>> versions(@PathVariable UUID id) {
        return ApiResponse.<List<DocumentVersionResponse>>builder()
                .result(documentService.getCurrentUserDocumentVersions(id))
                .build();
    }

    @PutMapping(value = "/mine/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<DocumentVersionResponse> update(
            @PathVariable UUID id,
            @Valid @RequestPart("metadata") DocumentEditRequest request,
            @RequestPart(value = "file", required = false) MultipartFile file) throws IOException {
        return ApiResponse.<DocumentVersionResponse>builder()
                .result(documentService.updateCurrentUserDocument(id, request, file))
                .message("Document version saved as draft")
                .build();
    }

    @PostMapping("/mine/{id}/submit-review")
    public ApiResponse<DocumentVersionResponse> submitReview(@PathVariable UUID id) {
        return ApiResponse.<DocumentVersionResponse>builder()
                .result(documentService.submitCurrentUserDocumentForReview(id))
                .message("Document submitted for review")
                .build();
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        documentService.delete(id);
        return ApiResponse.<Void>builder()
                .message("Document deleted successfully")
                .build();
    }

    @GetMapping("/{id}/scan-status")
    public ApiResponse<DocumentScanStatusResponse> scanStatus(@PathVariable UUID id) {
        return ApiResponse.<DocumentScanStatusResponse>builder()
                .result(documentService.getCurrentUserDocumentScanStatus(id))
                .build();
    }
}
