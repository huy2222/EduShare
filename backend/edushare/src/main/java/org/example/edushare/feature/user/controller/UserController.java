package org.example.edushare.feature.user.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.user.dto.request.ProfileUpdateRequest;
import org.example.edushare.feature.user.dto.response.ProfileResponse;
import org.example.edushare.feature.user.dto.response.UserResponse;
import org.example.edushare.feature.user.service.ProfileService;
import org.example.edushare.feature.user.service.UserService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

@RestController
@RequestMapping({"/users", "/api/v1/users"})
@RequiredArgsConstructor
public class UserController {
    private final UserService userService;
    private final ProfileService profileService;

    @GetMapping("/me")
    public ApiResponse<UserResponse> me() {
        return ApiResponse.<UserResponse>builder()
                .result(userService.getMyInfo())
                .build();
    }

    @GetMapping("/me/profile")
    public ApiResponse<ProfileResponse> getMyProfile() {
        return ApiResponse.<ProfileResponse>builder()
                .result(profileService.getMyProfile())
                .build();
    }

    @PutMapping("/me/profile")
    public ApiResponse<ProfileResponse> updateMyProfile(
            @Valid @RequestBody ProfileUpdateRequest request) {
        return ApiResponse.<ProfileResponse>builder()
                .result(profileService.updateMyProfile(request))
                .build();
    }

    @PutMapping(value = "/me/profile/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ProfileResponse> updateMyAvatar(
            @RequestPart("file") MultipartFile file) throws IOException {
        return ApiResponse.<ProfileResponse>builder()
                .message("Ảnh đại diện đã được cập nhật.")
                .result(profileService.updateMyAvatar(file))
                .build();
    }

    @GetMapping("/me/profile/avatar")
    public ResponseEntity<byte[]> getMyAvatar() {
        return profileService.getMyAvatar();
    }

    @PutMapping(value = "/me/profile/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ProfileResponse> updateMyCover(
            @RequestPart("file") MultipartFile file) throws IOException {
        return ApiResponse.<ProfileResponse>builder()
                .message("Ảnh bìa hồ sơ đã được cập nhật.")
                .result(profileService.updateMyCover(file))
                .build();
    }

    @DeleteMapping("/me/profile/cover")
    public ApiResponse<ProfileResponse> deleteMyCover() {
        return ApiResponse.<ProfileResponse>builder()
                .message("Đã gỡ ảnh bìa hồ sơ.")
                .result(profileService.deleteMyCover())
                .build();
    }

    @GetMapping("/me/profile/cover")
    public ResponseEntity<byte[]> getMyCover() {
        return profileService.getMyCover();
    }
}
