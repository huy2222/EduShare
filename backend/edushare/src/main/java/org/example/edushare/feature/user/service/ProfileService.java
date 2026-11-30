package org.example.edushare.feature.user.service;

import javax.imageio.ImageIO;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.academic.entity.Major;
import org.example.edushare.feature.academic.repository.MajorRepository;
import org.example.edushare.feature.user.dto.request.ProfileUpdateRequest;
import org.example.edushare.feature.user.dto.response.ProfileResponse;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ProfileService {

    private static final long MAX_AVATAR_SIZE = 5L * 1024 * 1024;
    private static final Set<String> AVATAR_CONTENT_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

    private final UserRepository userRepository;
    private final MajorRepository majorRepository;
    private final R2StorageService storageService;

    @Transactional(readOnly = true)
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('PROFILE_VIEW_OWN')")
    public ProfileResponse getMyProfile() {
        return toResponse(getAuthenticatedUser());
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('PROFILE_UPDATE_OWN')")
    public ProfileResponse updateMyProfile(ProfileUpdateRequest request) {
        User user = getAuthenticatedUser();
        Profile profile = user.getProfile();
        if (profile == null) {
            profile = Profile.builder().fullName(request.getFullName().trim()).build();
            user.attachProfile(profile);
        }

        profile.setFullName(request.getFullName().trim());
        profile.setPhone(trimToNull(request.getPhone()));
        profile.setBio(trimToNull(request.getBio()));
        profile.setMajor(resolveMajor(request.getFacultyId(), request.getMajorId()));

        userRepository.saveAndFlush(user);
        return toResponse(user);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('PROFILE_UPDATE_OWN')")
    public ProfileResponse updateMyAvatar(MultipartFile file) throws IOException {
        validateAvatar(file);
        User user = getAuthenticatedUser();
        Profile profile = user.getProfile();
        if (profile == null) {
            String fallbackName = user.getEmail().substring(0, user.getEmail().indexOf('@'));
            profile = Profile.builder().fullName(fallbackName).build();
            user.attachProfile(profile);
        }

        String newObjectKey = storageService.uploadProfileAvatar(file);
        String oldObjectKey = profile.getAvatarObjectKey();
        try {
            profile.setAvatarObjectKey(newObjectKey);
            profile.setAvatarContentType(file.getContentType().toLowerCase());
            userRepository.saveAndFlush(user);
        } catch (RuntimeException exception) {
            try {
                storageService.delete(newObjectKey);
            } catch (RuntimeException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw exception;
        }

        if (StringUtils.hasText(oldObjectKey)) {
            try {
                storageService.delete(oldObjectKey);
            } catch (RuntimeException ignored) {
                // The new avatar is already saved; a failed best-effort cleanup must not roll it back.
            }
        }
        return toResponse(user);
    }

    @Transactional(readOnly = true)
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('PROFILE_VIEW_OWN')")
    public ResponseEntity<byte[]> getMyAvatar() {
        Profile profile = getAuthenticatedUser().getProfile();
        if (profile == null || !StringUtils.hasText(profile.getAvatarObjectKey())) {
            throw new AppException(ErrorCode.PROFILE_AVATAR_NOT_FOUND);
        }
        var bytes = storageService.getProfileAvatarBytes(profile.getAvatarObjectKey());
        MediaType contentType = MediaType.parseMediaType(
                StringUtils.hasText(profile.getAvatarContentType())
                        ? profile.getAvatarContentType()
                        : MediaType.APPLICATION_OCTET_STREAM_VALUE);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .contentType(contentType)
                .body(bytes.asByteArray());
    }

    private User getAuthenticatedUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }

    private Major resolveMajor(String facultyId, String majorId) {
        boolean hasFaculty = StringUtils.hasText(facultyId);
        boolean hasMajor = StringUtils.hasText(majorId);
        if (!hasFaculty && !hasMajor) {
            return null;
        }
        if (!hasFaculty || !hasMajor) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        return majorRepository.findByIdAndFacultyId(majorId.trim(), facultyId.trim())
                .orElseThrow(() -> new AppException(ErrorCode.MAJOR_NOT_FOUND));
    }

    private ProfileResponse toResponse(User user) {
        Profile profile = user.getProfile();
        Major major = profile == null ? null : profile.getMajor();

        return ProfileResponse.builder()
                .id(profile == null ? null : profile.getId())
                .fullName(profile == null ? null : profile.getFullName())
                .email(user.getEmail())
                .phone(profile == null ? null : profile.getPhone())
                .bio(profile == null ? null : profile.getBio())
                .facultyId(major == null ? null : major.getFaculty().getId())
                .facultyName(major == null ? null : major.getFaculty().getName())
                .majorId(major == null ? null : major.getId())
                .majorName(major == null ? null : major.getName())
                .avatarUrl(profile == null || !StringUtils.hasText(profile.getAvatarObjectKey())
                        ? null
                        : "/api/users/me/profile/avatar?v="
                                + Integer.toUnsignedString(profile.getAvatarObjectKey().hashCode()))
                .createdAt(profile == null ? user.getCreatedAt() : profile.getCreatedAt())
                .updatedAt(profile == null ? user.getUpdatedAt() : profile.getUpdatedAt())
                .build();
    }

    private String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private void validateAvatar(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.PROFILE_AVATAR_INVALID);
        }
        if (file.getSize() > MAX_AVATAR_SIZE) {
            throw new AppException(ErrorCode.PROFILE_AVATAR_TOO_LARGE);
        }
        String contentType = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
        if (!AVATAR_CONTENT_TYPES.contains(contentType)) {
            throw new AppException(ErrorCode.PROFILE_AVATAR_INVALID);
        }
        try (var input = file.getInputStream()) {
            var image = ImageIO.read(input);
            if (image == null || image.getWidth() <= 0 || image.getHeight() <= 0) {
                throw new AppException(ErrorCode.PROFILE_AVATAR_INVALID);
            }
        } catch (IOException exception) {
            throw new AppException(ErrorCode.PROFILE_AVATAR_INVALID);
        }
    }
}
