package org.example.edushare.feature.user.service;

import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.academic.entity.Faculty;
import org.example.edushare.feature.academic.entity.Major;
import org.example.edushare.feature.academic.repository.FacultyRepository;
import org.example.edushare.feature.academic.repository.MajorRepository;
import org.example.edushare.feature.user.dto.request.ProfileUpdateRequest;
import org.example.edushare.feature.user.dto.response.ProfileResponse;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest
@Import({ProfileService.class, ProfileServiceTest.StorageConfig.class})
class ProfileServiceTest {

    @Autowired
    private ProfileService profileService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private FacultyRepository facultyRepository;
    @Autowired
    private MajorRepository majorRepository;
    @Autowired
    private TestR2StorageService storageService;

    private User user;
    private Faculty faculty;
    private Major major;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(
                new TestingAuthenticationToken("student@example.com", null, "USER"));

        faculty = facultyRepository.save(Faculty.builder()
                .code("FIT")
                .name("Công nghệ Thông tin")
                .build());
        major = majorRepository.save(Major.builder()
                .code("SE")
                .name("Kỹ thuật Phần mềm")
                .faculty(faculty)
                .build());
        Profile profile = Profile.builder()
                .fullName("Nguyễn Văn A")
                .phone("0900000000")
                .bio("Bio cũ")
                .major(major)
                .build();
        user = User.builder()
                .email("student@example.com")
                .createdAt(LocalDateTime.of(2024, 9, 1, 8, 0))
                .updatedAt(LocalDateTime.of(2024, 9, 1, 8, 0))
                .build();
        user.attachProfile(profile);
        user = userRepository.saveAndFlush(user);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void returnsTheCurrentProfileWithAcademicInformation() {
        ProfileResponse response = profileService.getMyProfile();

        assertThat(response.getEmail()).isEqualTo("student@example.com");
        assertThat(response.getFacultyName()).isEqualTo("Công nghệ Thông tin");
        assertThat(response.getMajorName()).isEqualTo("Kỹ thuật Phần mềm");
    }

    @Test
    void updatesEditableProfileFieldsAndNormalizesBlankValues() {
        ProfileUpdateRequest request = new ProfileUpdateRequest(
                "  Nguyễn Văn B  ",
                " 0912345678 ",
                " Giới thiệu mới ",
                faculty.getId(),
                major.getId());

        ProfileResponse response = profileService.updateMyProfile(request);

        assertThat(response.getFullName()).isEqualTo("Nguyễn Văn B");
        assertThat(response.getPhone()).isEqualTo("0912345678");
        assertThat(response.getBio()).isEqualTo("Giới thiệu mới");
        assertThat(userRepository.findById(user.getId()).orElseThrow().getProfile().getFullName())
                .isEqualTo("Nguyễn Văn B");
    }

    @Test
    void uploadsAndConnectsAValidAvatarToTheProfile() throws Exception {
        byte[] png = Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=");
        MockMultipartFile file = new MockMultipartFile("file", "avatar.png", "image/png", png);

        ProfileResponse response = profileService.updateMyAvatar(file);

        assertThat(response.getAvatarUrl()).contains("/api/users/me/profile/avatar?v=");
        assertThat(userRepository.findById(user.getId()).orElseThrow().getProfile().getAvatarObjectKey())
                .isEqualTo("profile-avatars/avatar.png");
        assertThat(storageService.uploadedFile).isSameAs(file);
    }

    @Test
    void rejectsAMajorThatDoesNotBelongToTheSelectedFaculty() {
        ProfileUpdateRequest request = new ProfileUpdateRequest(
                "Nguyễn Văn A", null, null, "wrong-faculty", major.getId());

        assertThatThrownBy(() -> profileService.updateMyProfile(request))
                .isInstanceOfSatisfying(AppException.class,
                        exception -> assertThat(exception.getErrorCode()).isEqualTo(ErrorCode.MAJOR_NOT_FOUND));
    }

    @TestConfiguration
    static class StorageConfig {
        @Bean
        TestR2StorageService storageService() {
            return new TestR2StorageService();
        }
    }

    static class TestR2StorageService extends R2StorageService {
        MultipartFile uploadedFile;

        TestR2StorageService() {
            super(null);
        }

        @Override
        public String uploadProfileAvatar(MultipartFile file) throws IOException {
            uploadedFile = file;
            return "profile-avatars/avatar.png";
        }

        @Override
        public void delete(String objectKey) {
            // No external storage is used by this focused service test.
        }
    }
}
