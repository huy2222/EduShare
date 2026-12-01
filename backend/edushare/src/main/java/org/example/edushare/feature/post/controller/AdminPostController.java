package org.example.edushare.feature.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.post.dto.request.PostModerationRequest;
import org.example.edushare.feature.post.dto.response.PostModerationDetailResponse;
import org.example.edushare.feature.post.dto.response.PostModerationPageResponse;
import org.example.edushare.feature.post.dto.response.PostModerationStatsResponse;
import org.example.edushare.feature.post.service.PostModerationService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/admin/posts")
@RequiredArgsConstructor
public class AdminPostController {
    private final PostModerationService service;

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

    @PostMapping("/{id}/moderate")
    public ApiResponse<Void> moderate(@PathVariable String id,
                                      @Valid @RequestBody PostModerationRequest request) {
        service.moderate(id, request);
        return ApiResponse.<Void>builder().message("Post moderation updated").build();
    }
}
