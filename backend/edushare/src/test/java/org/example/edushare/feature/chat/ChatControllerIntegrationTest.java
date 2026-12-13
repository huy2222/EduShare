package org.example.edushare.feature.chat;

import com.jayway.jsonpath.JsonPath;
import jakarta.persistence.EntityManager;
import org.example.edushare.config.AcademicDataInitializer;
import org.example.edushare.feature.academic.entity.Faculty;
import org.example.edushare.feature.academic.entity.Major;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.academic.repository.FacultyRepository;
import org.example.edushare.feature.academic.repository.MajorRepository;
import org.example.edushare.feature.academic.repository.SubjectRepository;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentType;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.entity.Semester;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizDifficulty;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.example.edushare.feature.quiz.repository.QuizRepository;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:chat-tests;MODE=MySQL;DB_CLOSE_DELAY=-1")
@Transactional
class ChatControllerIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private FacultyRepository faculties;
    @Autowired private MajorRepository majors;
    @Autowired private SubjectRepository subjects;
    @Autowired private DocumentRepository documents;
    @Autowired private DocumentVersionRepository documentVersions;
    @Autowired private QuizRepository quizzes;
    @Autowired private EntityManager entityManager;

    @MockitoBean private R2StorageService storage;
    @MockitoBean private AcademicDataInitializer academicInitializer;

    private MockMvc mvc;
    private Major se;
    private Subject javaSubject;
    private User alice;
    private User bob;
    private User carol;
    private Document publishedDoc;
    private Quiz publishedQuiz;
    private byte[] validPngBytes;

    @BeforeEach
    void setUp() throws Exception {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();

        Faculty fit = faculties.saveAndFlush(Faculty.builder().code("FIT_CHAT").name("Công nghệ thông tin").build());
        se = majors.saveAndFlush(Major.builder().code("SE_CHAT").name("Kỹ thuật phần mềm").faculty(fit).build());
        javaSubject = subjects.saveAndFlush(Subject.builder()
                .code("IT101C")
                .name("Lập trình Java")
                .credits(3)
                .faculty(fit)
                .active(true)
                .build());

        alice = createUser("alice.chat@hcmute.edu.vn", "Nguyễn Minh Thiện", MessagePermission.EVERYONE);
        bob = createUser("bob.chat@hcmute.edu.vn", "Trần Quốc Bảo", MessagePermission.EVERYONE);
        carol = createUser("carol.chat@hcmute.edu.vn", "Lê Thảo Vy", MessagePermission.EVERYONE);

        publishedDoc = documents.saveAndFlush(Document.builder()
                .uploader(alice)
                .status(DocumentStatus.PUBLISHED)
                .build());
        DocumentVersion ver = documentVersions.saveAndFlush(DocumentVersion.builder()
                .document(publishedDoc)
                .versionNumber(1)
                .title("Đề cương Java OOP")
                .subject(javaSubject)
                .semester(Semester.FIRST)
                .academicYear("2025-2026")
                .documentType(DocumentType.LECTURE_NOTE)
                .fileUrl("documents/java-oop.pdf")
                .fileName("java-oop.pdf")
                .fileType(FileType.PDF)
                .fileSize(2048L)
                .scanStatus(ScanStatus.CLEAN)
                .previewStatus(PreviewStatus.NOT_REQUIRED)
                .status(DocumentVersionStatus.APPROVED)
                .reviewedBy(alice)
                .reviewedAt(LocalDateTime.now())
                .build());
        publishedDoc.setLatestVersion(ver);
        publishedDoc.setPublishedVersion(ver);
        documents.saveAndFlush(publishedDoc);

        publishedQuiz = quizzes.saveAndFlush(Quiz.builder()
                .creator(alice)
                .subject(javaSubject)
                .title("Ôn tập Java chương 1")
                .difficulty(QuizDifficulty.BASIC)
                .visibility(QuizVisibility.PUBLIC)
                .status(QuizStatus.PUBLISHED)
                .questionCount(5)
                .publishedAt(LocalDateTime.now())
                .build());

        BufferedImage img = new BufferedImage(4, 4, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        validPngBytes = baos.toByteArray();

        when(storage.uploadChatImage(any())).thenReturn("chat-images/sample-chat.png");
        when(storage.getChatImageBytes("chat-images/sample-chat.png"))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), validPngBytes));

        entityManager.flush();
    }

    @Test
    void unauthenticatedAndSelfConversationAreRejected() throws Exception {
        mvc.perform(get("/api/v1/messages/summary"))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/v1/messages/conversations")
                        .with(user(alice.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetUserId\":\"" + alice.getId() + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(1090));
    }

    @Test
    void strangerMessageRequestWorkflowAndAcceptAndRead() throws Exception {
        // Alice (stranger, Bob allows EVERYONE) opens conversation -> Bob gets PENDING request
        MvcResult openRes = mvc.perform(post("/api/v1/messages/conversations")
                        .with(user(alice.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetUserId\":\"" + bob.getId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.requestStatus").value("ACCEPTED"))
                .andExpect(jsonPath("$.result.peerRequestStatus").value("PENDING"))
                .andReturn();

        String convId = JsonPath.read(openRes.getResponse().getContentAsString(), "$.result.id");

        // Alice sends greeting
        mvc.perform(post("/api/v1/messages/conversations/" + convId + "/messages")
                        .with(user(alice.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Chào Bảo, cho mình hỏi bài Java nha\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.messageType").value("TEXT"))
                .andExpect(jsonPath("$.result.content").value("Chào Bảo, cho mình hỏi bài Java nha"));

        // Bob sees pending request count = 1, appears in requests box, not inbox
        mvc.perform(get("/api/v1/messages/summary").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.unreadInboxCount").value(0))
                .andExpect(jsonPath("$.result.pendingRequestCount").value(1));

        mvc.perform(get("/api/v1/messages/conversations?box=inbox").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(0));

        mvc.perform(get("/api/v1/messages/conversations?box=requests").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(1))
                .andExpect(jsonPath("$.result.items[0].requestStatus").value("PENDING"));

        // Bob cannot reply until accepting (409 CHAT_REQUEST_PENDING = 1099)
        mvc.perform(post("/api/v1/messages/conversations/" + convId + "/messages")
                        .with(user(bob.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Trả lời trước khi chấp nhận\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(1099));

        // Bob accepts -> moves to inbox and clears pending badge
        mvc.perform(post("/api/v1/messages/conversations/" + convId + "/accept")
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.requestStatus").value("ACCEPTED"));

        mvc.perform(get("/api/v1/messages/conversations?box=inbox").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(1));

        // Bob marks read & replies
        mvc.perform(put("/api/v1/messages/conversations/" + convId + "/read")
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/messages/conversations/" + convId + "/messages")
                        .with(user(bob.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Ok Thiện ơi, hỏi đi\"}"))
                .andExpect(status().isOk());

        // Summary for Bob has 0 unread & 0 pending
        mvc.perform(get("/api/v1/messages/summary").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.unreadInboxCount").value(0))
                .andExpect(jsonPath("$.result.pendingRequestCount").value(0));
    }

    @Test
    void respectsFriendsOnlyPrivacyAndTwoWayBlock() throws Exception {
        bob.getProfile().setMessagePermission(MessagePermission.FRIENDS_ONLY);
        users.saveAndFlush(bob);

        // Stranger Carol is blocked by FRIENDS_ONLY privacy (403, code 1091)
        mvc.perform(post("/api/v1/messages/conversations")
                        .with(user(carol.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetUserId\":\"" + bob.getId() + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(1091));

        // Carol and Bob become friends
        mvc.perform(post("/api/v1/friends/requests/" + bob.getId())
                        .with(user(carol.getEmail())).with(csrf()))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/friends/requests/" + carol.getId() + "/accept")
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        // Now friend Carol can open conversation directly as ACCEPTED on both sides
        MvcResult openRes = mvc.perform(post("/api/v1/messages/conversations")
                        .with(user(carol.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetUserId\":\"" + bob.getId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.requestStatus").value("ACCEPTED"))
                .andExpect(jsonPath("$.result.peerRequestStatus").value("ACCEPTED"))
                .andReturn();
        String convId = JsonPath.read(openRes.getResponse().getContentAsString(), "$.result.id");

        // Bob blocks Carol -> sending is forbidden with USER_BLOCKED (403, code 1086)
        mvc.perform(post("/api/v1/friends/block/" + carol.getId())
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/messages/conversations/" + convId + "/messages")
                        .with(user(carol.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Sau khi bị chặn\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(1086));
    }

    @Test
    void imageUploadParticipantAttachmentAccessDocumentQuizShareAndRecallDelete() throws Exception {
        // Alice opens chat with friend Bob
        mvc.perform(post("/api/v1/friends/requests/" + bob.getId())
                        .with(user(alice.getEmail())).with(csrf()))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/friends/requests/" + alice.getId() + "/accept")
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        MvcResult openRes = mvc.perform(post("/api/v1/messages/conversations")
                        .with(user(alice.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetUserId\":\"" + bob.getId() + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String convId = JsonPath.read(openRes.getResponse().getContentAsString(), "$.result.id");

        // 1. Send image uploaded to R2
        MockMultipartFile imageFile = new MockMultipartFile("file", "diagram.png", "image/png", validPngBytes);
        MvcResult imgRes = mvc.perform(multipart("/api/v1/messages/conversations/" + convId + "/images")
                        .file(imageFile)
                        .param("caption", "Sơ đồ lớp")
                        .with(user(alice.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.messageType").value("IMAGE"))
                .andExpect(jsonPath("$.result.content").value("Sơ đồ lớp"))
                .andReturn();
        String imgMsgId = JsonPath.read(imgRes.getResponse().getContentAsString(), "$.result.id");
        String attachmentUrl = JsonPath.read(imgRes.getResponse().getContentAsString(), "$.result.attachmentUrl");

        // Participant Bob can fetch attachment; outsider Carol gets 404
        mvc.perform(get(attachmentUrl).with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(content().bytes(validPngBytes));

        mvc.perform(get(attachmentUrl).with(user(carol.getEmail())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value(1092));

        // 2. Explicit shared document
        MvcResult docRes = mvc.perform(post("/api/v1/messages/conversations/" + convId + "/messages")
                        .with(user(alice.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Xem tài liệu này\",\"sharedDocumentId\":\"" + publishedDoc.getId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.messageType").value("DOCUMENT_SHARE"))
                .andExpect(jsonPath("$.result.sharedDocument.id").value(publishedDoc.getId()))
                .andExpect(jsonPath("$.result.sharedDocument.title").value("Đề cương Java OOP"))
                .andExpect(jsonPath("$.result.sharedDocument.available").value(true))
                .andReturn();
        String docMsgId = JsonPath.read(docRes.getResponse().getContentAsString(), "$.result.id");

        // 3. Auto-detected Quiz link inside text
        MvcResult quizRes = mvc.perform(post("/api/v1/messages/conversations/" + convId + "/messages")
                        .with(user(alice.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"Làm thử quiz https://edushare.hcmute.edu.vn/quizzes/" + publishedQuiz.getId() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.messageType").value("QUIZ_SHARE"))
                .andExpect(jsonPath("$.result.sharedQuiz.id").value(publishedQuiz.getId()))
                .andExpect(jsonPath("$.result.sharedQuiz.title").value("Ôn tập Java chương 1"))
                .andExpect(jsonPath("$.result.sharedQuiz.available").value(true))
                .andReturn();
        String quizMsgId = JsonPath.read(quizRes.getResponse().getContentAsString(), "$.result.id");

        // 4. Recall image message for EVERYONE deletes R2 object & clears content
        mvc.perform(delete("/api/v1/messages/" + imgMsgId)
                        .with(user(alice.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.recalled").value(true))
                .andExpect(jsonPath("$.result.attachmentUrl").doesNotExist());
        verify(storage).delete("chat-images/sample-chat.png");

        // 4b. Peer Bob cannot recall Alice's message for EVERYONE (403, code 1094)
        mvc.perform(delete("/api/v1/messages/" + quizMsgId + "?scope=EVERYONE")
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(1094));

        // 4c. Peer Bob CAN remove Alice's quiz message for SELF -> hidden for Bob + preview reverts, visible for Alice
        mvc.perform(delete("/api/v1/messages/" + quizMsgId + "?scope=SELF")
                        .with(user(bob.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/messages/conversations/" + convId + "/messages").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(2));

        mvc.perform(get("/api/v1/messages/conversations?box=inbox").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].lastMessagePreview").value("Xem tài liệu này"));

        mvc.perform(get("/api/v1/messages/conversations/" + convId + "/messages").with(user(alice.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(3));

        // 4d. Alice removes her own document message for SELF -> hidden for Alice, still visible to Bob
        mvc.perform(delete("/api/v1/messages/" + docMsgId + "?scope=SELF")
                        .with(user(alice.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/messages/conversations/" + convId + "/messages").with(user(alice.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(2));

        mvc.perform(get("/api/v1/messages/conversations/" + convId + "/messages").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(2));

        // 5. Alice deletes conversation for herself -> hidden for Alice, still visible to Bob
        mvc.perform(delete("/api/v1/messages/conversations/" + convId)
                        .with(user(alice.getEmail())).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/messages/conversations?box=inbox").with(user(alice.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(0));

        mvc.perform(get("/api/v1/messages/conversations?box=inbox").with(user(bob.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items.length()").value(1));
    }

    private User createUser(String email, String fullName, MessagePermission permission) {
        User u = User.builder()
                .email(email)
                .status(UserStatus.ACTIVE)
                .createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now())
                .build();
        u.attachProfile(Profile.builder()
                .fullName(fullName)
                .cohort("K22")
                .major(se)
                .messagePermission(permission)
                .build());
        return users.saveAndFlush(u);
    }
}
