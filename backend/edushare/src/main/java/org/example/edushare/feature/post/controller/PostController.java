package org.example.edushare.feature.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.post.dto.request.CreatePostRequest;
import org.example.edushare.feature.post.dto.response.CreatePostResponse;
import org.example.edushare.feature.post.dto.response.PostImageUploadResponse;
import org.example.edushare.feature.post.dto.response.PostFeedPageResponse;
import org.example.edushare.feature.post.service.PostService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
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

    @GetMapping("/feed")
    public ApiResponse<PostFeedPageResponse> feed(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.<PostFeedPageResponse>builder()
                .result(postService.feed(page, size)).build();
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
