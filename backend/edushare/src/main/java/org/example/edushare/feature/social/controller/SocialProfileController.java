package org.example.edushare.feature.social.controller;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.document.dto.response.PublishedDocumentResponse;
import org.example.edushare.feature.post.dto.response.PostFeedPageResponse;
import org.example.edushare.feature.quiz.dto.response.QuizSummaryResponse;
import org.example.edushare.feature.social.dto.response.PublicProfileResponse;
import org.example.edushare.feature.social.dto.response.SocialPageResponse;
import org.example.edushare.feature.social.dto.response.SocialUserCardResponse;
import org.example.edushare.feature.social.service.SocialProfileService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping({"/users/{userId}", "/api/v1/users/{userId}"})
@RequiredArgsConstructor
public class SocialProfileController {

    private final SocialProfileService socialProfileService;

    @GetMapping("/profile")
    public ApiResponse<PublicProfileResponse> getPublicProfile(@PathVariable String userId) {
        return ApiResponse.<PublicProfileResponse>builder()
                .result(socialProfileService.getPublicProfile(userId))
                .build();
    }

    @GetMapping("/avatar")
    public ResponseEntity<byte[]> getAvatar(@PathVariable String userId) {
        return socialProfileService.getAvatar(userId);
    }

    @GetMapping("/cover")
    public ResponseEntity<byte[]> getCover(@PathVariable String userId) {
        return socialProfileService.getCover(userId);
    }

    @GetMapping("/posts")
    public ApiResponse<PostFeedPageResponse> getUserPosts(
            @PathVariable String userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        return ApiResponse.<PostFeedPageResponse>builder()
                .result(socialProfileService.getUserPosts(userId, page, size))
                .build();
    }

    @GetMapping("/documents")
    public ApiResponse<SocialPageResponse<PublishedDocumentResponse>> getUserDocuments(
            @PathVariable String userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size
    ) {
        return ApiResponse.<SocialPageResponse<PublishedDocumentResponse>>builder()
                .result(socialProfileService.getUserDocuments(userId, page, size))
                .build();
    }

    @GetMapping("/quizzes")
    public ApiResponse<SocialPageResponse<QuizSummaryResponse>> getUserQuizzes(
            @PathVariable String userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size
    ) {
        return ApiResponse.<SocialPageResponse<QuizSummaryResponse>>builder()
                .result(socialProfileService.getUserQuizzes(userId, page, size))
                .build();
    }

    @GetMapping("/friends")
    public ApiResponse<SocialPageResponse<SocialUserCardResponse>> getUserFriends(
            @PathVariable String userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size
    ) {
        return ApiResponse.<SocialPageResponse<SocialUserCardResponse>>builder()
                .result(socialProfileService.getUserFriends(userId, page, size))
                .build();
    }
}
