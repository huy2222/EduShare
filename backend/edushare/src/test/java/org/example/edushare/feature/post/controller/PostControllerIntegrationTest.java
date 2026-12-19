package org.example.edushare.feature.post.controller;

import jakarta.persistence.EntityManager;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.academic.repository.SubjectRepository;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentType;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.config.AcademicDataInitializer;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.entity.PostVersionDocument;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.post.repository.PostVersionDocumentRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:post-http;MODE=MySQL;DB_CLOSE_DELAY=-1")
@Transactional
class PostControllerIntegrationTest {
    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired PostRepository posts;
    @Autowired PostVersionRepository versions;
    @Autowired PostVersionDocumentRepository links;
    @Autowired DocumentRepository documents;
    @Autowired DocumentVersionRepository documentVersions;
    @Autowired SubjectRepository subjects;
    @Autowired EntityManager entityManager;
    @MockitoBean R2StorageService storage;
    @MockitoBean AcademicDataInitializer academicInitializer;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void publicFeedExposesOnlyApprovedPublicPostsAndCreateRequiresLoginAndCsrf() throws Exception {
        User author = users.save(User.builder().email("post-writer@example.com").build());
        createPost(author, PostVisibility.PUBLIC, PostVersionStatus.APPROVED);
        createPost(author, PostVisibility.PRIVATE, PostVersionStatus.APPROVED);
        createPost(author, PostVisibility.PUBLIC, PostVersionStatus.PENDING);

        mvc.perform(get("/api/v1/posts/feed"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(1))
                .andExpect(jsonPath("$.result.items[0].content").value("Bài đã duyệt"));

        String request = "{\"content\":\"  \",\"visibility\":\"PUBLIC\"}";
        mvc.perform(post("/api/v1/posts").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/posts").with(user(author.getEmail()))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/posts").with(user(author.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isBadRequest());
    }

    @Test
    void usersCanCreateAndViewPersistedComments() throws Exception {
        User author = users.save(User.builder().email("post-comment-author@example.com").build());
        User reader = users.save(User.builder().email("post-comment-reader@example.com").build());
        Post post = posts.saveAndFlush(Post.builder().author(author).status(PostStatus.PUBLISHED)
                .visibility(PostVisibility.PUBLIC).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder().post(post)
                .versionNumber(1).content("Bài viết có bình luận")
                .status(PostVersionStatus.APPROVED).build());
        post.setLatestVersion(version); post.setPublishedVersion(version);
        posts.saveAndFlush(post);
        String endpoint = "/api/v1/posts/" + post.getId() + "/comments";
        mvc.perform(post(endpoint).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Bình luận thật\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(endpoint).with(user(reader.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Bình luận thật\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.content").value("Bình luận thật"));
        mvc.perform(get(endpoint)).andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(1))
                .andExpect(jsonPath("$.result.items[0].status").value("VISIBLE"));
    }

    @Test
    void approvalRequiresPersistedContentDecisionAndRejectsDuplicateSubmission() throws Exception {
        User author = users.save(User.builder().email("post-review-author@example.com").build());
        User moderator = users.save(User.builder().email("post-review-mod@example.com").build());
        Post post = posts.saveAndFlush(Post.builder().author(author).status(PostStatus.UNPUBLISHED)
                .visibility(PostVisibility.PUBLIC).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder().post(post)
                .versionNumber(1).content("Nội dung kiểm duyệt").status(PostVersionStatus.PENDING).build());
        post.setLatestVersion(version);
        posts.saveAndFlush(post);
        String endpoint = "/api/v1/admin/posts/" + post.getId();
        String approve = "{\"action\":\"APPROVED\",\"expectedVersionId\":\"" + version.getId() + "\"}";

        mvc.perform(post(endpoint + "/moderate").with(user(moderator.getEmail())
                        .authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_APPROVE")))
                        .with(csrf()).contentType(MediaType.APPLICATION_JSON).content(approve))
                .andExpect(status().isConflict());
        String decision = "{\"postVersionId\":\"" + version.getId()
                + "\",\"targetKey\":\"CONTENT\",\"decision\":\"ACCEPTED\"}";
        mvc.perform(put(endpoint + "/review-decision").with(user(moderator.getEmail()))
                        .with(csrf()).contentType(MediaType.APPLICATION_JSON).content(decision))
                .andExpect(status().isForbidden());
        mvc.perform(put(endpoint + "/review-decision").with(user(moderator.getEmail())
                        .authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_APPROVE")))
                        .with(csrf()).contentType(MediaType.APPLICATION_JSON).content(decision))
                .andExpect(status().isOk());
        mvc.perform(post(endpoint + "/moderate").with(user(moderator.getEmail())
                        .authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_APPROVE")))
                        .with(csrf()).contentType(MediaType.APPLICATION_JSON).content(approve))
                .andExpect(status().isOk());
        mvc.perform(post(endpoint + "/moderate").with(user(moderator.getEmail())
                        .authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_APPROVE")))
                        .with(csrf()).contentType(MediaType.APPLICATION_JSON).content(approve))
                .andExpect(status().isConflict());
        mvc.perform(get(endpoint).with(user(moderator.getEmail())
                        .authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_APPROVE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.decisions[0].decision").value("ACCEPTED"));
    }

    @Test
    void approvalWaitsForEveryNewDocumentAndReusesAlreadyApprovedDocument() throws Exception {
        User author = users.save(User.builder().email("post-attachments-author@example.com").build());
        User moderator = users.save(User.builder().email("post-attachments-mod@example.com").build());
        Subject subject = subjects.save(Subject.builder().code("POST101").name("Kiểm duyệt bài viết").credits(3).build());
        Document pending = createDocument(author, subject, "Tài liệu mới", false);
        Document approved = createDocument(author, subject, "Tài liệu đã duyệt", true);
        Post post = posts.saveAndFlush(Post.builder().author(author).status(PostStatus.UNPUBLISHED)
                .visibility(PostVisibility.PUBLIC).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder().post(post)
                .versionNumber(1).content("Nội dung hợp lệ").status(PostVersionStatus.PENDING).build());
        post.setLatestVersion(version);
        posts.saveAndFlush(post);
        for (Document document : new Document[] { pending, approved }) {
            links.saveAndFlush(PostVersionDocument.builder().postVersion(version).document(document)
                    .documentVersion(document.getLatestVersion())
                    .displayOrder(document == pending ? 0 : 1).build());
        }
        entityManager.flush(); entityManager.clear();
        String endpoint = "/api/v1/admin/posts/" + post.getId();
        var auth = user(moderator.getEmail()).authorities(
                new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_APPROVE"));
        String approve = "{\"action\":\"APPROVED\",\"expectedVersionId\":\"" + version.getId() + "\"}";
        mvc.perform(put(endpoint + "/review-decision").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"postVersionId\":\""
                                + version.getId() + "\",\"targetKey\":\"CONTENT\",\"decision\":\"ACCEPTED\"}"))
                .andExpect(status().isOk());
        mvc.perform(post(endpoint + "/moderate").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(approve))
                .andExpect(status().isConflict());
        mvc.perform(put(endpoint + "/review-decision").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"postVersionId\":\""
                                + version.getId() + "\",\"targetKey\":\"DOCUMENT:" + pending.getId()
                                + "\",\"documentVersionId\":\"" + pending.getLatestVersion().getId()
                                + "\",\"decision\":\"ACCEPTED\"}"))
                .andExpect(status().isOk());
        mvc.perform(post(endpoint + "/moderate").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(approve))
                .andExpect(status().isOk());
        assertThat(documents.findById(pending.getId()).orElseThrow().getStatus())
                .isEqualTo(DocumentStatus.PUBLISHED);
        assertThat(documents.findById(approved.getId()).orElseThrow().getStatus())
                .isEqualTo(DocumentStatus.PUBLISHED);
        mvc.perform(get(endpoint + "/history").with(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].action").exists());
    }

    @Test
    void rejectionOnlyRejectsInvalidAttachmentAndKeepsAcceptedAttachmentPending() throws Exception {
        User author = users.save(User.builder().email("post-reject-author@example.com").build());
        User moderator = users.save(User.builder().email("post-reject-mod@example.com").build());
        Subject subject = subjects.save(Subject.builder().code("POST102").name("Bài kiểm tra").credits(3).build());
        Document valid = createDocument(author, subject, "Tài liệu hợp lệ", false);
        Document invalid = createDocument(author, subject, "Tài liệu sai", false);
        Post post = posts.saveAndFlush(Post.builder().author(author).status(PostStatus.UNPUBLISHED)
                .visibility(PostVisibility.PUBLIC).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder().post(post)
                .versionNumber(1).content("Văn bản hợp lệ").status(PostVersionStatus.PENDING).build());
        post.setLatestVersion(version); posts.saveAndFlush(post);
        for (Document document : new Document[] {valid, invalid}) {
            links.saveAndFlush(PostVersionDocument.builder().postVersion(version).document(document)
                    .documentVersion(document.getLatestVersion())
                    .displayOrder(document == valid ? 0 : 1).build());
        }
        entityManager.flush(); entityManager.clear();
        String endpoint = "/api/v1/admin/posts/" + post.getId();
        var auth = user(moderator.getEmail()).authorities(
                new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_APPROVE"),
                new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_REJECT"));
        mvc.perform(put(endpoint + "/review-decision").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"postVersionId\":\""
                                + version.getId() + "\",\"targetKey\":\"CONTENT\",\"decision\":\"ACCEPTED\"}"))
                .andExpect(status().isOk());
        for (Document document : new Document[] {valid, invalid}) {
            mvc.perform(put(endpoint + "/review-decision").with(auth).with(csrf())
                            .contentType(MediaType.APPLICATION_JSON).content("{\"postVersionId\":\""
                                    + version.getId() + "\",\"targetKey\":\"DOCUMENT:" + document.getId()
                                    + "\",\"documentVersionId\":\"" + document.getLatestVersion().getId()
                                    + "\",\"decision\":\"ACCEPTED\"}"))
                    .andExpect(status().isOk());
        }
        mvc.perform(put(endpoint + "/review-decision").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"postVersionId\":\""
                                + version.getId() + "\",\"targetKey\":\"DOCUMENT:" + invalid.getId()
                                + "\",\"documentVersionId\":\"" + invalid.getLatestVersion().getId()
                                + "\",\"decision\":\"REJECTED\",\"reason\":\"Trùng nội dung\"}"))
                .andExpect(status().isOk());
        mvc.perform(post(endpoint + "/moderate").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"REJECTED\",\"expectedVersionId\":\""
                                + version.getId() + "\"}"))
                .andExpect(status().isOk());
        assertThat(documents.findById(valid.getId()).orElseThrow().getLatestVersion().getStatus())
                .isEqualTo(DocumentVersionStatus.PENDING);
        assertThat(documents.findById(invalid.getId()).orElseThrow().getLatestVersion().getStatus())
                .isEqualTo(DocumentVersionStatus.REJECTED);
        assertThat(posts.findById(post.getId()).orElseThrow().getLatestVersion().getRejectionReason())
                .contains("Tài liệu sai", "Trùng nội dung");
    }

    @Test
    void changedPostVersionInvalidatesSavedReviewDecision() throws Exception {
        User author = users.save(User.builder().email("post-stale-author@example.com").build());
        User moderator = users.save(User.builder().email("post-stale-mod@example.com").build());
        Post post = posts.saveAndFlush(Post.builder().author(author).status(PostStatus.UNPUBLISHED)
                .visibility(PostVisibility.PUBLIC).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder().post(post).versionNumber(1)
                .content("Nội dung cũ").status(PostVersionStatus.PENDING).build());
        post.setLatestVersion(version); posts.saveAndFlush(post);
        entityManager.flush(); entityManager.clear();
        var auth = user(moderator.getEmail()).authorities(
                new org.springframework.security.core.authority.SimpleGrantedAuthority("POST_APPROVE"));
        String endpoint = "/api/v1/admin/posts/" + post.getId();
        mvc.perform(put(endpoint + "/review-decision").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"postVersionId\":\""
                                + version.getId() + "\",\"targetKey\":\"CONTENT\",\"decision\":\"ACCEPTED\"}"))
                .andExpect(status().isOk());
        PostVersion edited = versions.findById(version.getId()).orElseThrow();
        edited.setContent("Nội dung đã thay đổi");
        versions.saveAndFlush(edited);
        entityManager.clear();
        mvc.perform(post(endpoint + "/moderate").with(auth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"APPROVED\",\"expectedVersionId\":\""
                                + version.getId() + "\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void authorCanDeleteOwnPostAndDeletedPostIsHiddenAndProtected() throws Exception {
        User author = users.save(User.builder().email("post-delete-author@example.com").build());
        User other = users.save(User.builder().email("post-delete-other@example.com").build());
        Post post = posts.saveAndFlush(Post.builder().author(author)
                .status(PostStatus.PUBLISHED).visibility(PostVisibility.PUBLIC).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder()
                .post(post).versionNumber(1).content("Bài viết sẽ xóa").status(PostVersionStatus.APPROVED).build());
        post.setLatestVersion(version);
        post.setPublishedVersion(version);
        posts.saveAndFlush(post);
        entityManager.flush(); entityManager.clear();

        String mineEndpoint = "/api/v1/posts/mine/" + post.getId();

        mvc.perform(delete(mineEndpoint).with(user(other.getEmail())).with(csrf()))
                .andExpect(status().isNotFound());

        mvc.perform(delete(mineEndpoint).with(user(author.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Đã xóa bài viết."));

        mvc.perform(get(mineEndpoint).with(user(author.getEmail())))
                .andExpect(status().isNotFound());
        mvc.perform(put(mineEndpoint).with(user(author.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Sửa sau khi xóa\",\"visibility\":\"PUBLIC\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(post(mineEndpoint + "/submit-review").with(user(author.getEmail())).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(delete(mineEndpoint).with(user(author.getEmail())).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/posts/mine").with(user(author.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(0));
        mvc.perform(get("/api/v1/posts/feed"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(0));
        assertThat(posts.findById(post.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.DELETED);
    }

    @Test
    void commentModeratorCanDeleteOtherUsersCommentAndCreateRequiresPostCreateWhenExplicitAuthoritiesSet() throws Exception {
        User author = users.save(User.builder().email("post-cmod-author@example.com").build());
        User commenter = users.save(User.builder().email("post-cmod-commenter@example.com").build());
        User moderator = users.save(User.builder().email("post-cmod-mod@example.com").build());
        Post post = posts.saveAndFlush(Post.builder().author(author)
                .status(PostStatus.PUBLISHED).visibility(PostVisibility.PUBLIC).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder()
                .post(post).versionNumber(1).content("Bài có bình luận vi phạm").status(PostVersionStatus.APPROVED).build());
        post.setLatestVersion(version);
        post.setPublishedVersion(version);
        posts.saveAndFlush(post);

        mvc.perform(post("/api/v1/posts").with(user(author.getEmail())
                        .authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("DOCUMENT_VIEW")))
                        .with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Không đủ quyền\",\"visibility\":\"PUBLIC\"}"))
                .andExpect(status().isForbidden());

        String createCommentRes = mvc.perform(post("/api/v1/posts/" + post.getId() + "/comments")
                        .with(user(commenter.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Bình luận spam\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String commentId = com.jayway.jsonpath.JsonPath.read(createCommentRes, "$.result.id");

        mvc.perform(delete("/api/v1/posts/" + post.getId() + "/comments/" + commentId)
                        .with(user(moderator.getEmail())
                                .authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("COMMENT_MODERATE")))
                        .with(csrf()))
                .andExpect(status().isOk());
    }

    private Document createDocument(User author, Subject subject, String title, boolean alreadyApproved) {
        Document document = documents.saveAndFlush(Document.builder().uploader(author)
                .status(alreadyApproved ? DocumentStatus.PUBLISHED : DocumentStatus.UNPUBLISHED).build());
        DocumentVersion version = documentVersions.saveAndFlush(DocumentVersion.builder().document(document)
                .versionNumber(1).title(title).subject(subject).documentType(DocumentType.OTHER)
                .fileUrl("documents/" + title + ".pdf").fileName(title + ".pdf").fileSize(100L)
                .fileType(FileType.PDF).scanStatus(ScanStatus.CLEAN)
                .status(alreadyApproved ? DocumentVersionStatus.APPROVED : DocumentVersionStatus.PENDING).build());
        document.setLatestVersion(version);
        if (alreadyApproved) document.setPublishedVersion(version);
        return documents.saveAndFlush(document);
    }

    private void createPost(User author, PostVisibility visibility, PostVersionStatus versionStatus) {
        Post post = posts.saveAndFlush(Post.builder().author(author)
                .status(PostStatus.PUBLISHED).visibility(visibility).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder()
                .post(post).versionNumber(1).content("Bài đã duyệt").status(versionStatus).build());
        post.setLatestVersion(version);
        post.setPublishedVersion(version);
        posts.saveAndFlush(post);
    }
}
