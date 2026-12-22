package org.example.edushare.feature.quiz.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.quiz.entity.QuizAttempt;
import org.example.edushare.feature.quiz.entity.QuizAttemptMode;
import org.example.edushare.feature.quiz.entity.QuizAttemptStatus;

import java.time.LocalDateTime;

@Data
@Builder
public class QuizAttemptSummaryResponse {
    private String id;
    private String quizId;
    private String quizTitle;
    private String subjectCode;
    private String subjectName;
    private QuizAttemptMode mode;
    private QuizAttemptStatus status;
    private int score;
    private int maxScore;
    private double scoreOutOfTen;
    private int correctCount;
    private int totalQuestions;
    private Integer durationSeconds;
    private LocalDateTime startedAt;
    private LocalDateTime submittedAt;

    public static double calculateScoreOutOfTen(int score, int maxScore) {
        if (maxScore <= 0) {
            return 0.0;
        }
        return Math.round((score * 1000.0) / maxScore) / 100.0;
    }

    public static QuizAttemptSummaryResponse from(QuizAttempt attempt) {
        return QuizAttemptSummaryResponse.builder()
                .id(attempt.getId())
                .quizId(attempt.getQuiz().getId())
                .quizTitle(attempt.getQuiz().getTitle())
                .subjectCode(attempt.getQuiz().getSubject().getCode())
                .subjectName(attempt.getQuiz().getSubject().getName())
                .mode(attempt.getMode())
                .status(attempt.getStatus())
                .score(attempt.getScore())
                .maxScore(attempt.getMaxScore())
                .scoreOutOfTen(calculateScoreOutOfTen(attempt.getScore(), attempt.getMaxScore()))
                .correctCount(attempt.getCorrectCount())
                .totalQuestions(attempt.getTotalQuestions())
                .durationSeconds(attempt.getDurationSeconds())
                .startedAt(attempt.getStartedAt())
                .submittedAt(attempt.getSubmittedAt())
                .build();
    }
}
