package org.example.edushare.feature.report;

import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import org.example.edushare.config.AcademicDataInitializer;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.academic.repository.SubjectRepository;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentComment;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentType;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.entity.Semester;
import org.example.edushare.feature.document.repository.DocumentCommentRepository;
import org.example.edushare.feature.document.repository.DocumentModerationRepository;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostModerationRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.report.entity.ContentReport;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.repository.ContentReportRepository;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:content-reports;MODE=MySQL;DB_CLOSE_DELAY=-1")
@Transactional
class ReportControllerIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private SubjectRepository subjects;
    @Autowired private DocumentRepository documents;
    @Autowired private DocumentVersionRepository documentVersions;
    @Autowired private DocumentCommentRepository comments;
    @Autowired private DocumentModerationRepository documentModerations;
    @Autowired private PostRepository posts;
    @Autowired private PostVersionRepository postVersions;
    @Autowired private PostModerationRepository postModerations;
    @Autowired private ContentReportRepository reports;
    @Autowired private EntityManager entityManager;

    @MockitoBean private R2StorageService storage;
    @MockitoBean private AcademicDataInitializer academicInitializer;

    private MockMvc mvc;
    private User owner;
    private User reporter1;
    private User reporter2;
    private User moderator;
    private Subject subject;
    private Document publishedDoc;
    private Post publishedPost;
    private DocumentComment visibleComment;
    private DocumentComment replyComment;

    @BeforeEach
    void setUp() {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
        owner = createUser("owner@example.com", "Chủ sở hữu");
        reporter1 = createUser("reporter1@example.com", "Sinh viên A");
        reporter2 = createUser("reporter2@example.com", "Sinh viên B");
        moderator = createUser("mod@example.com", "Kiểm duyệt viên");
        subject = subjects.save(Subject.builder().code("INT1301").name("Cấu trúc dữ liệu").credits(3).build());

        publishedDoc = createDocument(owner, DocumentStatus.PUBLISHED, "Đề thi CTDL 2025", "documents/ctdl.pdf");
        publishedPost = createPost(owner, PostStatus.PUBLISHED, PostVisibility.PUBLIC, "Chia sẻ bài giảng CTDL");
        visibleComment = comments.saveAndFlush(new DocumentComment(publishedDoc, owner, "Bình luận gốc vi phạm", null));
        replyComment = comments.saveAndFlush(new DocumentComment(publishedDoc, owner, "Trả lời vi phạm", visibleComment));
        entityManager.flush();
        entityManager.clear();
    }

    @Test
    void usersCanReportDocumentPostAndCommentWithValidationAndViewerFlags() throws Exception {
        // 1. Report DOCUMENT
        String docPayload = """
                {"targetType":"DOCUMENT","targetId":"%s","reason":"INCORRECT_INFORMATION","description":"Đáp án câu 3 bị sai."}
                """.formatted(publishedDoc.getId());
        mvc.perform(post("/api/v1/reports")
                        .with(user(reporter1.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(docPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.targetType").value("DOCUMENT"))
                .andExpect(jsonPath("$.result.status").value("PENDING"));

        // Viewer flag reflects reported=true and isOwner=false
        mvc.perform(get("/api/v1/library/me/documents/" + publishedDoc.getId())
                        .with(user(reporter1.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.reported").value(true))
                .andExpect(jsonPath("$.result.isOwner").value(false));

        // Duplicate open report blocked (409)
        mvc.perform(post("/api/v1/reports")
                        .with(user(reporter1.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(docPayload))
                .andExpect(status().isConflict());

        // Self-report blocked (403)
        mvc.perform(post("/api/v1/reports")
                        .with(user(owner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(docPayload))
                .andExpect(status().isForbidden());

        // OTHER without description blocked (400)
        String otherPayload = """
                {"targetType":"POST","targetId":"%s","reason":"OTHER","description":"   "}
                """.formatted(publishedPost.getId());
        mvc.perform(post("/api/v1/reports")
                        .with(user(reporter1.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(otherPayload))
                .andExpect(status().isBadRequest());

        // Report POST and COMMENT
        String postPayload = """
                {"targetType":"POST","targetId":"%s","reason":"SPAM_OR_DUPLICATE"}
                """.formatted(publishedPost.getId());
        mvc.perform(post("/api/v1/reports")
                        .with(user(reporter1.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(postPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.targetType").value("POST"));

        String commentPayload = """
                {"targetType":"COMMENT","targetId":"%s","reason":"INAPPROPRIATE_CONTENT","description":"Ngôn từ công kích."}
                """.formatted(visibleComment.getId());
        mvc.perform(post("/api/v1/reports")
                        .with(user(reporter1.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(commentPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.targetType").value("COMMENT"));

        // Comment listing shows reported=true for reporter1
        mvc.perform(get("/api/v1/library/me/documents/" + publishedDoc.getId() + "/comments")
                        .with(user(reporter1.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].reported").value(true))
                .andExpect(jsonPath("$.result.items[0].isOwner").value(false));

        // Unpublished document cannot be reported (404)
        Document unpublished = createDocument(owner, DocumentStatus.UNPUBLISHED, "Tài liệu chưa duyệt", "documents/u.pdf");
        String unpublishedPayload = """
                {"targetType":"DOCUMENT","targetId":"%s","reason":"INCORRECT_INFORMATION"}
                """.formatted(unpublished.getId());
        mvc.perform(post("/api/v1/reports")
                        .with(user(reporter1.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(unpublishedPayload))
                .andExpect(status().isNotFound());
    }

    @Test
    void restoresHiddenDocumentOnlyWithVisibilityPermission() throws Exception {
        String endpoint = "/api/v1/admin/documents/" + publishedDoc.getId() + "/moderate";
        mvc.perform(post(endpoint).with(user(moderator.getEmail())
                        .authorities(new SimpleGrantedAuthority("DOCUMENT_HIDE"))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"HIDDEN\",\"reason\":\"Cần xác minh\"}"))
                .andExpect(status().isOk());
        assertThat(documents.findById(publishedDoc.getId()).orElseThrow().getStatus())
                .isEqualTo(DocumentStatus.HIDDEN);

        mvc.perform(post(endpoint).with(user(moderator.getEmail())
                        .authorities(new SimpleGrantedAuthority("DOCUMENT_APPROVE"))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"RESTORED\",\"reason\":\"Đã xác minh\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post(endpoint).with(user(moderator.getEmail())
                        .authorities(new SimpleGrantedAuthority("DOCUMENT_HIDE"))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"RESTORED\",\"reason\":\"Đã xác minh\"}"))
                .andExpect(status().isOk());
        assertThat(documents.findById(publishedDoc.getId()).orElseThrow().getStatus())
                .isEqualTo(DocumentStatus.PUBLISHED);
        mvc.perform(get("/api/v1/admin/documents/" + publishedDoc.getId() + "/history")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("DOCUMENT_HIDE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].action").value("RESTORED"));
    }

    @Test
    void enforcesReportAdminPermissionsAndReviewWorkflow() throws Exception {
        String reportId = createViaApi(reporter1, "DOCUMENT", publishedDoc.getId(), "COPYRIGHT_INFRINGEMENT", "Vi phạm bản quyền");

        // Regular user denied
        mvc.perform(get("/api/v1/admin/reports").with(user(reporter1.getEmail())))
                .andExpect(status().isForbidden());

        // REPORT_VIEW can list, view detail, preview, but cannot startReview or resolve
        when(storage.getObjectBytes("documents/ctdl.pdf"))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), "%PDF-1.4\n".getBytes(StandardCharsets.UTF_8)));

        mvc.perform(get("/api/v1/admin/reports")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(1));

        mvc.perform(get("/api/v1/admin/reports/documents/" + publishedDoc.getId())
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].id").value(reportId));
        mvc.perform(get("/api/v1/admin/reports/documents/" + publishedDoc.getId() + "/count")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value(1));
        mvc.perform(get("/api/v1/admin/reports/documents/" + publishedDoc.getId())
                        .with(user(reporter1.getEmail())))
                .andExpect(status().isForbidden());

        mvc.perform(get("/api/v1/admin/documents/" + publishedDoc.getId() + "/versions")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("DOCUMENT_APPROVE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].status").value("APPROVED"));
        mvc.perform(get("/api/v1/admin/documents/" + publishedDoc.getId() + "/history")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("DOCUMENT_APPROVE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result[0].action").exists());
        mvc.perform(get("/api/v1/admin/documents")
                        .param("status", "PUBLISHED").param("versionStatus", "APPROVED")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("DOCUMENT_APPROVE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(1));

        mvc.perform(get("/api/v1/admin/reports/" + reportId + "/preview")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW"))))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/admin/reports/" + reportId + "/review")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW")))
                        .with(csrf()))
                .andExpect(status().isForbidden());

        // REPORT_REVIEW can startReview, cannot resolve
        mvc.perform(post("/api/v1/admin/reports/" + reportId + "/review")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_REVIEW")))
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("IN_REVIEW"));

        mvc.perform(post("/api/v1/admin/reports/" + reportId + "/resolve")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_REVIEW")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"DISMISS\",\"resolutionNote\":\"Không vi phạm\"}"))
                .andExpect(status().isForbidden());

        // REPORT_RESOLVE can dismiss
        mvc.perform(post("/api/v1/admin/reports/" + reportId + "/resolve")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_RESOLVE")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"DISMISS\",\"resolutionNote\":\"Đã kiểm tra, tài liệu hợp lệ.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("DISMISSED"))
                .andExpect(jsonPath("$.result.resolutionAction").value("DISMISS"));

        // Document remains published
        assertThat(documents.findById(publishedDoc.getId()).orElseThrow().getStatus())
                .isEqualTo(DocumentStatus.PUBLISHED);

        // Already processed report cannot be resolved again
        mvc.perform(post("/api/v1/admin/reports/" + reportId + "/resolve")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"HIDE_TARGET\",\"resolutionNote\":\"Thử lại\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void hideTargetHidesDocumentPostAndCommentAndClosesRelatedOpenReports() throws Exception {
        String docReport1 = createViaApi(reporter1, "DOCUMENT", publishedDoc.getId(), "INCORRECT_INFORMATION", "Sai kiến thức");
        String docReport2 = createViaApi(reporter2, "DOCUMENT", publishedDoc.getId(), "WRONG_CATEGORY", "Sai môn");
        String postReport = createViaApi(reporter1, "POST", publishedPost.getId(), "SPAM_OR_DUPLICATE", "Spam");
        String replyReport = createViaApi(reporter1, "COMMENT", replyComment.getId(), "INAPPROPRIATE_CONTENT", "Xúc phạm");

        // Resolve docReport1 with HIDE_TARGET -> hides document, creates DocumentModeration, auto-closes docReport2
        mvc.perform(post("/api/v1/admin/reports/" + docReport1 + "/resolve")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"HIDE_TARGET\",\"resolutionNote\":\"Xác nhận tài liệu sai nội dung.\",\"closeOtherOpenReports\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("RESOLVED"))
                .andExpect(jsonPath("$.result.resolutionAction").value("HIDE_TARGET"));

        entityManager.flush();
        entityManager.clear();

        assertThat(documents.findById(publishedDoc.getId()).orElseThrow().getStatus())
                .isEqualTo(DocumentStatus.HIDDEN);
        assertThat(documentModerations.findAllByDocumentIdOrderByCreatedAtDesc(publishedDoc.getId())).hasSize(1);
        ContentReport closedSecond = reports.findById(docReport2).orElseThrow();
        assertThat(closedSecond.getStatus()).isEqualTo(ReportStatus.RESOLVED);
        assertThat(closedSecond.getReviewedBy().getEmail()).isEqualTo(moderator.getEmail());

        // Document no longer exposed on public detail
        mvc.perform(get("/api/v1/library/documents/" + publishedDoc.getId()))
                .andExpect(status().isNotFound());

        // Resolve postReport with HIDE_TARGET -> hides post, creates PostModeration, removes from public feed
        mvc.perform(post("/api/v1/admin/reports/" + postReport + "/resolve")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"HIDE_TARGET\",\"resolutionNote\":\"Bài viết spam\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("RESOLVED"));

        entityManager.flush();
        entityManager.clear();
        assertThat(posts.findById(publishedPost.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.HIDDEN);
        assertThat(postModerations.findAllByPostIdOrderByCreatedAtDesc(publishedPost.getId())).hasSize(1);
        mvc.perform(get("/api/v1/posts/feed"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(0));

        // Resolve replyReport with HIDE_TARGET -> hides comment & excludes from comment list and replyCount
        Document anotherPublishedDoc = createDocument(owner, DocumentStatus.PUBLISHED, "Tài liệu khác", "documents/other.pdf");
        DocumentComment parent = comments.saveAndFlush(new DocumentComment(anotherPublishedDoc, owner, "Bình luận cha", null));
        DocumentComment child = comments.saveAndFlush(new DocumentComment(anotherPublishedDoc, owner, "Bình luận con xấu", parent));
        entityManager.flush();
        entityManager.clear();
        String childReport = createViaApi(reporter1, "COMMENT", child.getId(), "INAPPROPRIATE_CONTENT", "Xấu");

        mvc.perform(post("/api/v1/admin/reports/" + childReport + "/resolve")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"HIDE_TARGET\",\"resolutionNote\":\"Ẩn bình luận vi phạm\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.comment.hidden").value(true));

        entityManager.flush();
        entityManager.clear();

        assertThat(comments.findById(child.getId()).orElseThrow().isHidden()).isTrue();
        mvc.perform(get("/api/v1/library/documents/" + anotherPublishedDoc.getId() + "/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].replyCount").value(0));
        mvc.perform(get("/api/v1/library/documents/" + anotherPublishedDoc.getId() + "/comments")
                        .param("parentId", parent.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.total").value(0));

        // Cross-target restore bypass check: QUIZ_HIDE must NOT restore a hidden DOCUMENT, DOCUMENT_HIDE can
        mvc.perform(post("/api/v1/admin/reports/" + docReport1 + "/restore-target")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("QUIZ_HIDE")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Thử khôi phục trái quyền\"}"))
                .andExpect(status().isForbidden());

        mvc.perform(post("/api/v1/admin/reports/" + docReport1 + "/restore-target")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("DOCUMENT_HIDE")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Đã xác minh lại tài liệu hợp lệ\"}"))
                .andExpect(status().isOk());

        assertThat(documents.findById(publishedDoc.getId()).orElseThrow().getStatus())
                .isEqualTo(DocumentStatus.PUBLISHED);
    }

    private String createViaApi(User actor, String targetType, String targetId, String reason, String description)
            throws Exception {
        String body = """
                {"targetType":"%s","targetId":"%s","reason":"%s","description":"%s"}
                """.formatted(targetType, targetId, reason, description);
        MvcResult result = mvc.perform(post("/api/v1/reports")
                        .with(user(actor.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andReturn();
        return JsonPath.read(result.getResponse().getContentAsString(), "$.result.id");
    }

    private User createUser(String email, String fullName) {
        User user = User.builder().email(email).build();
        user.setProfile(Profile.builder().user(user).fullName(fullName).build());
        return users.saveAndFlush(user);
    }

    private Document createDocument(User uploader, DocumentStatus status, String title, String fileUrl) {
        Document document = documents.saveAndFlush(Document.builder()
                .uploader(uploader)
                .status(status)
                .build());
        DocumentVersion version = documentVersions.saveAndFlush(DocumentVersion.builder()
                .document(document)
                .versionNumber(1)
                .title(title)
                .description("Mô tả " + title)
                .subject(subject)
                .semester(Semester.FIRST)
                .academicYear("2025-2026")
                .documentType(DocumentType.EXAM)
                .fileUrl(fileUrl)
                .fileName("file.pdf")
                .fileSize(1024L)
                .fileType(FileType.PDF)
                .status(status == DocumentStatus.PUBLISHED
                        ? DocumentVersionStatus.APPROVED
                        : DocumentVersionStatus.PENDING)
                .scanStatus(ScanStatus.CLEAN)
                .previewStatus(PreviewStatus.NOT_REQUIRED)
                .build());
        document.setLatestVersion(version);
        if (status == DocumentStatus.PUBLISHED) {
            document.setPublishedVersion(version);
        }
        return documents.saveAndFlush(document);
    }

    private Post createPost(User author, PostStatus status, PostVisibility visibility, String content) {
        Post post = posts.saveAndFlush(Post.builder()
                .author(author)
                .status(status)
                .visibility(visibility)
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
