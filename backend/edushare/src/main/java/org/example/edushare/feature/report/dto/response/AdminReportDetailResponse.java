package org.example.edushare.feature.report.dto.response;

import org.example.edushare.feature.document.dto.response.PublishedDocumentResponse;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentComment;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.post.PostImageUrls;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostComment;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.quiz.QuizImageUrls;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizQuestion;
import org.example.edushare.feature.quiz.service.QuizSupport;
import org.example.edushare.feature.report.entity.ContentReport;
import org.example.edushare.feature.report.entity.ReportReason;
import org.example.edushare.feature.report.entity.ReportResolutionAction;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;
import org.example.edushare.feature.user.entity.User;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;

public record AdminReportDetailResponse(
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
        long openReportCount,
        DocumentSnapshot document,
        PostSnapshot post,
        CommentSnapshot comment,
        PostCommentSnapshot postComment,
        QuizSnapshot quiz,
        List<RelatedReportItem> relatedOpenReports
) {
    public record DocumentSnapshot(
            String id,
            String title,
            String description,
            String fileName,
            String fileType,
            Long fileSize,
            String subjectCode,
            String subjectName,
            String facultyName,
            String majorName,
            String status,
            PreviewStatus previewStatus,
            String previewError,
            boolean previewAvailable
    ) {
    }

    public record PostImageItem(String id, String imageUrl, Integer displayOrder) {
    }

    public record PostDocItem(
            String id,
            String title,
            String fileName,
            String fileType,
            String status
    ) {
    }

    public record PostSnapshot(
            String id,
            String content,
            String visibility,
            String status,
            LocalDateTime createdAt,
            List<PostImageItem> images,
            List<PostDocItem> documents
    ) {
    }

    public record CommentSnapshot(
            String id,
            String body,
            LocalDateTime createdAt,
            boolean hidden,
            String hiddenReason,
            String parentId,
            String parentBody,
            String parentAuthorName,
            String documentId,
            String documentTitle,
            String subjectCode
    ) {
    }

    public record PostCommentSnapshot(
            String id,
            String content,
            LocalDateTime createdAt,
            boolean hidden,
            String hiddenReason,
            String parentId,
            String parentContent,
            String parentAuthorName,
            String postId,
            String postContent
    ) {
    }

    public record QuizOptionSnapshot(String id, String content, boolean correct) {
    }

    public record QuizQuestionSnapshot(
            String id,
            int orderIndex,
            String questionType,
            String content,
            String explanation,
            String imageUrl,
            String imageAlt,
            int points,
            List<QuizOptionSnapshot> options
    ) {
    }

    public record QuizSnapshot(
            String id,
            String title,
            String description,
            String subjectCode,
            String subjectName,
            String facultyName,
            String difficulty,
            String visibility,
            String status,
            int questionCount,
            long attemptCount,
            String hiddenReason,
            LocalDateTime createdAt,
            List<QuizQuestionSnapshot> questions
    ) {
    }

    public record RelatedReportItem(
            String id,
            String reporterName,
            String reporterEmail,
            ReportReason reason,
            String description,
            ReportStatus status,
            LocalDateTime createdAt
    ) {
    }

    public static AdminReportDetailResponse from(
            ContentReport report,
            List<ContentReport> relatedOpenReports,
            long openReportCount
    ) {
        return from(report, relatedOpenReports, openReportCount, List.of());
    }

    public static AdminReportDetailResponse from(
            ContentReport report,
            List<ContentReport> relatedOpenReports,
            long openReportCount,
            List<QuizSupport.QuestionWithOptions> quizQuestions
    ) {
        User targetAuthor = AdminReportListItemResponse.resolveTargetAuthor(report);
        DocumentSnapshot docSnapshot = report.getTargetType() == ReportTargetType.DOCUMENT
                ? toDocumentSnapshot(report.getDocument(), report.getDocumentVersion())
                : null;
        PostSnapshot postSnapshot = report.getTargetType() == ReportTargetType.POST
                ? toPostSnapshot(report.getPost(), report.getPostVersion())
                : null;
        CommentSnapshot commentSnapshot = report.getTargetType() == ReportTargetType.COMMENT
                ? toCommentSnapshot(report.getComment())
                : null;
        PostCommentSnapshot postCommentSnapshot = report.getTargetType() == ReportTargetType.POST_COMMENT
                ? toPostCommentSnapshot(report.getPostComment())
                : null;
        QuizSnapshot quizSnapshot = report.getTargetType() == ReportTargetType.QUIZ
                ? toQuizSnapshot(report.getQuiz(), quizQuestions)
                : null;

        return new AdminReportDetailResponse(
                report.getId(),
                report.getTargetType(),
                report.getTargetId(),
                AdminReportListItemResponse.resolveTargetTitle(report),
                AdminReportListItemResponse.resolveTargetContext(report),
                AdminReportListItemResponse.resolveTargetStatus(report),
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
                openReportCount,
                docSnapshot,
                postSnapshot,
                commentSnapshot,
                postCommentSnapshot,
                quizSnapshot,
                relatedOpenReports.stream()
                        .map(item -> new RelatedReportItem(
                                item.getId(),
                                PublishedDocumentResponse.displayName(item.getReporter()),
                                item.getReporter().getEmail(),
                                item.getReason(),
                                item.getDescription(),
                                item.getStatus(),
                                item.getCreatedAt()
                        ))
                        .toList()
        );
    }

    private static DocumentSnapshot toDocumentSnapshot(Document doc, DocumentVersion reportVersion) {
        if (doc == null) {
            return null;
        }
        DocumentVersion version = reportVersion != null
                ? reportVersion
                : (doc.getPublishedVersion() != null ? doc.getPublishedVersion() : doc.getLatestVersion());
        var subject = version != null ? version.getSubject() : doc.getSubject();
        var faculty = subject != null ? subject.getFaculty() : null;
        String majorName = subject != null && subject.getMajors() != null && !subject.getMajors().isEmpty()
                ? subject.getMajors().iterator().next().getName()
                : null;
        FileType fileType = version != null ? version.getFileType() : doc.getFileType();
        PreviewStatus previewStatus = version != null ? version.getPreviewStatus() : doc.getPreviewStatus();
        String previewFileUrl = version != null ? version.getPreviewFileUrl() : doc.getPreviewFileUrl();
        boolean previewAvailable = fileType == FileType.PDF
                || (previewStatus == PreviewStatus.AVAILABLE && previewFileUrl != null);

        return new DocumentSnapshot(
                doc.getId(),
                version != null ? version.getTitle() : doc.getTitle(),
                version != null ? version.getDescription() : doc.getDescription(),
                version != null ? version.getFileName() : doc.getFileName(),
                fileType == null ? null : fileType.name(),
                version != null ? version.getFileSize() : doc.getFileSize(),
                subject == null ? null : subject.getCode(),
                subject == null ? null : subject.getName(),
                faculty == null ? null : faculty.getName(),
                majorName,
                doc.getStatus().name(),
                previewStatus,
                version != null ? version.getPreviewError() : doc.getPreviewError(),
                previewAvailable
        );
    }

    private static PostSnapshot toPostSnapshot(Post post, PostVersion reportVersion) {
        if (post == null) {
            return null;
        }
        PostVersion version = reportVersion != null
                ? reportVersion
                : (post.getPublishedVersion() != null ? post.getPublishedVersion() : post.getLatestVersion());
        List<PostImageItem> images = version == null ? List.of() : version.getImages().stream()
                .sorted(Comparator.comparingInt(img -> img.getDisplayOrder() == null ? 0 : img.getDisplayOrder()))
                .map(img -> new PostImageItem(img.getId(), PostImageUrls.normalize(img.getImageUrl()), img.getDisplayOrder()))
                .toList();
        List<PostDocItem> docs = version == null ? List.of() : version.getDocuments().stream()
                .sorted(Comparator.comparingInt(link -> link.getDisplayOrder() == null ? 0 : link.getDisplayOrder()))
                .map(link -> {
                    Document attached = link.getDocument();
                    return new PostDocItem(
                            attached.getId(),
                            attached.getTitle(),
                            attached.getFileName(),
                            attached.getFileType() == null ? null : attached.getFileType().name(),
                            attached.getStatus().name()
                    );
                })
                .toList();
        return new PostSnapshot(
                post.getId(),
                version == null ? null : version.getContent(),
                post.getVisibility().name(),
                post.getStatus().name(),
                post.getPublishedAt() != null ? post.getPublishedAt() : post.getCreatedAt(),
                images,
                docs
        );
    }

    private static CommentSnapshot toCommentSnapshot(DocumentComment comment) {
        if (comment == null) {
            return null;
        }
        Document doc = comment.getDocument();
        DocumentComment parent = comment.getParent();
        var subject = doc == null ? null : doc.getSubject();
        return new CommentSnapshot(
                comment.getId(),
                comment.getBody(),
                comment.getCreatedAt(),
                comment.isHidden(),
                comment.getHiddenReason(),
                parent == null ? null : parent.getId(),
                parent == null ? null : parent.getBody(),
                parent == null ? null : PublishedDocumentResponse.displayName(parent.getAuthor()),
                doc == null ? null : doc.getId(),
                doc == null ? null : doc.getTitle(),
                subject == null ? null : subject.getCode()
        );
    }

    private static PostCommentSnapshot toPostCommentSnapshot(PostComment comment) {
        if (comment == null) {
            return null;
        }
        Post post = comment.getPost();
        PostVersion version = post == null ? null
                : (post.getPublishedVersion() != null ? post.getPublishedVersion() : post.getLatestVersion());
        PostComment parent = comment.getParent();
        return new PostCommentSnapshot(
                comment.getId(),
                comment.getContent(),
                comment.getCreatedAt(),
                comment.isHidden(),
                comment.getHiddenReason(),
                parent == null ? null : parent.getId(),
                parent == null ? null : parent.getContent(),
                parent == null ? null : PublishedDocumentResponse.displayName(parent.getAuthor()),
                post == null ? null : post.getId(),
                version == null ? null : version.getContent()
        );
    }

    private static QuizSnapshot toQuizSnapshot(Quiz quiz, List<QuizSupport.QuestionWithOptions> quizQuestions) {
        if (quiz == null) {
            return null;
        }
        var subject = quiz.getSubject();
        var faculty = subject != null ? subject.getFaculty() : null;
        List<QuizQuestionSnapshot> questions = (quizQuestions == null ? List.<QuizSupport.QuestionWithOptions>of() : quizQuestions)
                .stream()
                .map(entry -> {
                    QuizQuestion q = entry.question();
                    String uploadId = q.getImageUpload() != null ? q.getImageUpload().getId() : null;
                    List<QuizOptionSnapshot> opts = entry.options().stream()
                            .map(opt -> new QuizOptionSnapshot(opt.getId(), opt.getContent(), opt.isCorrect()))
                            .toList();
                    return new QuizQuestionSnapshot(
                            q.getId(),
                            q.getOrderIndex(),
                            q.getQuestionType().name(),
                            q.getContent(),
                            q.getExplanation(),
                            QuizImageUrls.forUpload(uploadId),
                            q.getImageAlt(),
                            q.getPoints(),
                            opts
                    );
                })
                .toList();

        return new QuizSnapshot(
                quiz.getId(),
                quiz.getTitle(),
                quiz.getDescription(),
                subject == null ? null : subject.getCode(),
                subject == null ? null : subject.getName(),
                faculty == null ? null : faculty.getName(),
                quiz.getDifficulty().name(),
                quiz.getVisibility().name(),
                quiz.getStatus().name(),
                quiz.getQuestionCount(),
                quiz.getAttemptCount(),
                quiz.getHiddenReason(),
                quiz.getCreatedAt(),
                questions
        );
    }
}
