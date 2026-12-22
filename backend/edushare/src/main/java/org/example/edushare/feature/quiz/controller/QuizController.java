package org.example.edushare.feature.quiz.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.quiz.dto.request.CheckAttemptAnswerRequest;
import org.example.edushare.feature.quiz.dto.request.SaveAttemptAnswerRequest;
import org.example.edushare.feature.quiz.dto.request.SaveQuizRequest;
import org.example.edushare.feature.quiz.dto.request.StartQuizAttemptRequest;
import org.example.edushare.feature.quiz.dto.request.SubmitQuizAttemptRequest;
import org.example.edushare.feature.quiz.dto.response.CheckAttemptAnswerResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptPageResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptPlayResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptResultResponse;
import org.example.edushare.feature.quiz.dto.response.QuizAttemptStateResponse;
import org.example.edushare.feature.quiz.dto.response.QuizDetailResponse;
import org.example.edushare.feature.quiz.dto.response.QuizEditorResponse;
import org.example.edushare.feature.quiz.dto.response.QuizImageUploadResponse;
import org.example.edushare.feature.quiz.dto.response.QuizImportPreviewResponse;
import org.example.edushare.feature.quiz.dto.response.QuizPageResponse;
import org.example.edushare.feature.quiz.entity.QuizDifficulty;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.service.QuizAttemptService;
import org.example.edushare.feature.quiz.service.QuizDocxImportService;
import org.example.edushare.feature.quiz.service.QuizService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

@RestController
@RequestMapping("/api/v1/quizzes")
@RequiredArgsConstructor
public class QuizController {

    private final QuizService quizService;
    private final QuizAttemptService attemptService;
    private final QuizDocxImportService docxImportService;

