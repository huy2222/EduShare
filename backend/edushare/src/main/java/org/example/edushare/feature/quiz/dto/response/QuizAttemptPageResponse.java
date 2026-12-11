package org.example.edushare.feature.quiz.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.quiz.entity.QuizAttempt;
import org.springframework.data.domain.Page;

import java.util.List;

@Data
@Builder
public class QuizAttemptPageResponse {
    private List<QuizAttemptSummaryResponse> items;
    private int page;
    private int size;
    private long totalElements;
    private int totalPages;
    private boolean hasNext;

    public static QuizAttemptPageResponse from(Page<QuizAttempt> page) {
        return QuizAttemptPageResponse.builder()
                .items(page.getContent().stream().map(QuizAttemptSummaryResponse::from).toList())
                .page(page.getNumber())
                .size(page.getSize())
                .totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .hasNext(page.hasNext())
                .build();
    }
}
