package org.example.edushare.feature.quiz.dto.request;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SaveAttemptAnswerRequest {
    private List<String> selectedOptionIds;
    private Boolean flagged;

    public boolean isFlagged() {
        return Boolean.TRUE.equals(flagged);
    }
}
