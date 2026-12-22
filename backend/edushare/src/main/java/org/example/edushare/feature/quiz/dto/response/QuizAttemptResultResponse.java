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
public class QuizAttemptResultResponse {
    private String attemptId;
    private String quizId;
    private String quizTitle;
    private String subjectId;
    private String subjectCode;
    private String subjectName;
    private String sourceDocumentId;
    private String sourceDocumentTitle;
    private QuizAttemptMode mode;
    private QuizAttemptStatus status;
    private int score;
    private int maxScore;
    private double scoreOutOfTen;
    private int correctCount;
    private int wrongCount;
    private int skippedCount;
    private int totalQuestions;
    private int percentage;
    private Integer durationSeconds;
    private LocalDateTime startedAt;
    private LocalDateTime submittedAt;
    private List<ReviewedQuestion> questions;

    @Data
    @Builder
    public static class ReviewedQuestion {
        private String questionId;
        private int orderIndex;
        private QuizQuestionType questionType;
        private String content;
        private String imageUrl;
        private String imageAlt;
        private int points;
        private int pointsEarned;
        @JsonProperty("isCorrect")
        private boolean isCorrect;
        private boolean skipped;
        private String explanation;
        private List<String> selectedOptionIds;
        private List<ReviewedOption> options;
    }

    @Data
    @Builder
    public static class ReviewedOption {
        private String id;
        private String content;
        private boolean correct;
        private boolean selected;
    }
}
