package org.example.edushare.feature.quiz.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.response.ApiResponse;
import org.example.edushare.feature.quiz.dto.request.AdminQuizVisibilityRequest;
import org.example.edushare.feature.quiz.dto.response.AdminQuizPageResponse;
import org.example.edushare.feature.quiz.dto.response.AdminQuizStatsResponse;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.service.QuizService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/quizzes")
@RequiredArgsConstructor
public class AdminQuizController {

    private final QuizService quizService;

    @GetMapping
    public ApiResponse<AdminQuizPageResponse> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) QuizStatus status,
            @RequestParam(required = false) String subjectId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        return ApiResponse.<AdminQuizPageResponse>builder()
                .result(quizService.adminList(search, status, subjectId, page, size))
                .build();
    }

    @GetMapping("/stats")
    public ApiResponse<AdminQuizStatsResponse> stats() {
        return ApiResponse.<AdminQuizStatsResponse>builder()
                .result(quizService.adminStats())
                .build();
    }

    @PostMapping("/{id}/visibility")
    public ApiResponse<Void> setVisibility(
            @PathVariable String id,
            @Valid @RequestBody AdminQuizVisibilityRequest request
    ) {
        quizService.setVisibility(id, request.hidden(), request.reason());
        return ApiResponse.<Void>builder()
                .message(request.hidden() ? "Đã ẩn bộ trắc nghiệm." : "Đã khôi phục hiển thị bộ trắc nghiệm.")
                .build();
    }
}
