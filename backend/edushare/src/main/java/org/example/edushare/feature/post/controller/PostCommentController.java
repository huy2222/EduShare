package org.example.edushare.feature.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.post.dto.request.CreatePostCommentRequest;
import org.example.edushare.feature.post.dto.response.PostCommentPageResponse;
import org.example.edushare.feature.post.dto.response.PostCommentResponse;
import org.example.edushare.feature.post.service.PostCommentService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class PostCommentController {
    private final PostCommentService service;

    @GetMapping("/api/v1/posts/{postId}/comments")
    public ApiResponse<PostCommentPageResponse> publicComments(@PathVariable String postId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.<PostCommentPageResponse>builder()
                .result(service.publicComments(postId, page, size)).build();
    }

    @PostMapping("/api/v1/posts/{postId}/comments")
    public ApiResponse<PostCommentResponse> create(@PathVariable String postId,
            @Valid @RequestBody CreatePostCommentRequest request) {
        return ApiResponse.<PostCommentResponse>builder().result(service.create(postId, request)).build();
    }

}
