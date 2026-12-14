package org.example.edushare.feature.chat.dto.response;

import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;

public record SharedQuizCard(
        String id,
        String title,
        String subjectCode,
        String subjectName,
        int questionCount,
        String difficulty,
        boolean available
) {
    public static boolean isAvailable(Quiz quiz) {
        return quiz != null
                && quiz.getStatus() == QuizStatus.PUBLISHED
                && quiz.getVisibility() == QuizVisibility.PUBLIC;
    }

    public static SharedQuizCard from(Quiz quiz) {
        if (quiz == null) {
            return null;
        }
        boolean available = isAvailable(quiz);
        var subject = quiz.getSubject();
        return new SharedQuizCard(
                quiz.getId(),
                available ? quiz.getTitle() : "Bộ quiz hiện không khả dụng",
                subject == null ? null : subject.getCode(),
                subject == null ? null : subject.getName(),
                quiz.getQuestionCount(),
                quiz.getDifficulty() == null ? null : quiz.getDifficulty().name(),
                available
        );
    }
}
