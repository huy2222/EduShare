package org.example.edushare.feature.quiz;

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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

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

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:quiz-tests;MODE=MySQL;DB_CLOSE_DELAY=-1")
@Transactional
class QuizControllerIntegrationTest {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository users;
    @Autowired private FacultyRepository faculties;
    @Autowired private MajorRepository majors;
    @Autowired private SubjectRepository subjects;
    @Autowired private DocumentRepository documents;
    @Autowired private DocumentVersionRepository documentVersions;
    @Autowired private EntityManager entityManager;

    @MockitoBean private R2StorageService storage;
    @MockitoBean private AcademicDataInitializer academicInitializer;

    private MockMvc mvc;
    private User creator;
    private User learner;
    private Subject javaSubject;
    private Subject dbSubject;
    private Document publishedDoc;
    private byte[] validPngBytes;

    @BeforeEach
    void setUp() throws Exception {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
        creator = saveUser("creator@student.hcmute.edu.vn", "Nguyễn Văn Tạo");
        learner = saveUser("learner@student.hcmute.edu.vn", "Trần Thị Học");

        Faculty faculty = faculties.save(Faculty.builder().code("FIT").name("Công nghệ thông tin").build());
        javaSubject = subjects.save(Subject.builder()
                .code("IT101")
                .name("Lập trình Java")
                .credits(3)
                .faculty(faculty)
                .active(true)
                .build());
        dbSubject = subjects.save(Subject.builder()
                .code("IT202")
                .name("Cơ sở dữ liệu")
                .credits(3)
                .faculty(faculty)
                .active(true)
                .build());
        majors.save(Major.builder()
                .code("SE")
                .name("Kỹ thuật phần mềm")
                .faculty(faculty)
                .subjects(Set.of(javaSubject, dbSubject))
                .build());

        publishedDoc = documents.saveAndFlush(Document.builder()
                .uploader(creator)
                .status(DocumentStatus.PUBLISHED)
                .build());
        DocumentVersion ver = documentVersions.saveAndFlush(DocumentVersion.builder()
                .document(publishedDoc)
                .versionNumber(1)
                .title("Slide OOP Java")
                .subject(javaSubject)
                .semester(Semester.FIRST)
                .academicYear("2025-2026")
                .documentType(DocumentType.LECTURE_NOTE)
                .fileUrl("documents/java-slide.pdf")
                .fileName("java-slide.pdf")
                .fileType(FileType.PDF)
                .fileSize(1024L)
                .scanStatus(ScanStatus.CLEAN)
                .previewStatus(PreviewStatus.NOT_REQUIRED)
                .status(DocumentVersionStatus.APPROVED)
                .reviewedBy(creator)
                .reviewedAt(LocalDateTime.now())
                .build());
        publishedDoc.setLatestVersion(ver);
        publishedDoc.setPublishedVersion(ver);
        documents.saveAndFlush(publishedDoc);

        BufferedImage img = new BufferedImage(4, 4, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        validPngBytes = baos.toByteArray();

        when(storage.uploadQuizImage(any())).thenReturn("quiz-images/sample-uuid.png");
        when(storage.getQuizImageBytes("quiz-images/sample-uuid.png"))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), validPngBytes));

        entityManager.flush();
    }

    @Test
    void unauthenticatedRequestsAreRejected() throws Exception {
        mvc.perform(get("/api/v1/quizzes"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/quizzes/images/some-ref/preview"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void imageUploadValidationAndVisibilityAccess() throws Exception {
        MockMultipartFile invalidFile = new MockMultipartFile(
                "file", "bad.txt", "text/plain", "not-an-image".getBytes());
        mvc.perform(multipart("/api/v1/quizzes/images/upload").file(invalidFile)
                        .with(user(creator.getEmail())).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(1070));

        MockMultipartFile validFile = new MockMultipartFile(
                "file", "diagram.png", "image/png", validPngBytes);
        MvcResult uploadResult = mvc.perform(multipart("/api/v1/quizzes/images/upload").file(validFile)
                        .with(user(creator.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.uploadReference").isNotEmpty())
                .andReturn();
        String uploadRef = JsonPath.read(uploadResult.getResponse().getContentAsString(), "$.result.uploadReference");

        // Owner can preview before attaching; other user cannot.
        mvc.perform(get("/api/v1/quizzes/images/" + uploadRef + "/preview")
                        .with(user(creator.getEmail())))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/quizzes/images/" + uploadRef + "/preview")
                        .with(user(learner.getEmail())))
                .andExpect(status().isForbidden());

        // Attach to PUBLIC PUBLISHED quiz -> learner can now preview.
        String payload = """
                {
                  "title": "Quiz có hình minh họa",
                  "subjectId": "%s",
                  "difficulty": "BASIC",
                  "visibility": "PUBLIC",
                  "publish": true,
                  "questions": [
                    {
                      "questionType": "TRUE_FALSE",
                      "content": "Sơ đồ này đúng hay sai?",
                      "imageUploadId": "%s",
                      "imageAlt": "Sơ đồ lớp",
                      "points": 1,
                      "options": [
                        { "content": "Đúng", "correct": true },
                        { "content": "Sai", "correct": false }
                      ]
                    }
                  ]
                }
                """.formatted(javaSubject.getId(), uploadRef);

        mvc.perform(post("/api/v1/quizzes")
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.questions[0].imageUrl").value("/api/quizzes/images/" + uploadRef + "/preview"));

        mvc.perform(get("/api/v1/quizzes/images/" + uploadRef + "/preview")
                        .with(user(learner.getEmail())))
                .andExpect(status().isOk());
    }

    @Test
    void publishImmediatelyAndDiscoverWithFilters() throws Exception {
        String emptyPublishPayload = """
                {
                  "title": "Quiz rỗng",
                  "subjectId": "%s",
                  "difficulty": "BASIC",
                  "visibility": "PUBLIC",
                  "publish": true,
                  "questions": []
                }
                """.formatted(javaSubject.getId());
        mvc.perform(post("/api/v1/quizzes")
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(emptyPublishPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(1068));

        // Draft quiz should not appear in public browse
        String draftPayload = """
                {
                  "title": "Bản nháp Cơ sở dữ liệu",
                  "subjectId": "%s",
                  "difficulty": "ADVANCED",
                  "visibility": "PUBLIC",
                  "publish": false,
                  "questions": []
                }
                """.formatted(dbSubject.getId());
        mvc.perform(post("/api/v1/quizzes")
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(draftPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.status").value("DRAFT"));

        // Published public quiz linked to sourceDocument
        String publicPayload = """
                {
                  "title": "Ôn tập Java OOP chương 1",
                  "description": "Bộ câu hỏi bám sát slide chương 1",
                  "subjectId": "%s",
                  "sourceDocumentId": "%s",
                  "difficulty": "INTERMEDIATE",
                  "visibility": "PUBLIC",
                  "publish": true,
                  "timeLimitSeconds": 600,
                  "questions": [
                    {
                      "questionType": "SINGLE_CHOICE",
                      "content": "Từ khóa kế thừa trong Java là gì?",
                      "explanation": "Java dùng extends để kế thừa lớp.",
                      "points": 2,
                      "options": [
                        { "content": "extends", "correct": true },
                        { "content": "implements", "correct": false },
                        { "content": "inherits", "correct": false }
                      ]
                    }
                  ]
                }
                """.formatted(javaSubject.getId(), publishedDoc.getId());
        MvcResult createdResult = mvc.perform(post("/api/v1/quizzes")
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(publicPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.status").value("PUBLISHED"))
                .andReturn();
        String quizId = JsonPath.read(createdResult.getResponse().getContentAsString(), "$.result.id");

        mvc.perform(get("/api/v1/quizzes")
                        .param("sourceDocumentId", publishedDoc.getId())
                        .with(user(learner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(1))
                .andExpect(jsonPath("$.result.items[0].id").value(quizId))
                .andExpect(jsonPath("$.result.items[0].sourceDocumentTitle").value("Slide OOP Java"));

        mvc.perform(get("/api/v1/quizzes")
                        .param("difficulty", "ADVANCED")
                        .with(user(learner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(0));

        // Non-owner cannot edit or delete
        mvc.perform(delete("/api/v1/quizzes/" + quizId)
                        .with(user(learner.getEmail())).with(csrf()))
                .andExpect(status().isForbidden());
    }

    @Test
    void examAndPracticeAttemptsGradingAndRetryWrongQuestions() throws Exception {
        String quizPayload = """
                {
                  "title": "Kiểm tra tổng hợp Java",
                  "subjectId": "%s",
                  "difficulty": "INTERMEDIATE",
                  "visibility": "PUBLIC",
                  "publish": true,
                  "timeLimitSeconds": 300,
                  "questions": [
                    {
                      "questionType": "SINGLE_CHOICE",
                      "content": "Kiểu nguyên thủy nào lưu số nguyên 32-bit?",
                      "explanation": "int dùng 32-bit.",
                      "points": 2,
                      "options": [
                        { "content": "int", "correct": true },
                        { "content": "long", "correct": false },
                        { "content": "byte", "correct": false }
                      ]
                    },
                    {
                      "questionType": "MULTIPLE_CHOICE",
                      "content": "Chọn các access modifier trong Java",
                      "explanation": "public và private là access modifier.",
                      "points": 3,
                      "options": [
                        { "content": "public", "correct": true },
                        { "content": "private", "correct": true },
                        { "content": "static", "correct": false }
                      ]
                    }
                  ]
                }
                """.formatted(javaSubject.getId());

        MvcResult createRes = mvc.perform(post("/api/v1/quizzes")
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(quizPayload))
                .andExpect(status().isCreated())
                .andReturn();
        String createBody = createRes.getResponse().getContentAsString();
        String quizId = JsonPath.read(createBody, "$.result.id");
        String q1Id = JsonPath.read(createBody, "$.result.questions[0].id");
        String q1CorrectOpt = JsonPath.read(createBody, "$.result.questions[0].options[0].id");
        String q2Id = JsonPath.read(createBody, "$.result.questions[1].id");
        String q2Correct1 = JsonPath.read(createBody, "$.result.questions[1].options[0].id");
        String q2Correct2 = JsonPath.read(createBody, "$.result.questions[1].options[1].id");
        String q2Wrong = JsonPath.read(createBody, "$.result.questions[1].options[2].id");

        // 1. Start EXAM attempt -> play payload must NOT leak answers or explanations
        MvcResult examStartRes = mvc.perform(post("/api/v1/quizzes/" + quizId + "/attempts")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "mode": "EXAM", "shuffleQuestions": false, "shuffleOptions": false }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.questions[0].correctOptionIds").doesNotExist())
                .andExpect(jsonPath("$.result.questions[0].explanation").doesNotExist())
                .andExpect(jsonPath("$.result.questions[0].options[0].correct").doesNotExist())
                .andReturn();
        String examAttemptId = JsonPath.read(examStartRes.getResponse().getContentAsString(), "$.result.attemptId");

        // Check endpoint rejected in EXAM mode
        mvc.perform(post("/api/v1/quizzes/attempts/" + examAttemptId + "/questions/" + q1Id + "/check")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "selectedOptionIds": ["%s"] }
                                """.formatted(q1CorrectOpt)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(1076));

        // Save Q1 correctly, answer Q2 partially wrong (missing one correct option & picking static)
        mvc.perform(put("/api/v1/quizzes/attempts/" + examAttemptId + "/answers/" + q1Id)
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "selectedOptionIds": ["%s"], "flagged": true }
                                """.formatted(q1CorrectOpt)))
                .andExpect(status().isOk());

        // Reload in-progress attempt keeps saved answer & flag
        mvc.perform(get("/api/v1/quizzes/attempts/" + examAttemptId)
                        .with(user(learner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.result.play.questions[0].selectedOptionIds[0]").value(q1CorrectOpt))
                .andExpect(jsonPath("$.result.play.questions[0].flagged").value(true));

        // Submit with Q2 wrong answer
        mvc.perform(post("/api/v1/quizzes/attempts/" + examAttemptId + "/submit")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "answers": [
                                    { "questionId": "%s", "selectedOptionIds": ["%s"], "flagged": false }
                                  ]
                                }
                                """.formatted(q2Id, q2Wrong)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.score").value(2))
                .andExpect(jsonPath("$.result.maxScore").value(5))
                .andExpect(jsonPath("$.result.correctCount").value(1))
                .andExpect(jsonPath("$.result.wrongCount").value(1))
                .andExpect(jsonPath("$.result.questions[1].explanation").value("public và private là access modifier."));

        // Double submit returns 409
        mvc.perform(post("/api/v1/quizzes/attempts/" + examAttemptId + "/submit")
                        .with(user(learner.getEmail())).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(1075));

        // 2. Retry wrong questions -> only Q2 should be included
        MvcResult retryRes = mvc.perform(post("/api/v1/quizzes/" + quizId + "/attempts")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "mode": "PRACTICE", "retryWrongOfAttemptId": "%s" }
                                """.formatted(examAttemptId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.questions.length()").value(1))
                .andExpect(jsonPath("$.result.questions[0].questionId").value(q2Id))
                .andReturn();
        String retryAttemptId = JsonPath.read(retryRes.getResponse().getContentAsString(), "$.result.attemptId");

        // Check in PRACTICE mode reveals explanation and marks correct
        mvc.perform(post("/api/v1/quizzes/attempts/" + retryAttemptId + "/questions/" + q2Id + "/check")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "selectedOptionIds": ["%s", "%s"] }
                                """.formatted(q2Correct1, q2Correct2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isCorrect").value(true))
                .andExpect(jsonPath("$.result.pointsEarned").value(3))
                .andExpect(jsonPath("$.result.explanation").value("public và private là access modifier."));

        // Submit retry attempt -> 100% score
        mvc.perform(post("/api/v1/quizzes/attempts/" + retryAttemptId + "/submit")
                        .with(user(learner.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.score").value(3))
                .andExpect(jsonPath("$.result.maxScore").value(3));

        // Edit quiz & delete all questions -> historical attempt result remains readable via snapshots
        String updatedPayload = """
                {
                  "title": "Kiểm tra tổng hợp Java (bản mới)",
                  "subjectId": "%s",
                  "difficulty": "BASIC",
                  "visibility": "PUBLIC",
                  "publish": true,
                  "questions": [
                    {
                      "questionType": "TRUE_FALSE",
                      "content": "Câu mới hoàn toàn",
                      "points": 1,
                      "options": [
                        { "content": "Đúng", "correct": true },
                        { "content": "Sai", "correct": false }
                      ]
                    }
                  ]
                }
                """.formatted(javaSubject.getId());
        mvc.perform(put("/api/v1/quizzes/" + quizId)
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updatedPayload))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/quizzes/attempts/" + examAttemptId)
                        .with(user(learner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.result.result.questions.length()").value(2))
                .andExpect(jsonPath("$.result.result.questions[0].content").value("Kiểu nguyên thủy nào lưu số nguyên 32-bit?"));

        // Retry wrong questions on an attempt with 100% score -> 400 QUIZ_NO_WRONG_QUESTIONS
        mvc.perform(post("/api/v1/quizzes/" + quizId + "/attempts")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "mode": "PRACTICE", "retryWrongOfAttemptId": "%s" }
                                """.formatted(retryAttemptId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(1077));

        // Check attempts history endpoint
        mvc.perform(get("/api/v1/quizzes/attempts")
                        .with(user(learner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(2));

        assertThat(List.of(examAttemptId, retryAttemptId)).hasSize(2);
    }

    @Test
    void reportQuizAndHideViaAdminModeration() throws Exception {
        User moderator = saveUser("mod@hcmute.edu.vn", "Kiểm duyệt viên");
        MockMultipartFile validFile = new MockMultipartFile(
                "file", "diagram.png", "image/png", validPngBytes);
        MvcResult uploadResult = mvc.perform(multipart("/api/v1/quizzes/images/upload").file(validFile)
                        .with(user(creator.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andReturn();
        String uploadRef = JsonPath.read(uploadResult.getResponse().getContentAsString(), "$.result.uploadReference");

        String payload = """
                {
                  "title": "Quiz nghi vấn sai kiến thức",
                  "description": "Bộ đề kiểm tra lại",
                  "subjectId": "%s",
                  "difficulty": "BASIC",
                  "visibility": "PUBLIC",
                  "publish": true,
                  "questions": [
                    {
                      "questionType": "SINGLE_CHOICE",
                      "content": "1 + 1 bằng mấy?",
                      "explanation": "1 + 1 = 2",
                      "imageUploadId": "%s",
                      "imageAlt": "Minh họa phép cộng",
                      "points": 1,
                      "options": [
                        { "content": "3", "correct": true },
                        { "content": "2", "correct": false }
                      ]
                    }
                  ]
                }
                """.formatted(javaSubject.getId(), uploadRef);

        MvcResult createRes = mvc.perform(post("/api/v1/quizzes")
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andReturn();
        String quizId = JsonPath.read(createRes.getResponse().getContentAsString(), "$.result.id");

        // Self-reporting own quiz is forbidden
        mvc.perform(post("/api/v1/reports")
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "targetType": "QUIZ", "targetId": "%s", "reason": "INCORRECT_INFORMATION" }
                                """.formatted(quizId)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(1061));

        // Learner reports quiz
        MvcResult reportRes = mvc.perform(post("/api/v1/reports")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "targetType": "QUIZ",
                                  "targetId": "%s",
                                  "reason": "INCORRECT_INFORMATION",
                                  "description": "Đáp án đúng bị chọn sai thành 3."
                                }
                                """.formatted(quizId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.result.targetType").value("QUIZ"))
                .andReturn();
        String reportId = JsonPath.read(reportRes.getResponse().getContentAsString(), "$.result.id");

        // Detail reflects reported = true for learner and duplicate open report returns 409
        mvc.perform(get("/api/v1/quizzes/" + quizId)
                        .with(user(learner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.reported").value(true));

        mvc.perform(post("/api/v1/reports")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "targetType": "QUIZ", "targetId": "%s", "reason": "INCORRECT_INFORMATION" }
                                """.formatted(quizId)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(1060));

        // Moderator inspects stats, list, detail with questions, and image preview
        mvc.perform(get("/api/v1/admin/reports/stats")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.quizCount").value(1));

        mvc.perform(get("/api/v1/admin/reports")
                        .param("targetType", "QUIZ")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].id").value(reportId))
                .andExpect(jsonPath("$.result.items[0].targetTitle").value("Quiz nghi vấn sai kiến thức"));

        mvc.perform(get("/api/v1/admin/reports/" + reportId)
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.quiz.questions.length()").value(1))
                .andExpect(jsonPath("$.result.quiz.questions[0].content").value("1 + 1 bằng mấy?"))
                .andExpect(jsonPath("$.result.quiz.questions[0].options[0].correct").value(true));

        // Moderator hides the reported quiz
        mvc.perform(post("/api/v1/admin/reports/" + reportId + "/resolve")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_RESOLVE")))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "action": "HIDE_TARGET", "resolutionNote": "Đáp án bị sai nghiêm trọng.", "closeOtherOpenReports": true }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.status").value("RESOLVED"))
                .andExpect(jsonPath("$.result.quiz.status").value("HIDDEN"))
                .andExpect(jsonPath("$.result.quiz.hiddenReason").value("Đáp án bị sai nghiêm trọng."));

        // Moderator can still preview image of hidden quiz; learner cannot
        mvc.perform(get("/api/v1/quizzes/images/" + uploadRef + "/preview")
                        .with(user(moderator.getEmail()).authorities(new SimpleGrantedAuthority("REPORT_VIEW"))))
                .andExpect(status().isOk());

        // Hidden quiz disappears from public browse and blocks learner access & attempts
        mvc.perform(get("/api/v1/quizzes")
                        .with(user(learner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(0));

        mvc.perform(get("/api/v1/quizzes/" + quizId)
                        .with(user(learner.getEmail())))
                .andExpect(status().isForbidden());

        mvc.perform(post("/api/v1/quizzes/" + quizId + "/attempts")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "mode": "PRACTICE" }
                                """))
                .andExpect(status().isForbidden());

        // Creator sees HIDDEN + hiddenReason in mine and detail, but cannot edit/republish
        mvc.perform(get("/api/v1/quizzes/mine")
                        .with(user(creator.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.items[0].status").value("HIDDEN"))
                .andExpect(jsonPath("$.result.items[0].hiddenReason").value("Đáp án bị sai nghiêm trọng."));

        mvc.perform(get("/api/v1/quizzes/" + quizId + "/edit")
                        .with(user(creator.getEmail())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(1078));
    }

    @Test
    void quizHidePermissionControlsDirectQuizVisibilityEndpoint() throws Exception {
        String createBody = """
                {
                  "subjectId": "%s",
                  "title": "Quiz kiểm tra phân quyền",
                  "difficulty": "BASIC",
                  "visibility": "PUBLIC",
                  "publish": true,
                  "questions": [
                    {
                      "questionType": "SINGLE_CHOICE",
                      "content": "1 + 1 = ?",
                      "points": 1,
                      "options": [
                        { "content": "1", "correct": false },
                        { "content": "2", "correct": true }
                      ]
                    }
                  ]
                }
                """.formatted(javaSubject.getId());
        String res = mvc.perform(post("/api/v1/quizzes")
                        .with(user(creator.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(createBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String quizId = JsonPath.read(res, "$.result.id");

        mvc.perform(post("/api/v1/quizzes/" + quizId + "/visibility")
                        .with(user(learner.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"hidden\":true}"))
                .andExpect(status().isForbidden());

        var hideAuth = user(learner.getEmail()).authorities(new SimpleGrantedAuthority("QUIZ_HIDE"));
        mvc.perform(post("/api/v1/quizzes/" + quizId + "/visibility")
                        .with(hideAuth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"hidden\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Đã ẩn bộ trắc nghiệm."));

        mvc.perform(post("/api/v1/quizzes/" + quizId + "/visibility")
                        .with(hideAuth).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"hidden\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Đã khôi phục bộ trắc nghiệm."));
    }

    @Test
    void docxImportTemplateAndParseEndpointRoundTripAndEnforceValidation() throws Exception {
        mvc.perform(get("/api/v1/quizzes/import/template"))
                .andExpect(status().isUnauthorized());

        byte[] templateBytes = mvc.perform(get("/api/v1/quizzes/import/template")
                        .with(user(creator.getEmail())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();

        assertThat(templateBytes).hasSizeGreaterThan(200);

        MockMultipartFile validDocx = new MockMultipartFile(
                "file",
                "edushare-quiz-template.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                templateBytes
        );

        mvc.perform(multipart("/api/v1/quizzes/import/docx")
                        .file(validDocx)
                        .with(user(creator.getEmail())))
                .andExpect(status().isForbidden());

        mvc.perform(multipart("/api/v1/quizzes/import/docx")
                        .file(validDocx)
                        .with(user(creator.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.suggestedTitle").value("Ôn tập mẫu - Lập trình hướng đối tượng"))
                .andExpect(jsonPath("$.result.totalDetected").value(4))
                .andExpect(jsonPath("$.result.importedCount").value(4))
                .andExpect(jsonPath("$.result.skippedCount").value(0))
                .andExpect(jsonPath("$.result.warnings").isEmpty())
                .andExpect(jsonPath("$.result.questions[0].questionType").value("SINGLE_CHOICE"))
                .andExpect(jsonPath("$.result.questions[1].questionType").value("MULTIPLE_CHOICE"))
                .andExpect(jsonPath("$.result.questions[3].questionType").value("TRUE_FALSE"));

        MockMultipartFile legacyDoc = new MockMultipartFile(
                "file",
                "old-quiz.doc",
                "application/msword",
                "legacy-doc-bytes".getBytes()
        );
        mvc.perform(multipart("/api/v1/quizzes/import/docx")
                        .file(legacyDoc)
                        .with(user(creator.getEmail())).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(1101));

        MockMultipartFile corruptDocx = new MockMultipartFile(
                "file",
                "broken.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "not-a-valid-zip".getBytes()
        );
        mvc.perform(multipart("/api/v1/quizzes/import/docx")
                        .file(corruptDocx)
                        .with(user(creator.getEmail())).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(1100));
    }

    private User saveUser(String email, String fullName) {
        User user = User.builder()
                .email(email)
                .password("encoded-password")
                .status(UserStatus.ACTIVE)
                .build();
        user.attachProfile(Profile.builder().fullName(fullName).build());
        return users.saveAndFlush(user);
    }
}
