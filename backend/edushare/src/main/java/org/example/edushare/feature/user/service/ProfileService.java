package org.example.edushare.feature.user.service;

import javax.imageio.ImageIO;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.academic.entity.Major;
import org.example.edushare.feature.academic.repository.MajorRepository;
import org.example.edushare.feature.user.dto.request.ProfileUpdateRequest;
import org.example.edushare.feature.user.dto.response.ProfileResponse;
import org.example.edushare.feature.user.entity.MessagePermission;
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
    private static final long MAX_COVER_SIZE = 8L * 1024 * 1024;
    private static final Set<String> IMAGE_CONTENT_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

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
        profile.setCohort(trimToNull(request.getCohort()));
        if (request.getShowEmailPublic() != null) {
            profile.setShowEmailPublic(request.getShowEmailPublic());
        }
        if (request.getShowPhonePublic() != null) {
            profile.setShowPhonePublic(request.getShowPhonePublic());
        }
        if (request.getMessagePermission() != null) {
            profile.setMessagePermission(request.getMessagePermission());
        }
        profile.setMajor(resolveMajor(request.getFacultyId(), request.getMajorId()));

        userRepository.saveAndFlush(user);
        return toResponse(user);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('PROFILE_UPDATE_OWN')")
    public ProfileResponse updateMyAvatar(MultipartFile file) throws IOException {
        validateImage(file, MAX_AVATAR_SIZE, ErrorCode.PROFILE_AVATAR_INVALID, ErrorCode.PROFILE_AVATAR_TOO_LARGE);
        User user = getAuthenticatedUser();
        Profile profile = ensureProfile(user);

        String newObjectKey = storageService.uploadProfileAvatar(file);
        String oldObjectKey = profile.getAvatarObjectKey();
        try {
            profile.setAvatarObjectKey(newObjectKey);
            profile.setAvatarContentType(file.getContentType().toLowerCase());
            userRepository.saveAndFlush(user);
        } catch (RuntimeException exception) {
            deleteQuietly(newObjectKey, exception);
            throw exception;
        }

        deleteBestEffort(oldObjectKey);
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
        return imageResponse(bytes.asByteArray(), profile.getAvatarContentType());
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('PROFILE_UPDATE_OWN')")
    public ProfileResponse updateMyCover(MultipartFile file) throws IOException {
        validateImage(file, MAX_COVER_SIZE, ErrorCode.PROFILE_COVER_INVALID, ErrorCode.PROFILE_COVER_TOO_LARGE);
        User user = getAuthenticatedUser();
        Profile profile = ensureProfile(user);

        String newObjectKey = storageService.uploadProfileCover(file);
        String oldObjectKey = profile.getCoverObjectKey();
        try {
            profile.setCoverObjectKey(newObjectKey);
            profile.setCoverContentType(file.getContentType().toLowerCase());
            userRepository.saveAndFlush(user);
        } catch (RuntimeException exception) {
            deleteQuietly(newObjectKey, exception);
            throw exception;
        }

        deleteBestEffort(oldObjectKey);
        return toResponse(user);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('PROFILE_UPDATE_OWN')")
    public ProfileResponse deleteMyCover() {
        User user = getAuthenticatedUser();
        Profile profile = user.getProfile();
        if (profile != null && StringUtils.hasText(profile.getCoverObjectKey())) {
            String oldObjectKey = profile.getCoverObjectKey();
            profile.setCoverObjectKey(null);
            profile.setCoverContentType(null);
            userRepository.saveAndFlush(user);
            deleteBestEffort(oldObjectKey);
        }
        return toResponse(user);
    }

    @Transactional(readOnly = true)
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.has('PROFILE_VIEW_OWN')")
    public ResponseEntity<byte[]> getMyCover() {
        Profile profile = getAuthenticatedUser().getProfile();
        if (profile == null || !StringUtils.hasText(profile.getCoverObjectKey())) {
            throw new AppException(ErrorCode.PROFILE_COVER_NOT_FOUND);
        }
        var bytes = storageService.getProfileCoverBytes(profile.getCoverObjectKey());
        return imageResponse(bytes.asByteArray(), profile.getCoverContentType());
    }

    private Profile ensureProfile(User user) {
        Profile profile = user.getProfile();
        if (profile != null) {
            return profile;
        }
        String fallbackName = user.getEmail().contains("@")
                ? user.getEmail().substring(0, user.getEmail().indexOf('@'))
                : user.getEmail();
        profile = Profile.builder().fullName(fallbackName).build();
        user.attachProfile(profile);
        return profile;
    }

    private ResponseEntity<byte[]> imageResponse(byte[] bytes, String contentTypeValue) {
        MediaType contentType = MediaType.parseMediaType(
                StringUtils.hasText(contentTypeValue) ? contentTypeValue : MediaType.APPLICATION_OCTET_STREAM_VALUE);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .contentType(contentType)
                .body(bytes);
    }

    private void deleteQuietly(String objectKey, RuntimeException primary) {
        try {
            storageService.delete(objectKey);
        } catch (RuntimeException cleanupException) {
            primary.addSuppressed(cleanupException);
        }
    }

    private void deleteBestEffort(String objectKey) {
        if (!StringUtils.hasText(objectKey)) {
            return;
        }
        try {
            storageService.delete(objectKey);
        } catch (RuntimeException ignored) {
            // Best-effort cleanup must not roll back already persisted profile metadata.
        }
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
                .userId(user.getId())
                .fullName(profile == null ? null : profile.getFullName())
                .email(user.getEmail())
                .phone(profile == null ? null : profile.getPhone())
                .bio(profile == null ? null : profile.getBio())
                .cohort(profile == null ? null : profile.getCohort())
                .facultyId(major == null ? null : major.getFaculty().getId())
                .facultyName(major == null ? null : major.getFaculty().getName())
                .majorId(major == null ? null : major.getId())
                .majorName(major == null ? null : major.getName())
                .avatarUrl(profile == null || !StringUtils.hasText(profile.getAvatarObjectKey())
                        ? null
                        : "/api/users/me/profile/avatar?v="
                                + Integer.toUnsignedString(profile.getAvatarObjectKey().hashCode()))
                .coverUrl(profile == null || !StringUtils.hasText(profile.getCoverObjectKey())
                        ? null
                        : "/api/users/me/profile/cover?v="
                                + Integer.toUnsignedString(profile.getCoverObjectKey().hashCode()))
                .showEmailPublic(profile != null && profile.isShowEmailPublic())
                .showPhonePublic(profile != null && profile.isShowPhonePublic())
                .messagePermission(profile == null || profile.getMessagePermission() == null
                        ? MessagePermission.EVERYONE
                        : profile.getMessagePermission())
                .createdAt(profile == null ? user.getCreatedAt() : profile.getCreatedAt())
                .updatedAt(profile == null ? user.getUpdatedAt() : profile.getUpdatedAt())
                .build();
    }

    private String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private void validateImage(MultipartFile file, long maxSize, ErrorCode invalidCode, ErrorCode tooLargeCode) {
        if (file == null || file.isEmpty()) {
            throw new AppException(invalidCode);
        }
        if (file.getSize() > maxSize) {
            throw new AppException(tooLargeCode);
        }
        String contentType = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
        if (!IMAGE_CONTENT_TYPES.contains(contentType)) {
            throw new AppException(invalidCode);
        }
        try (var input = file.getInputStream()) {
            var image = ImageIO.read(input);
            if (image == null || image.getWidth() <= 0 || image.getHeight() <= 0) {
                throw new AppException(invalidCode);
            }
        } catch (IOException exception) {
            throw new AppException(invalidCode);
        }
    }
}
