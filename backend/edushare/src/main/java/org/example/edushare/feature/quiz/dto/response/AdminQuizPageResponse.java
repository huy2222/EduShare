package org.example.edushare.feature.quiz.dto.response;

import org.springframework.data.domain.Page;

import java.util.List;

public record AdminQuizPageResponse(
        List<AdminQuizItemResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
    public static AdminQuizPageResponse from(Page<AdminQuizItemResponse> page) {
        return new AdminQuizPageResponse(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }
}
