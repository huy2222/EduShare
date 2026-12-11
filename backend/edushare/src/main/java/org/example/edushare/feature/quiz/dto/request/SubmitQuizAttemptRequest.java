package org.example.edushare.feature.quiz.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SubmitQuizAttemptRequest {

    @Valid
    private List<AnswerEntry> answers;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AnswerEntry {
        @NotBlank
        private String questionId;
        private List<String> selectedOptionIds;
        private Boolean flagged;

        public boolean isFlagged() {
            return Boolean.TRUE.equals(flagged);
        }
    }
}
