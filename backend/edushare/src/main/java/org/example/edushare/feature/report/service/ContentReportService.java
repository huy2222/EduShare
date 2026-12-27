package org.example.edushare.feature.report.service;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentComment;
import org.example.edushare.feature.document.entity.DocumentModeration;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.ModerationAction;
import org.example.edushare.feature.document.repository.DocumentCommentRepository;
import org.example.edushare.feature.document.repository.DocumentModerationRepository;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.service.DocumentPreviewService;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostComment;
import org.example.edushare.feature.post.entity.PostModeration;
import org.example.edushare.feature.post.entity.PostModerationAction;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostCommentRepository;
import org.example.edushare.feature.post.repository.PostModerationRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.quiz.entity.Quiz;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.example.edushare.feature.quiz.repository.QuizRepository;
import org.example.edushare.feature.quiz.service.QuizSupport;
import org.example.edushare.feature.report.dto.request.CreateReportRequest;
import org.example.edushare.feature.report.dto.request.ResolveReportRequest;
import org.example.edushare.feature.report.dto.response.AdminReportDetailResponse;
import org.example.edushare.feature.report.dto.response.AdminReportListItemResponse;
import org.example.edushare.feature.report.dto.response.AdminReportPageResponse;
import org.example.edushare.feature.report.dto.response.AdminReportStatsResponse;
import org.example.edushare.feature.report.dto.response.ReportSubmissionResponse;
import org.example.edushare.feature.report.entity.ContentReport;
import org.example.edushare.feature.report.entity.ReportReason;
import org.example.edushare.feature.report.entity.ReportResolutionAction;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;
import org.example.edushare.feature.report.repository.ContentReportRepository;
import org.example.edushare.feature.notification.service.NotificationService;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.validation.annotation.Validated;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Validated
@RequiredArgsConstructor
public class ContentReportService {

    public record PreviewFile(String fileName, byte[] bytes) {
    }

    private final ContentReportRepository reportRepository;
    private final DocumentRepository documentRepository;
    private final DocumentModerationRepository documentModerationRepository;
    private final PostRepository postRepository;
    private final PostModerationRepository postModerationRepository;
    private final DocumentCommentRepository commentRepository;
    private final PostCommentRepository postCommentRepository;
    private final QuizRepository quizRepository;
    private final QuizSupport quizSupport;
    private final UserRepository userRepository;
    private final DocumentPreviewService documentPreviewService;
    private final R2StorageService storageService;
    private final NotificationService notificationService;
    private final org.example.edushare.feature.admin.service.AdminAuthorization adminAuthorization;

