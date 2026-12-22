package org.example.edushare.feature.quiz.service;

import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.quiz.dto.response.QuizImportPreviewResponse;
import org.example.edushare.feature.quiz.entity.QuizQuestionType;
import org.example.edushare.feature.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.mock.web.MockMultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

class QuizDocxImportServiceTest {

    private QuizSupport support;
    private QuizDocxImportService service;

    @BeforeEach
    void setUp() {
        support = Mockito.mock(QuizSupport.class);
        when(support.currentUser()).thenReturn(User.builder().id("u-1").email("student@hcmute.edu.vn").build());
        service = new QuizDocxImportService(support, new DocxTextExtractor());
    }

    @Test
    void bundledTemplateParsesCleanlyWithoutWarnings() {
        byte[] templateBytes = service.loadTemplateBytes();

        QuizImportPreviewResponse preview = service.parseBytes(templateBytes);

        assertThat(preview.suggestedTitle()).isEqualTo("Ôn tập mẫu - Lập trình hướng đối tượng");
        assertThat(preview.suggestedDescription()).contains("Bộ câu hỏi mẫu");
        assertThat(preview.totalDetected()).isEqualTo(4);
        assertThat(preview.importedCount()).isEqualTo(4);
        assertThat(preview.skippedCount()).isZero();
        assertThat(preview.warnings()).isEmpty();

        assertThat(preview.questions().get(0).questionType()).isEqualTo(QuizQuestionType.SINGLE_CHOICE);
        assertThat(preview.questions().get(0).points()).isEqualTo(1);
        assertThat(preview.questions().get(0).options().get(1).correct()).isTrue();

        assertThat(preview.questions().get(1).questionType()).isEqualTo(QuizQuestionType.MULTIPLE_CHOICE);
        assertThat(preview.questions().get(1).points()).isEqualTo(1);
        assertThat(preview.questions().get(1).options().stream().filter(QuizImportPreviewResponse.ImportedOption::correct))
                .hasSize(3);

        assertThat(preview.questions().get(2).questionType()).isEqualTo(QuizQuestionType.MULTIPLE_CHOICE);
        assertThat(preview.questions().get(2).options().get(0).correct()).isTrue();
        assertThat(preview.questions().get(2).options().get(2).correct()).isTrue();

        assertThat(preview.questions().get(3).questionType()).isEqualTo(QuizQuestionType.TRUE_FALSE);
        assertThat(preview.questions().get(3).options()).extracting(QuizImportPreviewResponse.ImportedOption::content)
                .containsExactly("Đúng", "Sai");
        assertThat(preview.questions().get(3).options().get(1).correct()).isTrue();
    }

    @Test
    void parsesSoftLineBreaksMultilineContentAndTrueFalseAnswerText() throws IOException {
        String body = """
                <w:p><w:r><w:t>Câu 1: Đoạn mã sau in ra gì?</w:t><w:br/><w:t>System.out.println(1 + 2);</w:t></w:r></w:p>
                <w:p><w:r><w:t>A. 12</w:t><w:br/><w:t>B. 3</w:t></w:r></w:p>
                <w:p><w:r><w:t>Đáp án: B</w:t></w:r></w:p>
                <w:p><w:r><w:t>Câu 2: HTTP là giao thức phi trạng thái.</w:t></w:r></w:p>
                <w:p><w:r><w:t>A. True</w:t></w:r></w:p>
                <w:p><w:r><w:t>B. False</w:t></w:r></w:p>
                <w:p><w:r><w:t>Đáp án: Đúng</w:t></w:r></w:p>
                """;

        QuizImportPreviewResponse preview = service.parseBytes(buildDocxFromBody(body));

        assertThat(preview.importedCount()).isEqualTo(2);
        assertThat(preview.warnings()).isEmpty();
        assertThat(preview.questions().get(0).content()).isEqualTo("Đoạn mã sau in ra gì?\nSystem.out.println(1 + 2);");
        assertThat(preview.questions().get(1).questionType()).isEqualTo(QuizQuestionType.TRUE_FALSE);
        assertThat(preview.questions().get(1).options().get(0).content()).isEqualTo("Đúng");
        assertThat(preview.questions().get(1).options().get(0).correct()).isTrue();
    }

    @Test
    void parsesOptionalCustomPointsAndComputesTenPointScale() throws IOException {
        byte[] docx = buildDocxFromParagraphs(List.of(
                "Câu 1: Câu có hệ số điểm tùy chọn",
                "A. Sai",
                "B. Đúng",
                "Đáp án: B",
                "Điểm: 3"
        ));

        QuizImportPreviewResponse preview = service.parseBytes(docx);

        assertThat(preview.importedCount()).isEqualTo(1);
        assertThat(preview.warnings()).isEmpty();
        assertThat(preview.questions().get(0).points()).isEqualTo(3);
        assertThat(org.example.edushare.feature.quiz.dto.response.QuizAttemptSummaryResponse.calculateScoreOutOfTen(85, 100))
                .isEqualTo(8.5);
        assertThat(org.example.edushare.feature.quiz.dto.response.QuizAttemptSummaryResponse.calculateScoreOutOfTen(2, 3))
                .isEqualTo(6.67);
    }

