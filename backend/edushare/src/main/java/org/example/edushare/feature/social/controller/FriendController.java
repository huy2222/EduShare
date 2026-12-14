package org.example.edushare.feature.social.controller;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.social.dto.response.FriendSummaryResponse;
import org.example.edushare.feature.social.dto.response.SocialPageResponse;
import org.example.edushare.feature.social.dto.response.SocialUserCardResponse;
import org.example.edushare.feature.social.service.FriendshipService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/friends")
@RequiredArgsConstructor
public class FriendController {

    private final FriendshipService friendshipService;

    @GetMapping("/summary")
    public ApiResponse<FriendSummaryResponse> summary() {
        return ApiResponse.<FriendSummaryResponse>builder()
                .result(friendshipService.getSummary())
                .build();
    }

    @GetMapping
    public ApiResponse<SocialPageResponse<SocialUserCardResponse>> listFriends(
            @RequestParam(defaultValue = "") String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.<SocialPageResponse<SocialUserCardResponse>>builder()
                .result(friendshipService.listFriends(query, page, size))
                .build();
    }

    @GetMapping("/requests/incoming")
    public ApiResponse<SocialPageResponse<SocialUserCardResponse>> incomingRequests(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.<SocialPageResponse<SocialUserCardResponse>>builder()
                .result(friendshipService.listIncomingRequests(page, size))
                .build();
    }

    @GetMapping("/requests/outgoing")
    public ApiResponse<SocialPageResponse<SocialUserCardResponse>> outgoingRequests(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.<SocialPageResponse<SocialUserCardResponse>>builder()
                .result(friendshipService.listOutgoingRequests(page, size))
                .build();
    }

    @GetMapping("/blocked")
    public ApiResponse<SocialPageResponse<SocialUserCardResponse>> blockedUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.<SocialPageResponse<SocialUserCardResponse>>builder()
                .result(friendshipService.listBlockedUsers(page, size))
                .build();
    }

    @GetMapping("/search")
    public ApiResponse<SocialPageResponse<SocialUserCardResponse>> searchUsers(
            @RequestParam(defaultValue = "") String query,
            @RequestParam(required = false) String facultyId,
            @RequestParam(required = false) String majorId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.<SocialPageResponse<SocialUserCardResponse>>builder()
                .result(friendshipService.searchUsers(query, facultyId, majorId, page, size))
                .build();
    }

    @GetMapping("/suggestions")
    public ApiResponse<List<SocialUserCardResponse>> suggestions(
            @RequestParam(defaultValue = "12") int limit
    ) {
        return ApiResponse.<List<SocialUserCardResponse>>builder()
                .result(friendshipService.suggestFriends(limit))
                .build();
    }

    @PostMapping("/requests/{targetUserId}")
    public ApiResponse<SocialUserCardResponse> sendRequest(@PathVariable String targetUserId) {
        return ApiResponse.<SocialUserCardResponse>builder()
                .message("Đã gửi lời mời kết bạn.")
                .result(friendshipService.sendRequest(targetUserId))
                .build();
    }

    @PostMapping("/requests/{requesterUserId}/accept")
    public ApiResponse<SocialUserCardResponse> acceptRequest(@PathVariable String requesterUserId) {
        return ApiResponse.<SocialUserCardResponse>builder()
                .message("Đã chấp nhận lời mời kết bạn.")
                .result(friendshipService.acceptRequest(requesterUserId))
                .build();
    }

    @DeleteMapping("/requests/{requesterUserId}/reject")
    public ApiResponse<Void> rejectRequest(@PathVariable String requesterUserId) {
        friendshipService.rejectRequest(requesterUserId);
        return ApiResponse.<Void>builder().message("Đã từ chối lời mời kết bạn.").build();
    }

    @DeleteMapping("/requests/{targetUserId}")
    public ApiResponse<Void> cancelRequest(@PathVariable String targetUserId) {
        friendshipService.cancelRequest(targetUserId);
        return ApiResponse.<Void>builder().message("Đã hủy lời mời kết bạn.").build();
    }

    @DeleteMapping("/{friendUserId}")
    public ApiResponse<Void> unfriend(@PathVariable String friendUserId) {
        friendshipService.unfriend(friendUserId);
        return ApiResponse.<Void>builder().message("Đã hủy kết bạn.").build();
    }

    @PostMapping("/block/{targetUserId}")
    public ApiResponse<Void> block(@PathVariable String targetUserId) {
        friendshipService.blockUser(targetUserId);
        return ApiResponse.<Void>builder().message("Đã chặn người dùng.").build();
    }

    @DeleteMapping("/block/{targetUserId}")
    public ApiResponse<Void> unblock(@PathVariable String targetUserId) {
        friendshipService.unblockUser(targetUserId);
        return ApiResponse.<Void>builder().message("Đã bỏ chặn người dùng.").build();
    }
}
