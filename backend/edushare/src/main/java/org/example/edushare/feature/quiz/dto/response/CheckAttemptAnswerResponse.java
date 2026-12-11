package org.example.edushare.feature.quiz.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class CheckAttemptAnswerResponse {
    private String questionId;
    private List<String> selectedOptionIds;
    private List<String> correctOptionIds;
    @JsonProperty("isCorrect")
    private boolean isCorrect;
    private int pointsEarned;
    private String explanation;
}
