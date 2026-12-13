package org.example.edushare.feature.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.post.dto.request.PostCommentRequest;
import org.example.edushare.feature.post.dto.response.PostCommentResponse;
import org.example.edushare.feature.post.dto.response.PostFeedItemResponse;
import org.example.edushare.feature.post.dto.response.PostFeedPageResponse;
import org.example.edushare.feature.post.service.PostInteractionService;
import org.example.edushare.feature.post.service.PostInteractionService.CommentDeleteResult;
import org.example.edushare.feature.post.service.PostInteractionService.CommentLikeState;
import org.example.edushare.feature.post.service.PostInteractionService.CommentPage;
import org.example.edushare.feature.post.service.PostInteractionService.PostToggleState;
import org.example.edushare.feature.social.dto.response.SocialPageResponse;
import org.example.edushare.feature.social.dto.response.SocialUserCardResponse;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/posts")
@RequiredArgsConstructor
public class PostInteractionController {

    private final PostInteractionService postInteractionService;

    @GetMapping("/saved")
    public ApiResponse<PostFeedPageResponse> saved(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        return ApiResponse.<PostFeedPageResponse>builder()
                .result(postInteractionService.savedFeed(page, size))
                .build();
    }

    @GetMapping("/{postId}")
    public ApiResponse<PostFeedItemResponse> detail(@PathVariable String postId) {
        return ApiResponse.<PostFeedItemResponse>builder()
                .result(postInteractionService.getPostDetail(postId))
                .build();
    }

    @PutMapping("/{postId}/like")
    public ApiResponse<PostToggleState> like(@PathVariable String postId) {
        return ApiResponse.<PostToggleState>builder()
                .result(postInteractionService.likePost(postId, true))
                .build();
    }

    @DeleteMapping("/{postId}/like")
    public ApiResponse<PostToggleState> unlike(@PathVariable String postId) {
        return ApiResponse.<PostToggleState>builder()
                .result(postInteractionService.likePost(postId, false))
                .build();
    }

    @GetMapping("/{postId}/likes")
    public ApiResponse<SocialPageResponse<SocialUserCardResponse>> likes(
            @PathVariable String postId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.<SocialPageResponse<SocialUserCardResponse>>builder()
                .result(postInteractionService.listLikes(postId, page, size))
                .build();
    }

    @PutMapping("/{postId}/save")
    public ApiResponse<PostToggleState> save(@PathVariable String postId) {
        return ApiResponse.<PostToggleState>builder()
                .result(postInteractionService.savePost(postId, true))
                .build();
    }

    @DeleteMapping("/{postId}/save")
    public ApiResponse<PostToggleState> unsave(@PathVariable String postId) {
        return ApiResponse.<PostToggleState>builder()
                .result(postInteractionService.savePost(postId, false))
                .build();
    }

    @PostMapping("/{postId}/share")
    public ApiResponse<PostToggleState> share(@PathVariable String postId) {
        return ApiResponse.<PostToggleState>builder()
                .result(postInteractionService.sharePost(postId))
                .build();
    }

    @GetMapping("/{postId}/comments")
    public ApiResponse<CommentPage> listComments(
            @PathVariable String postId,
            @RequestParam(required = false) String parentId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.<CommentPage>builder()
                .result(postInteractionService.listComments(postId, parentId, page, size))
                .build();
    }

    @PostMapping("/{postId}/comments")
    public ApiResponse<PostCommentResponse> addComment(
            @PathVariable String postId,
            @Valid @RequestBody PostCommentRequest request
    ) {
        return ApiResponse.<PostCommentResponse>builder()
                .result(postInteractionService.addComment(postId, request))
                .build();
    }

    @PutMapping("/{postId}/comments/{commentId}")
    public ApiResponse<PostCommentResponse> updateComment(
            @PathVariable String postId,
            @PathVariable String commentId,
            @Valid @RequestBody PostCommentRequest request
    ) {
        return ApiResponse.<PostCommentResponse>builder()
                .result(postInteractionService.updateComment(postId, commentId, request))
                .build();
    }

    @DeleteMapping("/{postId}/comments/{commentId}")
    public ApiResponse<CommentDeleteResult> deleteComment(
            @PathVariable String postId,
            @PathVariable String commentId
    ) {
        return ApiResponse.<CommentDeleteResult>builder()
                .result(postInteractionService.deleteComment(postId, commentId))
                .message("Đã xóa bình luận.")
                .build();
    }

    @PutMapping("/{postId}/comments/{commentId}/like")
    public ApiResponse<CommentLikeState> likeComment(
            @PathVariable String postId,
            @PathVariable String commentId
    ) {
        return ApiResponse.<CommentLikeState>builder()
                .result(postInteractionService.likeComment(postId, commentId, true))
                .build();
    }

    @DeleteMapping("/{postId}/comments/{commentId}/like")
    public ApiResponse<CommentLikeState> unlikeComment(
            @PathVariable String postId,
            @PathVariable String commentId
    ) {
        return ApiResponse.<CommentLikeState>builder()
                .result(postInteractionService.likeComment(postId, commentId, false))
                .build();
    }
}
