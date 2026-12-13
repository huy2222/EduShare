package org.example.edushare.feature.social;

import jakarta.persistence.EntityManager;
import org.example.edushare.config.AcademicDataInitializer;
import org.example.edushare.feature.academic.entity.Faculty;
import org.example.edushare.feature.academic.entity.Major;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.academic.entity.SubjectFollow;
import org.example.edushare.feature.academic.repository.FacultyRepository;
import org.example.edushare.feature.academic.repository.MajorRepository;
import org.example.edushare.feature.academic.repository.SubjectFollowRepository;
import org.example.edushare.feature.academic.repository.SubjectRepository;
import org.example.edushare.feature.notification.entity.NotificationType;
import org.example.edushare.feature.notification.repository.NotificationRepository;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.user.entity.MessagePermission;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:social-tests;MODE=MySQL;DB_CLOSE_DELAY=-1")
@Transactional
class SocialAndFriendControllerIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private FacultyRepository faculties;
    @Autowired private MajorRepository majors;
    @Autowired private SubjectRepository subjects;
    @Autowired private SubjectFollowRepository subjectFollows;
    @Autowired private PostRepository posts;
    @Autowired private PostVersionRepository postVersions;
    @Autowired private NotificationRepository notifications;
    @Autowired private EntityManager entityManager;

    @MockitoBean private R2StorageService storage;
    @MockitoBean private AcademicDataInitializer academicInitializer;

    private MockMvc mvc;
    private Faculty fit;
    private Major se;
    private User alice;
    private User bob;
    private User carol;

    @BeforeEach
    void setUp() {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
        fit = faculties.saveAndFlush(Faculty.builder().code("FIT_SOC").name("Công nghệ thông tin").build());
        se = majors.saveAndFlush(Major.builder().code("SE_SOC").name("Kỹ thuật phần mềm").faculty(fit).build());
        alice = createUser("alice@hcmute.edu.vn", "Nguyễn Minh Thiện", "K22");
        bob = createUser("bob@hcmute.edu.vn", "Trần Quốc Bảo", "K22");
        carol = createUser("carol@hcmute.edu.vn", "Lê Thảo Vy", "K23");
    }

    @Test
    void profileCoverPrivacyUpdateAndPublicProfileRespectVisibility() throws Exception {
        byte[] png = pngBytes();
        when(storage.uploadProfileCover(any())).thenReturn("profile-covers/alice-cover.png");
        when(storage.getProfileCoverBytes("profile-covers/alice-cover.png"))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), png));

        MockMultipartFile coverFile = new MockMultipartFile("file", "cover.png", "image/png", png);
        mvc.perform(multipart("/api/v1/users/me/profile/cover")
                        .file(coverFile)
                        .with(request -> {
                            request.setMethod("PUT");
                            return request;
                        })
                        .with(user(alice.getEmail()).authorities(
                                new SimpleGrantedAuthority("PROFILE_VIEW_OWN"),
                                new SimpleGrantedAuthority("PROFILE_UPDATE_OWN")))
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.coverUrl").isNotEmpty());

        String updateBody = """
                {
                  "fullName": "Nguyễn Minh Thiện",
                  "phone": "0901234567",
                  "bio": "Sinh viên CNTT",
                  "facultyId": "%s",
                  "majorId": "%s",
                  "cohort": "K22",
                  "showEmailPublic": true,
                  "showPhonePublic": false,
                  "messagePermission": "FRIENDS_ONLY"
                }
                """.formatted(fit.getId(), se.getId());

        mvc.perform(put("/api/v1/users/me/profile")
                        .with(user(alice.getEmail()).authorities(
                                new SimpleGrantedAuthority("PROFILE_VIEW_OWN"),
                                new SimpleGrantedAuthority("PROFILE_UPDATE_OWN")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.cohort").value("K22"))
                .andExpect(jsonPath("$.result.showEmailPublic").value(true))
                .andExpect(jsonPath("$.result.showPhonePublic").value(false))
                .andExpect(jsonPath("$.result.messagePermission").value("FRIENDS_ONLY"));

        Subject javaSubject = subjects.saveAndFlush(Subject.builder().code("JAVA_SOC").name("Lập trình Java").credits(3).faculty(fit).build());
        subjectFollows.saveAndFlush(new SubjectFollow(javaSubject, alice));

        // Stranger sees email (public), hides phone, cannot message under FRIENDS_ONLY
        mvc.perform(get("/api/v1/users/" + alice.getId() + "/profile")
                        .with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.email").value(alice.getEmail()))
                .andExpect(jsonPath("$.result.phone").doesNotExist())
                .andExpect(jsonPath("$.result.canMessage").value(false))
                .andExpect(jsonPath("$.result.followedSubjects[0].code").value("JAVA_SOC"));

        mvc.perform(get("/api/v1/users/" + alice.getId() + "/cover"))
                .andExpect(status().isOk());
    }

    @Test
    void friendLifecycleMutualFriendsSearchSuggestionsAndBlockWorkEndToEnd() throws Exception {
        // Bob and Carol become friends first
        mvc.perform(post("/api/v1/friends/requests/" + carol.getId())
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.relationshipStatus").value("PENDING_SENT"));

        mvc.perform(post("/api/v1/friends/requests/" + bob.getId() + "/accept")
                        .with(user(carol.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.relationshipStatus").value("FRIENDS"));

        // Alice sends request to Bob
        mvc.perform(post("/api/v1/friends/requests/" + bob.getId())
                        .with(user(alice.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.relationshipStatus").value("PENDING_SENT"));

        // Alice should see Carol as a suggestion with 0 mutual before accepting Bob
        mvc.perform(get("/api/v1/friends/suggestions").with(user(alice.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].userId").value(carol.getId()));

        // Bob accepts Alice -> Alice now has 1 mutual friend with Carol!
        mvc.perform(post("/api/v1/friends/requests/" + alice.getId() + "/accept")
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.relationshipStatus").value("FRIENDS"));

        // Notifications created for request + accept
        assertThat(notifications.findAll()).anyMatch(n -> n.getType() == NotificationType.FRIEND_REQUEST_RECEIVED);
        assertThat(notifications.findAll()).anyMatch(n -> n.getType() == NotificationType.FRIEND_REQUEST_ACCEPTED);

        // Search for Carol from Alice shows 1 mutual friend
        mvc.perform(get("/api/v1/friends/search")
                        .param("query", "Thảo Vy")
                        .with(user(alice.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].userId").value(carol.getId()))
                .andExpect(jsonPath("$.result.items[0].mutualFriendsCount").value(1));

        // Bob creates a FRIENDS-only post and a PUBLIC post
        createPost(bob, PostVisibility.PUBLIC, "Bài công khai của Bảo");
        createPost(bob, PostVisibility.FRIENDS, "Bài bạn bè của Bảo");
        entityManager.flush();
        entityManager.clear();

        // Alice (friend) sees 2 posts on Bob's profile; Carol sees 2; stranger wouldn't
        mvc.perform(get("/api/v1/users/" + bob.getId() + "/posts").with(user(alice.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(2));

        // Alice blocks Bob -> friendship removed, Bob cannot view Alice profile
        mvc.perform(post("/api/v1/friends/block/" + bob.getId())
                        .with(user(alice.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/friends/summary").with(user(alice.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.friendCount").value(0))
                .andExpect(jsonPath("$.result.blockedCount").value(1));

        mvc.perform(get("/api/v1/users/" + alice.getId() + "/profile").with(user(bob.getEmail())))
                .andExpect(status().isForbidden());

        mvc.perform(delete("/api/v1/friends/block/" + bob.getId())
                        .with(user(alice.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/users/" + alice.getId() + "/profile").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.relationshipStatus").value("NONE"));
    }

    private User createUser(String email, String fullName, String cohort) {
        User u = User.builder()
                .email(email)
                .status(UserStatus.ACTIVE)
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();
        u.attachProfile(Profile.builder()
                .fullName(fullName)
                .cohort(cohort)
                .major(se)
                .messagePermission(MessagePermission.EVERYONE)
                .build());
        return users.saveAndFlush(u);
    }

    private void createPost(User author, PostVisibility visibility, String content) {
        Post post = posts.saveAndFlush(Post.builder()
                .author(author)
                .status(PostStatus.PUBLISHED)
                .visibility(visibility)
                .publishedAt(LocalDateTime.now())
                .build());
        PostVersion version = postVersions.saveAndFlush(PostVersion.builder()
                .post(post)
                .versionNumber(1)
                .content(content)
                .status(PostVersionStatus.APPROVED)
                .build());
        post.setLatestVersion(version);
        post.setPublishedVersion(version);
        posts.saveAndFlush(post);
    }

    private byte[] pngBytes() throws Exception {
        BufferedImage img = new BufferedImage(4, 4, BufferedImage.TYPE_INT_RGB);
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ImageIO.write(img, "png", out);
            return out.toByteArray();
        }
    }
}