    @Transactional
    public ReportSubmissionResponse createReport(@Valid CreateReportRequest request) {
        User reporter = currentUser();
        String targetId = request.targetId().trim();
        String description = trimToNull(request.description());

        if (request.reason() == ReportReason.OTHER && description == null) {
            throw new AppException(ErrorCode.REPORT_DESCRIPTION_REQUIRED);
        }

        if (reportRepository.existsByReporterIdAndTargetTypeAndTargetIdAndStatusIn(
                reporter.getId(), request.targetType(), targetId, ReportStatus.OPEN_STATUSES)) {
            throw new AppException(ErrorCode.REPORT_ALREADY_EXISTS);
        }

        ContentReport.ContentReportBuilder builder = ContentReport.builder()
                .targetType(request.targetType())
                .targetId(targetId)
                .reporter(reporter)
                .reason(request.reason())
                .description(description)
                .status(ReportStatus.PENDING);

        switch (request.targetType()) {
            case DOCUMENT -> {
                Document document = documentRepository.findDetailedById(targetId)
                        .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
                if (document.getStatus() != DocumentStatus.PUBLISHED || document.getPublishedVersion() == null) {
                    throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
                }
                if (document.getUploader().getId().equals(reporter.getId())) {
                    throw new AppException(ErrorCode.REPORT_SELF_FORBIDDEN);
                }
                builder.document(document);
                builder.documentVersion(document.getPublishedVersion());
            }
            case POST -> {
                Post post = postRepository.findDetailedById(targetId)
                        .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
                if (post.getStatus() != PostStatus.PUBLISHED
                        || (post.getVisibility() != PostVisibility.PUBLIC && post.getVisibility() != PostVisibility.FRIENDS)) {
                    throw new AppException(ErrorCode.POST_NOT_FOUND);
                }
                if (post.getAuthor().getId().equals(reporter.getId())) {
                    throw new AppException(ErrorCode.REPORT_SELF_FORBIDDEN);
                }
                builder.post(post);
                builder.postVersion(post.getPublishedVersion() != null ? post.getPublishedVersion() : post.getLatestVersion());
            }
            case COMMENT -> {
                DocumentComment comment = commentRepository.findDetailedById(targetId)
                        .orElseThrow(() -> new AppException(ErrorCode.COMMENT_NOT_FOUND));
                if (comment.isHidden() || comment.getDocument() == null
                        || comment.getDocument().getStatus() != DocumentStatus.PUBLISHED) {
                    throw new AppException(ErrorCode.COMMENT_NOT_FOUND);
                }
                if (comment.getAuthor().getId().equals(reporter.getId())) {
                    throw new AppException(ErrorCode.REPORT_SELF_FORBIDDEN);
                }
                builder.comment(comment);
                builder.document(comment.getDocument());
            }
            case POST_COMMENT -> {
                PostComment postComment = postCommentRepository.findDetailedById(targetId)
                        .orElseThrow(() -> new AppException(ErrorCode.POST_COMMENT_NOT_FOUND));
                if (postComment.isHidden() || postComment.isDeleted() || postComment.getPost() == null
                        || postComment.getPost().getStatus() != PostStatus.PUBLISHED) {
                    throw new AppException(ErrorCode.POST_COMMENT_NOT_FOUND);
                }
                if (postComment.getAuthor().getId().equals(reporter.getId())) {
                    throw new AppException(ErrorCode.REPORT_SELF_FORBIDDEN);
                }
                builder.postComment(postComment);
                builder.post(postComment.getPost());
            }
            case QUIZ -> {
                Quiz quiz = quizRepository.findDetailedById(targetId, QuizStatus.DELETED)
                        .orElseThrow(() -> new AppException(ErrorCode.QUIZ_NOT_FOUND));
                if (quiz.getStatus() != QuizStatus.PUBLISHED || quiz.getVisibility() != QuizVisibility.PUBLIC) {
                    throw new AppException(ErrorCode.QUIZ_NOT_FOUND);
                }
                if (quiz.getCreator().getId().equals(reporter.getId())) {
                    throw new AppException(ErrorCode.REPORT_SELF_FORBIDDEN);
                }
                builder.quiz(quiz);
            }
        }

        ContentReport saved = reportRepository.save(builder.build());
        notificationService.notifyReportCreated(saved);
        return ReportSubmissionResponse.from(saved);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE')")
    public AdminReportPageResponse list(
            String search,
            ReportStatus status,
            ReportTargetType targetType,
            ReportReason reason,
            int page,
            int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt", "id"));

        Page<ContentReport> result = reportRepository.searchForAdministration(
                trimToNull(search), status, targetType, reason, pageable);
        if (result.isEmpty()) {
            return AdminReportPageResponse.from(result.map(item -> AdminReportListItemResponse.from(item, 0L)));
        }

        List<String> targetIds = result.getContent().stream()
                .map(ContentReport::getTargetId)
                .distinct()
                .toList();
        Map<String, Long> openCounts = new HashMap<>();
        reportRepository.countOpenByTargetIds(targetIds, ReportStatus.OPEN_STATUSES)
                .forEach(row -> openCounts.put(row.getTargetType() + ":" + row.getTargetId(), row.getTotal()));

        return AdminReportPageResponse.from(result.map(report -> AdminReportListItemResponse.from(
                report,
                openCounts.getOrDefault(report.getTargetType() + ":" + report.getTargetId(), 0L)
        )));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE')")
    public AdminReportStatsResponse stats() {
        return new AdminReportStatsResponse(
                reportRepository.countByStatus(ReportStatus.PENDING),
                reportRepository.countByStatus(ReportStatus.IN_REVIEW),
                reportRepository.countByStatus(ReportStatus.RESOLVED),
                reportRepository.countByStatus(ReportStatus.DISMISSED),
                reportRepository.count(),
                reportRepository.countByTargetType(ReportTargetType.DOCUMENT),
                reportRepository.countByTargetType(ReportTargetType.POST),
                reportRepository.countByTargetType(ReportTargetType.COMMENT),
                reportRepository.countByTargetType(ReportTargetType.POST_COMMENT),
                reportRepository.countByTargetType(ReportTargetType.QUIZ)
        );
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE')")
    public List<AdminReportListItemResponse> reportsForDocument(String documentId) {
        if (!documentRepository.existsById(documentId)) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        return reportRepository.findAllByTargetTypeAndTargetIdOrderByCreatedAtDesc(
                        ReportTargetType.DOCUMENT, documentId).stream()
                .map(report -> AdminReportListItemResponse.from(report, 0)).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE')")
    public long reportCountForDocument(String documentId) {
        if (!documentRepository.existsById(documentId)) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        return reportRepository.countByTargetTypeAndTargetId(ReportTargetType.DOCUMENT, documentId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE')")
    public List<AdminReportListItemResponse> reportsForPost(String postId) {
        if (!postRepository.existsById(postId)) throw new AppException(ErrorCode.POST_NOT_FOUND);
        return reportRepository.findAllByTargetTypeAndTargetIdOrderByCreatedAtDesc(
                ReportTargetType.POST, postId).stream()
                .map(report -> AdminReportListItemResponse.from(report, 0)).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE')")
    public long reportCountForPost(String postId) {
        if (!postRepository.existsById(postId)) throw new AppException(ErrorCode.POST_NOT_FOUND);
        return reportRepository.countByTargetTypeAndTargetId(ReportTargetType.POST, postId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE')")
    public AdminReportDetailResponse detail(String reportId) {
        return buildDetail(findDetailedReport(reportId));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('REPORT_VIEW', 'REPORT_REVIEW', 'REPORT_RESOLVE')")
    public PreviewFile previewDocument(String reportId) {
        ContentReport report = findDetailedReport(reportId);
        if (report.getTargetType() != ReportTargetType.DOCUMENT || report.getDocument() == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        Document document = report.getDocument();
        DocumentVersion version = report.getDocumentVersion() != null
                ? report.getDocumentVersion()
                : (document.getPublishedVersion() != null ? document.getPublishedVersion() : document.getLatestVersion());
        String previewKey = version != null
                ? documentPreviewService.resolvePreviewObjectKey(version)
                : documentPreviewService.resolvePreviewObjectKey(document);
        if (previewKey == null) {
            return null;
        }
        String fileName = version != null ? version.getFileName() : document.getFileName();
        byte[] bytes = storageService.getObjectBytes(previewKey).asByteArray();
        return new PreviewFile(fileName, bytes);
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.has('REPORT_REVIEW', 'REPORT_RESOLVE')")
    public AdminReportDetailResponse startReview(String reportId) {
        ContentReport report = findDetailedReport(reportId);
        if (!report.getStatus().isOpen()) {
            throw new AppException(ErrorCode.REPORT_ALREADY_PROCESSED);
        }
        if (report.getStatus() == ReportStatus.PENDING) {
            report.setStatus(ReportStatus.IN_REVIEW);
            report.setReviewedBy(currentUser());
            report.setReviewedAt(LocalDateTime.now());
            reportRepository.save(report);
        }
        return buildDetail(report);
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.has('REPORT_RESOLVE')")
    public AdminReportDetailResponse resolve(String reportId, @Valid ResolveReportRequest request) {
        ContentReport report = findDetailedReport(reportId);
        if (!report.getStatus().isOpen()) {
            throw new AppException(ErrorCode.REPORT_ALREADY_PROCESSED);
        }

        String note = trimToNull(request.resolutionNote());
        if (note == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }

        User moderator = currentUser();
        LocalDateTime now = LocalDateTime.now();

        report.setReviewedBy(moderator);
        report.setReviewedAt(now);
        report.setResolutionAction(request.action());
        report.setResolutionNote(note);

        if (request.action() == ReportResolutionAction.DISMISS) {
            report.setStatus(ReportStatus.DISMISSED);
            reportRepository.save(report);
            return buildDetail(report);
        }

        report.setStatus(ReportStatus.RESOLVED);
        hideReportedTarget(report, moderator, note);
        reportRepository.save(report);

        if (!Boolean.FALSE.equals(request.closeOtherOpenReports())) {
            List<ContentReport> others = reportRepository.findAllByTargetTypeAndTargetIdAndStatusInOrderByCreatedAtDesc(
                    report.getTargetType(), report.getTargetId(), ReportStatus.OPEN_STATUSES);
            for (ContentReport other : others) {
                if (other.getId().equals(report.getId())) {
                    continue;
                }
                other.setStatus(ReportStatus.RESOLVED);
                other.setResolutionAction(ReportResolutionAction.HIDE_TARGET);
                other.setResolutionNote(note);
                other.setReviewedBy(moderator);
                other.setReviewedAt(now);
                reportRepository.save(other);
            }
        }

        return buildDetail(report);
    }

    private void hideReportedTarget(ContentReport report, User moderator, String note) {
        switch (report.getTargetType()) {
            case DOCUMENT -> {
                Document document = report.getDocument();
                if (document == null) {
                    throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
                }
                if (document.getStatus() != DocumentStatus.HIDDEN && document.getStatus() != DocumentStatus.DELETED) {
                    document.setStatus(DocumentStatus.HIDDEN);
                    documentRepository.save(document);
                    DocumentVersion version = report.getDocumentVersion() != null
                            ? report.getDocumentVersion()
                            : (document.getPublishedVersion() != null
                            ? document.getPublishedVersion()
                            : document.getLatestVersion());
                    documentModerationRepository.save(DocumentModeration.builder()
                            .document(document)
                            .version(version)
                            .moderator(moderator)
                            .action(ModerationAction.HIDDEN)
                            .reason(note)
                            .build());
                    notificationService.notifyDocumentVisibility(document, true, note);
                }
            }
            case POST -> {
                Post post = report.getPost();
                if (post == null) {
                    throw new AppException(ErrorCode.POST_NOT_FOUND);
                }
                if (post.getStatus() != PostStatus.HIDDEN && post.getStatus() != PostStatus.DELETED) {
                    post.setStatus(PostStatus.HIDDEN);
                    postRepository.save(post);
                    PostVersion version = report.getPostVersion() != null
                            ? report.getPostVersion()
                            : (post.getPublishedVersion() != null
                            ? post.getPublishedVersion()
                            : post.getLatestVersion());
                    postModerationRepository.save(PostModeration.builder()
                            .post(post)
                            .version(version)
                            .moderator(moderator)
                            .action(PostModerationAction.HIDDEN)
                            .reason(note)
                            .build());
                    notificationService.notifyPostVisibility(post, true, note);
                }
            }
            case COMMENT -> {
                DocumentComment comment = report.getComment();
                if (comment == null) {
                    throw new AppException(ErrorCode.COMMENT_NOT_FOUND);
                }
                if (!comment.isHidden()) {
                    comment.hide(moderator, note);
                    commentRepository.save(comment);
                    String docId = comment.getDocument() == null ? null : comment.getDocument().getId();
                    notificationService.notifyCommentVisibility(comment.getAuthor(), true, "DOCUMENT", docId, note);
                }
            }
            case POST_COMMENT -> {
                PostComment postComment = report.getPostComment();
                if (postComment == null) {
                    throw new AppException(ErrorCode.POST_COMMENT_NOT_FOUND);
                }
                if (!postComment.isHidden()) {
                    postComment.hide(moderator, note);
                    postCommentRepository.saveAndFlush(postComment);
                    Post post = postComment.getPost();
                    if (post != null) {
                        post.setCommentCount(postCommentRepository
                                .countReachableVisibleComments(post.getId()));
                        postRepository.save(post);
                    }
                    String postId = post == null ? null : post.getId();
                    notificationService.notifyCommentVisibility(postComment.getAuthor(), true, "POST", postId, note);
                }
            }
            case QUIZ -> {
                Quiz quiz = report.getQuiz();
                if (quiz == null) {
                    throw new AppException(ErrorCode.QUIZ_NOT_FOUND);
                }
                if (quiz.getStatus() != QuizStatus.HIDDEN && quiz.getStatus() != QuizStatus.DELETED) {
                    quiz.hide(moderator, note);
                    quizRepository.save(quiz);
                    notificationService.notifyQuizVisibility(quiz, true, note);
                }
            }
        }
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.has('REPORT_RESOLVE', 'DOCUMENT_HIDE', 'POST_HIDE', 'QUIZ_HIDE', 'COMMENT_MODERATE')")
    public AdminReportDetailResponse restoreTarget(String reportId, String rawReason) {
        ContentReport report = findDetailedReport(reportId);
        if (!adminAuthorization.canRestoreReportTarget(report.getTargetType())) {
            throw new org.springframework.security.access.AccessDeniedException("Thiếu quyền khôi phục loại nội dung này.");
        }
        String reason = trimToNull(rawReason);
        if (reason == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        User moderator = currentUser();
        switch (report.getTargetType()) {
            case DOCUMENT -> {
                Document document = report.getDocument();
                if (document == null || document.getStatus() != DocumentStatus.HIDDEN || document.getPublishedVersion() == null) {
                    throw new AppException(ErrorCode.INVALID_REQUEST);
                }
                document.setStatus(DocumentStatus.PUBLISHED);
                documentRepository.save(document);
                documentModerationRepository.save(DocumentModeration.builder()
                        .document(document)
                        .version(document.getPublishedVersion())
                        .moderator(moderator)
                        .action(ModerationAction.RESTORED)
                        .reason(reason)
                        .build());
                notificationService.notifyDocumentVisibility(document, false, reason);
            }
            case POST -> {
                Post post = report.getPost();
                if (post == null || post.getStatus() != PostStatus.HIDDEN || post.getPublishedVersion() == null) {
                    throw new AppException(ErrorCode.INVALID_REQUEST);
                }
                post.setStatus(PostStatus.PUBLISHED);
                postRepository.save(post);
                postModerationRepository.save(PostModeration.builder()
                        .post(post)
                        .version(post.getPublishedVersion())
                        .moderator(moderator)
                        .action(PostModerationAction.RESTORED)
                        .reason(reason)
                        .build());
                notificationService.notifyPostVisibility(post, false, reason);
            }
            case COMMENT -> {
                DocumentComment comment = report.getComment();
                if (comment == null || !comment.isHidden()) {
                    throw new AppException(ErrorCode.INVALID_REQUEST);
                }
                comment.restore();
                commentRepository.save(comment);
                String docId = comment.getDocument() == null ? null : comment.getDocument().getId();
                notificationService.notifyCommentVisibility(comment.getAuthor(), false, "DOCUMENT", docId, reason);
            }
            case POST_COMMENT -> {
                PostComment postComment = report.getPostComment();
                if (postComment == null || !postComment.isHidden() || postComment.isDeleted()) {
                    throw new AppException(ErrorCode.INVALID_REQUEST);
                }
                postComment.restore();
                postCommentRepository.saveAndFlush(postComment);
                Post post = postComment.getPost();
                if (post != null) {
                    post.setCommentCount(postCommentRepository.countReachableVisibleComments(post.getId()));
                    postRepository.save(post);
                }
                String postId = post == null ? null : post.getId();
                notificationService.notifyCommentVisibility(postComment.getAuthor(), false, "POST", postId, reason);
            }
            case QUIZ -> {
                Quiz quiz = report.getQuiz();
                if (quiz == null || quiz.getStatus() != QuizStatus.HIDDEN) {
                    throw new AppException(ErrorCode.INVALID_REQUEST);
                }
                quiz.restore();
                quizRepository.save(quiz);
                notificationService.notifyQuizVisibility(quiz, false, reason);
            }
        }
        return buildDetail(report);
    }

    private AdminReportDetailResponse buildDetail(ContentReport report) {
        List<ContentReport> openForTarget = reportRepository.findAllByTargetTypeAndTargetIdAndStatusInOrderByCreatedAtDesc(
                report.getTargetType(), report.getTargetId(), ReportStatus.OPEN_STATUSES);
        List<ContentReport> related = openForTarget.stream()
                .filter(item -> !item.getId().equals(report.getId()))
                .toList();
        List<QuizSupport.QuestionWithOptions> quizQuestions =
                report.getTargetType() == ReportTargetType.QUIZ && report.getQuiz() != null
                        ? quizSupport.loadQuestionsWithOptions(report.getQuiz().getId())
                        : List.of();
        return AdminReportDetailResponse.from(report, related, openForTarget.size(), quizQuestions);
    }

    private ContentReport findDetailedReport(String reportId) {
        return reportRepository.findDetailedById(reportId)
                .orElseThrow(() -> new AppException(ErrorCode.REPORT_NOT_FOUND));
    }

    private User currentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }

    private String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
