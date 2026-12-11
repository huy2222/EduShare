package org.example.edushare.feature.quiz.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.example.edushare.feature.quiz.entity.QuizAttemptMode;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StartQuizAttemptRequest {

    @NotNull(message = "Vui lòng chọn chế độ làm bài.")
    private QuizAttemptMode mode;

    private Boolean shuffleQuestions;
    private Boolean shuffleOptions;
    private String retryWrongOfAttemptId;
}
