package org.example.edushare.feature.quiz.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizAttempt;
import org.example.edushare.feature.quiz.entity.QuizStatus;

import java.util.List;

@Data
@Builder
public class QuizDetailResponse {
    private QuizSummaryResponse quiz;
    private boolean shuffleQuestions;
    private boolean shuffleOptions;
    @JsonProperty("isOwner")
    private boolean owner;
    private boolean canEdit;
    private boolean reported;
    private List<QuizAttemptSummaryResponse> recentAttempts;

    public static QuizDetailResponse from(
            Quiz quiz,
            boolean isOwner,
            boolean reported,
            List<QuizAttempt> recentAttempts) {
        return QuizDetailResponse.builder()
                .quiz(QuizSummaryResponse.from(quiz))
                .shuffleQuestions(quiz.isShuffleQuestions())
                .shuffleOptions(quiz.isShuffleOptions())
                .owner(isOwner)
                .canEdit(isOwner && quiz.getStatus() != QuizStatus.HIDDEN)
                .reported(reported)
                .recentAttempts(recentAttempts.stream().map(QuizAttemptSummaryResponse::from).toList())
                .build();
    }
}
