package org.example.edushare.feature.quiz.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.springframework.data.domain.Page;

import java.util.List;

@Data
@Builder
public class QuizPageResponse {
    private List<QuizSummaryResponse> items;
    private int page;
    private int size;
    private long totalElements;
    private int totalPages;
    private boolean hasNext;

    public static QuizPageResponse from(Page<Quiz> page) {
        return QuizPageResponse.builder()
                .items(page.getContent().stream().map(QuizSummaryResponse::from).toList())
                .page(page.getNumber())
                .size(page.getSize())
                .totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .hasNext(page.hasNext())
                .build();
    }
}
