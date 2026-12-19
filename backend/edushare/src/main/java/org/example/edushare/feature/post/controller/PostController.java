package org.example.edushare.feature.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.post.dto.request.CreatePostRequest;
import org.example.edushare.feature.post.dto.request.PostEditRequest;
import org.example.edushare.feature.post.dto.response.CreatePostResponse;
import org.example.edushare.feature.post.dto.response.PostImageUploadResponse;
import org.example.edushare.feature.post.dto.response.PostFeedPageResponse;
import org.example.edushare.feature.post.dto.response.PostFeedItemResponse;
import org.example.edushare.feature.post.dto.response.MyPostPageResponse;
import org.example.edushare.feature.post.dto.response.PostModerationDetailResponse;
import org.example.edushare.feature.post.service.PostInteractionService;
import org.example.edushare.feature.post.service.PostService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

@RestController
@RequestMapping("/api/v1/posts")
@RequiredArgsConstructor
public class PostController {
    private final PostService postService;
    private final PostInteractionService postInteractionService;

    @GetMapping("/mine")
    public ApiResponse<MyPostPageResponse> mine(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.<MyPostPageResponse>builder()
                .result(postService.mine(page, size)).build();
    }

    @GetMapping("/mine/{id}")
    public ApiResponse<PostModerationDetailResponse> mineDetail(@PathVariable String id) {
        return ApiResponse.<PostModerationDetailResponse>builder()
                .result(postService.mineDetail(id)).build();
    }

    @PutMapping("/mine/{id}")
    public ApiResponse<CreatePostResponse> updateMine(
            @PathVariable String id, @Valid @RequestBody PostEditRequest request) {
        return ApiResponse.<CreatePostResponse>builder()
                .message("Đã lưu phiên bản bài viết dưới dạng bản nháp.")
                .result(postService.updateMine(id, request))
                .build();
    }

    @PostMapping("/mine/{id}/submit-review")
    public ApiResponse<CreatePostResponse> submitMineForReview(@PathVariable String id) {
        return ApiResponse.<CreatePostResponse>builder()
                .message("Bài viết đã được gửi lại để kiểm duyệt.")
                .result(postService.submitMineForReview(id))
                .build();
    }

    @DeleteMapping("/mine/{id}")
    public ApiResponse<Void> deleteMine(@PathVariable String id) {
        postService.deleteMine(id);
        return ApiResponse.<Void>builder()
                .message("Đã xóa bài viết.")
                .build();
    }

    @GetMapping("/feed")
    public ApiResponse<PostFeedPageResponse> feed(
            @RequestParam(defaultValue = "all") String scope,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.<PostFeedPageResponse>builder()
                .result(postInteractionService.feed(scope, page, size)).build();
    }

    @GetMapping("/{postId}/feed")
    public ApiResponse<PostFeedItemResponse> publicFeedPost(@PathVariable String postId) {
        return ApiResponse.<PostFeedItemResponse>builder()
                .result(postService.publicFeedPost(postId)).build();
    }

    @GetMapping("/mine/feed")
    public ApiResponse<PostFeedPageResponse> myFeed(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.<PostFeedPageResponse>builder()
                .result(postInteractionService.myFeed(page, size)).build();
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CreatePostResponse>> create(@Valid @RequestBody CreatePostRequest request) {
        return ResponseEntity.status(201).body(ApiResponse.<CreatePostResponse>builder()
                .message("Bài viết đã được gửi kiểm duyệt thành công.")
                .result(postService.create(request))
                .build());
    }

    @PostMapping(value = "/images/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<PostImageUploadResponse> uploadImage(@RequestPart("file") MultipartFile file) throws IOException {
        return ApiResponse.<PostImageUploadResponse>builder()
                .message("Image uploaded and ready to attach")
                .result(postService.uploadImage(file))
                .build();
    }

    @GetMapping(value = "/images/{reference}/preview")
    public ResponseEntity<byte[]> previewImage(@PathVariable String reference) {
        return postService.previewImage(reference);
    }
}