    @Test
    void skipsInvalidQuestionsWithWarningsWhileKeepingValidOnes() throws IOException {
        byte[] docx = buildDocxFromParagraphs(List.of(
                "Câu 1: Câu hợp lệ",
                "A. Một",
                "B. Hai",
                "Đáp án: A",
                "Câu 2: Thiếu đáp án đúng",
                "A. Một",
                "B. Hai",
                "Câu 3: Đáp án không khớp",
                "A. Một",
                "B. Hai",
                "Đáp án: D"
        ));

        QuizImportPreviewResponse preview = service.parseBytes(docx);

        assertThat(preview.totalDetected()).isEqualTo(3);
        assertThat(preview.importedCount()).isEqualTo(1);
        assertThat(preview.skippedCount()).isEqualTo(2);
        assertThat(preview.warnings()).hasSize(2);
        assertThat(preview.warnings().get(0).questionLabel()).isEqualTo("Câu 2");
        assertThat(preview.warnings().get(1).questionLabel()).isEqualTo("Câu 3");
    }

    @Test
    void warnsOnEmbeddedImagesAndTables() throws IOException {
        String body = """
                <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Ignored</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
                <w:p><w:r><w:t>Câu 1: Hình sau biểu diễn cấu trúc nào?</w:t><w:drawing/></w:r></w:p>
                <w:p><w:r><w:t>*A. Ngăn xếp</w:t></w:r></w:p>
                <w:p><w:r><w:t>B. Hàng đợi</w:t></w:r></w:p>
                """;

        QuizImportPreviewResponse preview = service.parseBytes(buildDocxFromBody(body));

        assertThat(preview.importedCount()).isEqualTo(1);
        assertThat(preview.warnings()).hasSize(2);
        assertThat(preview.warnings()).anyMatch(w -> w.message().contains("bảng biểu"));
        assertThat(preview.warnings()).anyMatch(w -> w.message().contains("ảnh nhúng"));
    }

    @Test
    void capsImportedQuestionsAtOneHundredAndAddsWarning() throws IOException {
        List<String> lines = new java.util.ArrayList<>();
        for (int i = 1; i <= 105; i++) {
            lines.add("Câu " + i + ": Nội dung câu " + i);
            lines.add("*A. Đúng " + i);
            lines.add("B. Sai " + i);
        }

        QuizImportPreviewResponse preview = service.parseBytes(buildDocxFromParagraphs(lines));

        assertThat(preview.totalDetected()).isEqualTo(105);
        assertThat(preview.importedCount()).isEqualTo(100);
        assertThat(preview.skippedCount()).isEqualTo(5);
        assertThat(preview.warnings()).anyMatch(w -> w.message().contains("5 câu hợp lệ vượt giới hạn"));
    }

    @Test
    void rejectsLegacyDocFiles() {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "de-thi.doc",
                "application/msword",
                "legacy".getBytes(StandardCharsets.UTF_8)
        );

        assertThatThrownBy(() -> service.parseUpload(file))
                .isInstanceOf(AppException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.QUIZ_IMPORT_LEGACY_DOC_UNSUPPORTED);
    }

    @Test
    void rejectsFilesExceedingFiveMegabytes() {
        byte[] oversized = new byte[(int) QuizDocxImportService.MAX_FILE_SIZE + 1];
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "big.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                oversized
        );

        assertThatThrownBy(() -> service.parseUpload(file))
                .isInstanceOf(AppException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.QUIZ_IMPORT_FILE_TOO_LARGE);
    }

    @Test
    void rejectsFakeDocxAndXxePayloads() throws IOException {
        MockMultipartFile notZip = new MockMultipartFile(
                "file",
                "fake.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "not a zip file".getBytes(StandardCharsets.UTF_8)
        );

        assertThatThrownBy(() -> service.parseUpload(notZip))
                .isInstanceOf(AppException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.QUIZ_IMPORT_FILE_INVALID);

        String xxeXml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body><w:p><w:r><w:t>&xxe;</w:t></w:r></w:p></w:body>
                </w:document>
                """;
        byte[] xxeDocx = wrapDocumentXml(xxeXml);

        assertThatThrownBy(() -> service.parseBytes(xxeDocx))
                .isInstanceOf(AppException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.QUIZ_IMPORT_FILE_INVALID);
    }

    @Test
    void rejectsDocxWithNoRecognizedQuestions() throws IOException {
        byte[] essayDocx = buildDocxFromParagraphs(List.of(
                "Tiêu đề: Tiểu luận triết học",
                "Đây là một đoạn văn bản thông thường không có câu hỏi trắc nghiệm nào."
        ));

        assertThatThrownBy(() -> service.parseBytes(essayDocx))
                .isInstanceOf(AppException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.QUIZ_IMPORT_EMPTY_RESULT);
    }

    static byte[] buildDocxFromParagraphs(List<String> paragraphs) throws IOException {
        StringBuilder body = new StringBuilder();
        for (String line : paragraphs) {
            String escaped = line
                    .replace("&", "&amp;")
                    .replace("<", "&lt;")
                    .replace(">", "&gt;");
            body.append("<w:p><w:r><w:t xml:space=\"preserve\">")
                    .append(escaped)
                    .append("</w:t></w:r></w:p>");
        }
        return buildDocxFromBody(body.toString());
    }

    static byte[] buildDocxFromBody(String bodyInnerXml) throws IOException {
        String documentXml = """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body>
                """ + bodyInnerXml + """
                  </w:body>
                </w:document>
                """;
        return wrapDocumentXml(documentXml);
    }

    private static byte[] wrapDocumentXml(String documentXml) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            zip.putNextEntry(new ZipEntry("word/document.xml"));
            zip.write(documentXml.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return out.toByteArray();
    }
}
