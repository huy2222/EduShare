package org.example.edushare.feature.quiz.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.quiz.entity.QuizAttemptStatus;

@Data
@Builder
public class QuizAttemptStateResponse {
    private QuizAttemptStatus status;
    private QuizAttemptPlayResponse play;
    private QuizAttemptResultResponse result;
}
