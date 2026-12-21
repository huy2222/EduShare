package org.example.edushare.feature.quiz.dto.response;

import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizDifficulty;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.example.edushare.feature.user.entity.User;

import java.time.LocalDateTime;

public record AdminQuizItemResponse(
        String id,
        String title,
        String description,
        String subjectId,
        String subjectCode,
        String subjectName,
        String facultyName,
        String creatorId,
        String creatorName,
        String creatorEmail,
        QuizDifficulty difficulty,
        QuizVisibility visibility,
        QuizStatus status,
        int questionCount,
        long attemptCount,
        String hiddenReason,
        String hiddenByName,
        LocalDateTime hiddenAt,
        LocalDateTime publishedAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public static AdminQuizItemResponse from(Quiz quiz) {
        var subject = quiz.getSubject();
        var faculty = subject == null ? null : subject.getFaculty();
        User creator = quiz.getCreator();
        User hiddenBy = quiz.getHiddenBy();
        return new AdminQuizItemResponse(
                quiz.getId(),
                quiz.getTitle(),
                quiz.getDescription(),
                subject == null ? null : subject.getId(),
                subject == null ? null : subject.getCode(),
                subject == null ? null : subject.getName(),
                faculty == null ? null : faculty.getName(),
                creator == null ? null : creator.getId(),
                displayName(creator),
                creator == null ? null : creator.getEmail(),
                quiz.getDifficulty(),
                quiz.getVisibility(),
                quiz.getStatus(),
                quiz.getQuestionCount(),
                quiz.getAttemptCount(),
                quiz.getHiddenReason(),
                hiddenBy == null ? null : displayName(hiddenBy),
                quiz.getHiddenAt(),
                quiz.getPublishedAt(),
                quiz.getCreatedAt(),
                quiz.getUpdatedAt()
        );
    }

    private static String displayName(User user) {
        if (user == null) return null;
        if (user.getProfile() != null && user.getProfile().getFullName() != null
                && !user.getProfile().getFullName().isBlank()) {
            return user.getProfile().getFullName().trim();
        }
        return user.getEmail();
    }
}
