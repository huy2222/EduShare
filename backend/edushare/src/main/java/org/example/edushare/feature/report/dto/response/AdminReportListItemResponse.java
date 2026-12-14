package org.example.edushare.feature.report.dto.response;

import org.example.edushare.feature.document.dto.response.PublishedDocumentResponse;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentComment;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostComment;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.report.entity.ContentReport;
import org.example.edushare.feature.report.entity.ReportReason;
import org.example.edushare.feature.report.entity.ReportResolutionAction;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;
import org.example.edushare.feature.user.entity.User;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;

public record AdminReportListItemResponse(
        String id,
        ReportTargetType targetType,
        String targetId,
        String targetTitle,
        String targetContext,
        String targetStatus,
        String targetAuthorName,
        String targetAuthorEmail,
        String reporterName,
        String reporterEmail,
        ReportReason reason,
        String description,
        ReportStatus status,
        ReportResolutionAction resolutionAction,
        String resolutionNote,
        String reviewerName,
        LocalDateTime reviewedAt,
        LocalDateTime createdAt,
        long openReportCount
) {
    public static AdminReportListItemResponse from(ContentReport report, long openReportCount) {
        String targetTitle = resolveTargetTitle(report);
        String targetContext = resolveTargetContext(report);
        String targetStatus = resolveTargetStatus(report);
        User targetAuthor = resolveTargetAuthor(report);
        return new AdminReportListItemResponse(
                report.getId(),
                report.getTargetType(),
                report.getTargetId(),
                targetTitle,
                targetContext,
                targetStatus,
                targetAuthor == null ? "—" : PublishedDocumentResponse.displayName(targetAuthor),
                targetAuthor == null ? "—" : targetAuthor.getEmail(),
                PublishedDocumentResponse.displayName(report.getReporter()),
                report.getReporter().getEmail(),
                report.getReason(),
                report.getDescription(),
                report.getStatus(),
                report.getResolutionAction(),
                report.getResolutionNote(),
                report.getReviewedBy() == null ? null : PublishedDocumentResponse.displayName(report.getReviewedBy()),
                report.getReviewedAt(),
                report.getCreatedAt(),
                openReportCount
        );
    }

    static String resolveTargetTitle(ContentReport report) {
        return switch (report.getTargetType()) {
            case DOCUMENT -> {
                DocumentVersion version = report.getDocumentVersion();
                Document doc = report.getDocument();
                String title = version != null ? version.getTitle() : (doc == null ? null : doc.getTitle());
                yield StringUtils.hasText(title) ? title : "Tài liệu #" + report.getTargetId();
            }
            case POST -> {
                PostVersion version = report.getPostVersion();
                if (version == null && report.getPost() != null) {
                    version = report.getPost().getPublishedVersion() != null
                            ? report.getPost().getPublishedVersion()
                            : report.getPost().getLatestVersion();
                }
                String content = version == null ? null : version.getContent();
                yield StringUtils.hasText(content) ? truncate(content.trim(), 140) : "Bài viết có tệp đính kèm";
            }
            case COMMENT -> {
                DocumentComment comment = report.getComment();
                String body = comment == null ? null : comment.getBody();
                yield StringUtils.hasText(body) ? truncate(body.trim(), 140) : "Bình luận #" + report.getTargetId();
            }
            case POST_COMMENT -> {
                PostComment pc = report.getPostComment();
                String content = pc == null ? null : pc.getContent();
                yield StringUtils.hasText(content) ? truncate(content.trim(), 140) : "Bình luận bài viết #" + report.getTargetId();
            }
            case QUIZ -> {
                Quiz quiz = report.getQuiz();
                String title = quiz == null ? null : quiz.getTitle();
                yield StringUtils.hasText(title) ? title : "Bộ quiz #" + report.getTargetId();
            }
        };
    }

    static String resolveTargetContext(ContentReport report) {
        return switch (report.getTargetType()) {
            case DOCUMENT -> {
                DocumentVersion version = report.getDocumentVersion();
                if (version == null && report.getDocument() != null) {
                    version = report.getDocument().getPublishedVersion() != null
                            ? report.getDocument().getPublishedVersion()
                            : report.getDocument().getLatestVersion();
                }
                if (version != null && version.getSubject() != null) {
                    yield version.getSubject().getCode() + " · " + version.getSubject().getName();
                }
                yield "Tài liệu học tập";
            }
            case POST -> "Bài viết bảng tin";
            case COMMENT -> {
                Document doc = report.getComment() != null ? report.getComment().getDocument() : report.getDocument();
                if (doc != null && StringUtils.hasText(doc.getTitle())) {
                    yield "Bình luận tại: " + truncate(doc.getTitle(), 80);
                }
                yield "Bình luận tài liệu";
            }
            case POST_COMMENT -> "Bình luận bài viết";
            case QUIZ -> {
                Quiz quiz = report.getQuiz();
                if (quiz != null && quiz.getSubject() != null) {
                    yield quiz.getSubject().getCode() + " · " + quiz.getSubject().getName();
                }
                yield "Trắc nghiệm ôn tập";
            }
        };
    }

    static String resolveTargetStatus(ContentReport report) {
        return switch (report.getTargetType()) {
            case DOCUMENT -> report.getDocument() == null ? "UNKNOWN" : report.getDocument().getStatus().name();
            case POST -> report.getPost() == null ? "UNKNOWN" : report.getPost().getStatus().name();
            case COMMENT -> report.getComment() == null ? "UNKNOWN" : (report.getComment().isHidden() ? "HIDDEN" : "VISIBLE");
            case POST_COMMENT -> report.getPostComment() == null ? "UNKNOWN" : (report.getPostComment().isHidden() ? "HIDDEN" : "VISIBLE");
            case QUIZ -> report.getQuiz() == null ? "UNKNOWN" : report.getQuiz().getStatus().name();
        };
    }

    static User resolveTargetAuthor(ContentReport report) {
        return switch (report.getTargetType()) {
            case DOCUMENT -> report.getDocument() == null ? null : report.getDocument().getUploader();
            case POST -> report.getPost() == null ? null : report.getPost().getAuthor();
            case COMMENT -> report.getComment() == null ? null : report.getComment().getAuthor();
            case POST_COMMENT -> report.getPostComment() == null ? null : report.getPostComment().getAuthor();
            case QUIZ -> report.getQuiz() == null ? null : report.getQuiz().getCreator();
        };
    }

    private static String truncate(String text, int max) {
        if (text.length() <= max) {
            return text;
        }
        return text.substring(0, max - 1) + "…";
    }
}
