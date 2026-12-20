package org.example.edushare.feature.post.controller;

import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import org.example.edushare.config.AcademicDataInitializer;
import org.example.edushare.feature.post.PostImageUrls;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostComment;
import org.example.edushare.feature.post.entity.PostImageUpload;
import org.example.edushare.feature.post.entity.PostImageUploadStatus;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionImage;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostCommentRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.social.entity.Friendship;
import org.example.edushare.feature.social.entity.FriendshipStatus;
import org.example.edushare.feature.social.entity.UserBlock;
import org.example.edushare.feature.social.repository.FriendshipRepository;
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
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

import java.time.LocalDateTime;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:post-interactions;MODE=MySQL;DB_CLOSE_DELAY=-1")
@Transactional
class PostInteractionControllerIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private PostRepository posts;
    @Autowired private PostCommentRepository postComments;
    @Autowired private PostVersionRepository postVersions;
    @Autowired private FriendshipRepository friendships;
    @Autowired private EntityManager entityManager;

    @MockitoBean private R2StorageService storage;
    @MockitoBean private AcademicDataInitializer academicInitializer;

    private MockMvc mvc;
    private User author;
    private User friend;
    private User stranger;
    private User admin;
    private Post publicPost;
    private Post friendsPost;

    @BeforeEach
    void setUp() {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
        author = createUser("post-author@hcmute.edu.vn", "Tác giả Bài viết");
        friend = createUser("post-friend@hcmute.edu.vn", "Bạn bè Thân thiết");
        stranger = createUser("post-stranger@hcmute.edu.vn", "Sinh viên Khác");
        admin = createUser("post-admin@hcmute.edu.vn", "Quản trị viên");

        friendships.saveAndFlush(Friendship.builder()
                .requester(author)
                .addressee(friend)
                .pairKey(Friendship.buildPairKey(author.getId(), friend.getId()))
                .status(FriendshipStatus.ACCEPTED)
                .acceptedAt(LocalDateTime.now())
                .build());

        publicPost = createPost(author, PostVisibility.PUBLIC, "Chia sẻ đề cương Mạng máy tính");
        friendsPost = createPost(author, PostVisibility.FRIENDS, "Ghi chú riêng nhóm bạn");
        entityManager.flush();
        entityManager.clear();
    }

    @Test
    void publicFeedImageIsReadableByAnotherAccountAndGuest() throws Exception {
        String url = attachImage(publicPost.getPublishedVersion(), "/edushare/api/v1/v1");
        mvc.perform(get("/api/v1/posts/feed").with(user(stranger.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].images[0].imageUrl").value(url.replace("/api/v1/", "/api/")));
        mvc.perform(get(url).with(user(stranger.getEmail())))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(content().bytes(new byte[]{1, 2, 3}));
        mvc.perform(get(url)).andExpect(status().isOk());
    }

    @Test
    void friendsImageRequiresFriendshipAndRespectsBlocks() throws Exception {
        String url = attachImage(friendsPost.getPublishedVersion(), "/api");
        mvc.perform(get(url).with(user(friend.getEmail()))).andExpect(status().isOk());
        mvc.perform(get(url).with(user(stranger.getEmail()))).andExpect(status().isForbidden());
        mvc.perform(get(url)).andExpect(status().isForbidden());
        entityManager.persist(UserBlock.builder().blocker(author).blocked(friend).build());
        entityManager.flush();
        mvc.perform(get(url).with(user(friend.getEmail()))).andExpect(status().isForbidden());
    }

    @Test
    void imageAccessEndsWhenPostIsHiddenOrMadePrivate() throws Exception {
        String url = attachImage(publicPost.getPublishedVersion(), "/api");
        Post post = posts.findById(publicPost.getId()).orElseThrow();
        post.setStatus(PostStatus.HIDDEN);
        posts.saveAndFlush(post);
        mvc.perform(get(url).with(user(friend.getEmail()))).andExpect(status().isForbidden());
        post.setStatus(PostStatus.PUBLISHED);
        post.setVisibility(PostVisibility.PRIVATE);
        posts.saveAndFlush(post);
        mvc.perform(get(url).with(user(friend.getEmail()))).andExpect(status().isForbidden());
        mvc.perform(get(url)).andExpect(status().isForbidden());
        verifyNoInteractions(storage);
    }

    @Test
    void unpublishedEditImageIsRestrictedToOwnerAndModerators() throws Exception {
        Post post = posts.findById(publicPost.getId()).orElseThrow();
        PostVersion edit = postVersions.saveAndFlush(PostVersion.builder().post(post).versionNumber(2)
                .content("Edited").status(PostVersionStatus.PENDING).build());
        post.setLatestVersion(edit);
        String url = attachImage(edit, "/api");
        mvc.perform(get(url).with(user(stranger.getEmail()))).andExpect(status().isForbidden());
        mvc.perform(get(url)).andExpect(status().isForbidden());
        verifyNoInteractions(storage);
        mvc.perform(get(url).with(user(author.getEmail()))).andExpect(status().isOk());
        mvc.perform(get(url).with(user(admin.getEmail()).roles("ADMIN"))).andExpect(status().isOk());
    }

    private String attachImage(PostVersion version, String prefix) {
        PostImageUpload upload = PostImageUpload.builder().owner(author).objectKey("posts/photo.png")
                .originalName("photo.png").contentType("image/png").status(PostImageUploadStatus.CONSUMED).build();
        entityManager.persist(upload);
        String path = PostImageUrls.forUpload(upload.getId()).substring("/api".length());
        entityManager.persist(PostVersionImage.builder().postVersion(version)
                .imageUrl(prefix + path).displayOrder(0).build());
        entityManager.flush();
        entityManager.clear();
        when(storage.getPostImageBytes(upload.getObjectKey()))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), new byte[]{1, 2, 3}));
        return "/api/v1" + path;
    }

    @Test
    void singleLikeSaveShareAndFriendsScopeFeedWorkCorrectly() throws Exception {
        // Stranger only sees public post
        mvc.perform(get("/api/v1/posts/feed").with(user(stranger.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(1))
                .andExpect(jsonPath("$.result.items[0].id").value(publicPost.getId()));

        // Friend sees both in scope=all and scope=friends
        mvc.perform(get("/api/v1/posts/feed").param("scope", "friends").with(user(friend.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(2));

        // Like, likes list, save, saved feed, share
        mvc.perform(put("/api/v1/posts/" + publicPost.getId() + "/like")
                        .with(user(friend.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.count").value(1))
                .andExpect(jsonPath("$.result.active").value(true));

        mvc.perform(get("/api/v1/posts/" + publicPost.getId() + "/likes")
                        .with(user(stranger.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].userId").value(friend.getId()));

        mvc.perform(put("/api/v1/posts/" + friendsPost.getId() + "/save")
                        .with(user(friend.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.count").value(1));

        mvc.perform(get("/api/v1/posts/saved").with(user(friend.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].id").value(friendsPost.getId()));

        mvc.perform(post("/api/v1/posts/" + publicPost.getId() + "/share")
                        .with(user(stranger.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.count").value(1));

        // Friend feed item shows likedByMe=true for friend
        mvc.perform(get("/api/v1/posts/" + publicPost.getId()).with(user(friend.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.likedByMe").value(true))
                .andExpect(jsonPath("$.result.reactions").value(1))
                .andExpect(jsonPath("$.result.shares").value(1));
    }

    @Test
    void multiLevelPostCommentsEditDeleteLikeAndModerationReportWork() throws Exception {
        String c0 = createComment(publicPost.getId(), friend, "{\"content\":\"Bình luận gốc\"}");
        String c1 = createComment(publicPost.getId(), author, "{\"content\":\"Trả lời cấp 1\",\"parentId\":\"" + c0 + "\"}");
        String c2 = createComment(publicPost.getId(), stranger, "{\"content\":\"Trả lời cấp 2\",\"parentId\":\"" + c1 + "\"}");
        String c3 = createComment(publicPost.getId(), friend, "{\"content\":\"Trả lời cấp 3\",\"parentId\":\"" + c2 + "\"}");

        // Verify replyCounts at each level
        mvc.perform(get("/api/v1/posts/" + publicPost.getId() + "/comments").with(user(friend.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].id").value(c0))
                .andExpect(jsonPath("$.result.items[0].replyCount").value(1));

        mvc.perform(get("/api/v1/posts/" + publicPost.getId() + "/comments")
                        .param("parentId", c1)
                        .with(user(friend.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].id").value(c2))
                .andExpect(jsonPath("$.result.items[0].replyCount").value(1))
                .andExpect(jsonPath("$.result.items[0].replyToAuthor").value("Tác giả Bài viết"));

        // Edit c2 by owner (stranger) succeeds, by non-owner forbidden
        mvc.perform(put("/api/v1/posts/" + publicPost.getId() + "/comments/" + c2)
                        .with(user(friend.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Hack\"}"))
                .andExpect(status().isForbidden());

        mvc.perform(put("/api/v1/posts/" + publicPost.getId() + "/comments/" + c2)
                        .with(user(stranger.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Đã chỉnh sửa cấp 2\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.content").value("Đã chỉnh sửa cấp 2"))
                .andExpect(jsonPath("$.result.edited").value(true));

        // Like c3
        mvc.perform(put("/api/v1/posts/" + publicPost.getId() + "/comments/" + c3 + "/like")
                        .with(user(author.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.likeCount").value(1))
                .andExpect(jsonPath("$.result.liked").value(true));

        // Report c2 -> Admin resolves & hides c2
        var repRes = mvc.perform(post("/api/v1/reports")
                        .with(user(friend.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetType":"POST_COMMENT","targetId":"%s","reason":"SPAM_OR_DUPLICATE","description":"Spam"}
                                """.formatted(c2)))
                .andExpect(status().isCreated())
                .andReturn();
        String reportId = JsonPath.read(repRes.getResponse().getContentAsString(), "$.result.id");

        mvc.perform(post("/api/v1/admin/reports/" + reportId + "/resolve")
                        .with(user(admin.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_RESOLVE")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"action":"HIDE_TARGET","resolutionNote":"Ẩn bình luận vi phạm"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("RESOLVED"))
                .andExpect(jsonPath("$.result.postComment.hidden").value(true));

        // Hiding c2 also makes c3 unreachable, so only c0 and c1 remain visible
        mvc.perform(get("/api/v1/posts/" + publicPost.getId()).with(user(author.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.comments").value(2));

        // Non-author / non-post-owner cannot delete c0
        mvc.perform(delete("/api/v1/posts/" + publicPost.getId() + "/comments/" + c0)
                        .with(user(stranger.getEmail())).with(csrf()))
                .andExpect(status().isForbidden());

        // Delete parent c0 -> cascades to c1, c2, c3 and disappears completely (no placeholder)
        mvc.perform(delete("/api/v1/posts/" + publicPost.getId() + "/comments/" + c0)
                        .with(user(friend.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.deletedCount").value(4))
                .andExpect(jsonPath("$.result.commentCount").value(0));

        mvc.perform(get("/api/v1/posts/" + publicPost.getId() + "/comments").with(user(author.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(0))
                .andExpect(jsonPath("$.result.items").isEmpty());

        mvc.perform(get("/api/v1/posts/" + publicPost.getId() + "/comments")
                        .param("parentId", c0)
                        .with(user(author.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(0));

        mvc.perform(get("/api/v1/posts/" + publicPost.getId()).with(user(author.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.comments").value(0));

        // Post author can delete another user's comment on their post
        String strangerComment = createComment(publicPost.getId(), stranger, "{\"content\":\"Bình luận mới\"}");
        mvc.perform(delete("/api/v1/posts/" + publicPost.getId() + "/comments/" + strangerComment)
                        .with(user(author.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.deletedCount").value(1))
                .andExpect(jsonPath("$.result.commentCount").value(0));

        // Orphaned child under an already soft-deleted parent and stale post.commentCount do not leak into UI count
        Post managedPost = posts.findById(publicPost.getId()).orElseThrow();
        PostComment legacyDeletedParent = postComments.saveAndFlush(PostComment.builder()
                .post(managedPost)
                .author(friend)
                .depth(0)
                .content("Bình luận cũ đã xóa")
                .deletedAt(LocalDateTime.now().minusHours(1))
                .build());
        postComments.saveAndFlush(PostComment.builder()
                .post(managedPost)
                .author(author)
                .parent(legacyDeletedParent)
                .depth(1)
                .content("Phản hồi mồ côi cũ")
                .build());
        managedPost.setCommentCount(1L);
        posts.saveAndFlush(managedPost);
        entityManager.clear();

        mvc.perform(get("/api/v1/posts/feed").with(user(stranger.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].comments").value(0));
        mvc.perform(get("/api/v1/posts/" + publicPost.getId()).with(user(stranger.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.comments").value(0));
        mvc.perform(get("/api/v1/posts/" + publicPost.getId() + "/comments").with(user(stranger.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(0))
                .andExpect(jsonPath("$.result.totalVisibleComments").value(0));
    }

    private String createComment(String postId, User actor, String jsonBody) throws Exception {
        var res = mvc.perform(post("/api/v1/posts/" + postId + "/comments")
                        .with(user(actor.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonBody))
                .andExpect(status().isOk())
                .andReturn();
        return JsonPath.read(res.getResponse().getContentAsString(), "$.result.id");
    }

    private User createUser(String email, String fullName) {
        User u = User.builder()
                .email(email)
                .status(UserStatus.ACTIVE)
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();
        u.attachProfile(Profile.builder().fullName(fullName).build());
        return users.saveAndFlush(u);
    }

    private Post createPost(User postAuthor, PostVisibility visibility, String content) {
        Post post = posts.saveAndFlush(Post.builder()
                .author(postAuthor)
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
        return posts.saveAndFlush(post);
    }
}
