package org.example.edushare.feature.quiz.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.quiz.entity.QuizAttemptMode;
import org.example.edushare.feature.quiz.entity.QuizAttemptStatus;
import org.example.edushare.feature.quiz.entity.QuizQuestionType;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class QuizAttemptPlayResponse {
    private String attemptId;
    private String quizId;
    private String quizTitle;
    private String subjectCode;
    private String subjectName;
    private QuizAttemptMode mode;
    private QuizAttemptStatus status;
    private Integer timeLimitSeconds;
    private LocalDateTime startedAt;
    private String retryWrongOfAttemptId;
    private List<PlayQuestion> questions;

    @Data
    @Builder
    public static class PlayQuestion {
        private String questionId;
        private int orderIndex;
        private QuizQuestionType questionType;
        private String content;
        private String imageUrl;
        private String imageAlt;
        private int points;
        private List<PlayOption> options;
        private List<String> selectedOptionIds;
        private boolean flagged;
        private boolean checked;
        @JsonProperty("isCorrect")
        private Boolean isCorrect;
        private List<String> correctOptionIds;
        private String explanation;
    }

    @Data
    @Builder
    public static class PlayOption {
        private String id;
        private String content;
    }
}
