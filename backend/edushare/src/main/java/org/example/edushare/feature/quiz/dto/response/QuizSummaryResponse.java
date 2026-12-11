package org.example.edushare.feature.quiz.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizDifficulty;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;

@Data
@Builder
public class QuizSummaryResponse {
    private String id;
    private String title;
    private String description;
    private String subjectId;
    private String subjectCode;
    private String subjectName;
    private String facultyName;
    private String sourceDocumentId;
    private String sourceDocumentTitle;
    private QuizDifficulty difficulty;
    private QuizVisibility visibility;
    private QuizStatus status;
    private Integer timeLimitSeconds;
    private int questionCount;
    private long attemptCount;
    private String creatorId;
    private String creatorName;
    private LocalDateTime publishedAt;
    private LocalDateTime hiddenAt;
    private String hiddenReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public static QuizSummaryResponse from(Quiz quiz) {
        Document source = quiz.getSourceDocument();
        DocumentVersion docVersion = source == null ? null
                : (source.getPublishedVersion() != null ? source.getPublishedVersion() : source.getLatestVersion());
        String creatorName = quiz.getCreator().getProfile() != null
                && StringUtils.hasText(quiz.getCreator().getProfile().getFullName())
                ? quiz.getCreator().getProfile().getFullName()
                : quiz.getCreator().getEmail();
        return QuizSummaryResponse.builder()
                .id(quiz.getId())
                .title(quiz.getTitle())
                .description(quiz.getDescription())
                .subjectId(quiz.getSubject().getId())
                .subjectCode(quiz.getSubject().getCode())
                .subjectName(quiz.getSubject().getName())
                .facultyName(quiz.getSubject().getFaculty() != null ? quiz.getSubject().getFaculty().getName() : null)
                .sourceDocumentId(source != null ? source.getId() : null)
                .sourceDocumentTitle(docVersion != null ? docVersion.getTitle() : null)
                .difficulty(quiz.getDifficulty())
                .visibility(quiz.getVisibility())
                .status(quiz.getStatus())
                .timeLimitSeconds(quiz.getTimeLimitSeconds())
                .questionCount(quiz.getQuestionCount())
                .attemptCount(quiz.getAttemptCount())
                .creatorId(quiz.getCreator().getId())
                .creatorName(creatorName)
                .publishedAt(quiz.getPublishedAt())
                .hiddenAt(quiz.getHiddenAt())
                .hiddenReason(quiz.getHiddenReason())
                .createdAt(quiz.getCreatedAt())
                .updatedAt(quiz.getUpdatedAt())
                .build();
    }
}