    @GetMapping
    public ApiResponse<QuizPageResponse> browse(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String facultyId,
            @RequestParam(required = false) String majorId,
            @RequestParam(required = false) String subjectId,
            @RequestParam(required = false) String sourceDocumentId,
            @RequestParam(required = false) QuizDifficulty difficulty,
            @RequestParam(defaultValue = "newest") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "9") int size) {
        return ApiResponse.<QuizPageResponse>builder()
                .result(quizService.browse(
                        query, facultyId, majorId, subjectId, sourceDocumentId, difficulty, sort, page, size))
                .build();
    }

    @GetMapping("/mine")
    public ApiResponse<QuizPageResponse> mine(
            @RequestParam(required = false) QuizStatus status,
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.<QuizPageResponse>builder()
                .result(quizService.mine(status, query, page, size))
                .build();
    }

    @GetMapping("/attempts")
    public ApiResponse<QuizAttemptPageResponse> myAttempts(
            @RequestParam(required = false) String quizId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.<QuizAttemptPageResponse>builder()
                .result(attemptService.myAttempts(quizId, page, size))
                .build();
    }

    @GetMapping("/{id}")
    public ApiResponse<QuizDetailResponse> detail(@PathVariable String id) {
        return ApiResponse.<QuizDetailResponse>builder()
                .result(quizService.getDetail(id))
                .build();
    }

    @GetMapping("/{id}/edit")
    public ApiResponse<QuizEditorResponse> editDetail(@PathVariable String id) {
        return ApiResponse.<QuizEditorResponse>builder()
                .result(quizService.getForEdit(id))
                .build();
    }

    @PostMapping
    public ResponseEntity<ApiResponse<QuizEditorResponse>> create(@Valid @RequestBody SaveQuizRequest request) {
        QuizEditorResponse created = quizService.create(request);
        String msg = request.isPublish()
                ? "Đã xuất bản bộ quiz thành công."
                : "Đã lưu nháp bộ quiz.";
        return ResponseEntity.status(201).body(ApiResponse.<QuizEditorResponse>builder()
                .message(msg)
                .result(created)
                .build());
    }

    @PutMapping("/{id}")
    public ApiResponse<QuizEditorResponse> update(
            @PathVariable String id,
            @Valid @RequestBody SaveQuizRequest request) {
        QuizEditorResponse updated = quizService.update(id, request);
        String msg = request.isPublish()
                ? "Đã cập nhật và xuất bản bộ quiz."
                : "Đã lưu bản nháp bộ quiz.";
        return ApiResponse.<QuizEditorResponse>builder()
                .message(msg)
                .result(updated)
                .build();
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable String id) {
        quizService.delete(id);
        return ApiResponse.<Void>builder()
                .message("Đã xóa bộ quiz.")
                .build();
    }

    @PostMapping(value = "/import/docx", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<QuizImportPreviewResponse> importDocx(@RequestPart("file") MultipartFile file) {
        QuizImportPreviewResponse preview = docxImportService.parseUpload(file);
        String msg = preview.importedCount() > 0
                ? "Đã đọc " + preview.importedCount() + " câu hỏi hợp lệ từ tệp Word."
                : "Chưa có câu hỏi hợp lệ để nhập. Vui lòng kiểm tra các cảnh báo chi tiết.";
        return ApiResponse.<QuizImportPreviewResponse>builder()
                .message(msg)
                .result(preview)
                .build();
    }

    @GetMapping("/import/template")
    public ResponseEntity<byte[]> downloadImportTemplate() {
        byte[] templateBytes = docxImportService.loadTemplateBytes();
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename("edushare-quiz-template.docx")
                .build());
        return ResponseEntity.ok()
                .headers(headers)
                .body(templateBytes);
    }

    @PostMapping(value = "/images/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<QuizImageUploadResponse> uploadImage(@RequestPart("file") MultipartFile file) throws IOException {
        return ApiResponse.<QuizImageUploadResponse>builder()
                .message("Đã tải ảnh minh họa lên thành công.")
                .result(quizService.uploadImage(file))
                .build();
    }

    @GetMapping("/images/{reference}/preview")
    public ResponseEntity<byte[]> previewImage(@PathVariable String reference) {
        return quizService.previewImage(reference);
    }

    @PostMapping("/{id}/attempts")
    public ResponseEntity<ApiResponse<QuizAttemptPlayResponse>> startAttempt(
            @PathVariable String id,
            @Valid @RequestBody StartQuizAttemptRequest request) {
        return ResponseEntity.status(201).body(ApiResponse.<QuizAttemptPlayResponse>builder()
                .result(attemptService.startAttempt(id, request))
                .build());
    }

    @GetMapping("/attempts/{attemptId}")
    public ApiResponse<QuizAttemptStateResponse> getAttempt(@PathVariable String attemptId) {
        return ApiResponse.<QuizAttemptStateResponse>builder()
                .result(attemptService.getAttempt(attemptId))
                .build();
    }

    @PutMapping("/attempts/{attemptId}/answers/{questionId}")
    public ApiResponse<Void> saveAnswer(
            @PathVariable String attemptId,
            @PathVariable String questionId,
            @Valid @RequestBody SaveAttemptAnswerRequest request) {
        attemptService.saveAnswer(attemptId, questionId, request);
        return ApiResponse.<Void>builder()
                .message("Đã lưu câu trả lời.")
                .build();
    }

    @PostMapping("/attempts/{attemptId}/questions/{questionId}/check")
    public ApiResponse<CheckAttemptAnswerResponse> checkAnswer(
            @PathVariable String attemptId,
            @PathVariable String questionId,
            @Valid @RequestBody CheckAttemptAnswerRequest request) {
        return ApiResponse.<CheckAttemptAnswerResponse>builder()
                .result(attemptService.checkAnswer(attemptId, questionId, request))
                .build();
    }

    @PostMapping("/attempts/{attemptId}/submit")
    public ApiResponse<QuizAttemptResultResponse> submitAttempt(
            @PathVariable String attemptId,
            @RequestBody(required = false) @Valid SubmitQuizAttemptRequest request) {
        return ApiResponse.<QuizAttemptResultResponse>builder()
                .message("Đã nộp bài và chấm điểm thành công.")
                .result(attemptService.submitAttempt(attemptId, request))
                .build();
    }

    public record VisibilityRequest(boolean hidden, String reason) {}

    @PostMapping("/{id}/visibility")
    public ApiResponse<Void> setVisibility(
            @PathVariable String id,
            @RequestBody VisibilityRequest request) {
        quizService.setVisibility(id, request.hidden(), request.reason());
        return ApiResponse.<Void>builder()
                .message(request.hidden() ? "Đã ẩn bộ trắc nghiệm." : "Đã khôi phục bộ trắc nghiệm.")
                .build();
    }
}
