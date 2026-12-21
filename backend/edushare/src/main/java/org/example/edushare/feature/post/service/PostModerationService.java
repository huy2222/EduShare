package org.example.edushare.feature.post.service;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.post.dto.request.PostModerationRequest;
import org.example.edushare.feature.post.PostAttachmentSnapshot;
import org.example.edushare.feature.post.dto.request.PostReviewDecisionRequest;
import org.example.edushare.feature.post.dto.response.PostModerationDetailResponse;
import org.example.edushare.feature.post.dto.response.PostReviewDecisionResponse;
import org.example.edushare.feature.post.dto.response.PostActivityResponse;
import org.example.edushare.feature.post.dto.response.PostModerationPageResponse;
import org.example.edushare.feature.post.dto.response.PostModerationStatsResponse;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostModeration;
import org.example.edushare.feature.post.entity.PostModerationAction;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionDocument;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostReviewDecision;
import org.example.edushare.feature.post.entity.PostReviewEvent;
import org.example.edushare.feature.post.repository.PostModerationRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.post.repository.PostReviewDecisionRepository;
import org.example.edushare.feature.post.repository.PostReviewEventRepository;
import org.example.edushare.feature.post.repository.PostActivityEventRepository;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.dto.response.DocumentModerationResponse;
import org.example.edushare.feature.document.service.DocumentPreviewService;
import org.example.edushare.feature.document.repository.DocumentModerationRepository;
import org.example.edushare.feature.aimoderation.repository.AiModerationReportRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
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
import org.example.edushare.feature.document.service.DocumentModerationService;
import org.example.edushare.feature.notification.service.NotificationService;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Validated
@RequiredArgsConstructor
public class PostModerationService {
    private final PostRepository postRepository;
    private final PostModerationRepository moderationRepository;
    private final UserRepository userRepository;
    private final DocumentModerationService documentModerationService;
    private final PostVersionRepository versionRepository;
    private final PostReviewDecisionRepository decisionRepository;
    private final PostReviewEventRepository eventRepository;
    private final PostActivityEventRepository activityEventRepository;
    private final DocumentModerationRepository documentModerationRepository;
    private final AiModerationReportRepository aiReportRepository;
    private final DocumentPreviewService previewService;
    private final NotificationService notificationService;

    public record AttachmentReview(DocumentModerationResponse document, String previewObjectKey,
                                   String contentObjectKey, String fileName, boolean stale) {}

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public AttachmentReview attachment(String postId, String documentId) {
        Post post = findPost(postId);
        PostVersionDocument link = post.getLatestVersion().getDocuments().stream()
                .filter(item -> item.getDocument().getId().equals(documentId))
                .findFirst().orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
        var version = link.getDocumentVersion();
        if (version == null) throw new AppException(ErrorCode.POST_REVIEW_STALE);
        var latest = link.getDocument().getLatestVersion();
        boolean stale = latest == null || !latest.getId().equals(version.getId())
                || (link.getDocumentSnapshotHash() != null
                    && !link.getDocumentSnapshotHash().equals(PostAttachmentSnapshot.fingerprint(latest)));
        return new AttachmentReview(DocumentModerationResponse.from(link.getDocument()),
                previewService.resolvePreviewObjectKey(version), version.getFileUrl(), version.getFileName(), stale);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public PostModerationPageResponse list(String search, String status, LocalDateTime createdFrom,
                                           int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 50),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        PostStatus postStatus = null;
        PostVersionStatus versionStatus = null;
        String normalizedStatus = trimToNull(status);
        if (normalizedStatus != null) {
            switch (normalizedStatus.toUpperCase()) {
                case "PENDING" -> versionStatus = PostVersionStatus.PENDING;
                case "REJECTED" -> versionStatus = PostVersionStatus.REJECTED;
                case "DRAFT" -> versionStatus = PostVersionStatus.DRAFT;
                case "APPROVED", "PUBLISHED" -> {
                    postStatus = PostStatus.PUBLISHED;
                    versionStatus = PostVersionStatus.APPROVED;
                }
                case "HIDDEN" -> postStatus = PostStatus.HIDDEN;
                case "UNPUBLISHED" -> postStatus = PostStatus.UNPUBLISHED;
                case "ARCHIVED" -> postStatus = PostStatus.ARCHIVED;
                default -> throw new AppException(ErrorCode.INVALID_REQUEST);
            }
        }
        return PostModerationPageResponse.from(postRepository.searchForAdministration(
                trimToNull(search), postStatus, versionStatus, createdFrom,
                PostStatus.DELETED, pageable));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public PostModerationDetailResponse detail(String postId) {
        Post post = findPost(postId);
        return PostModerationDetailResponse.from(post,
                moderationRepository.findAllByPostIdOrderByCreatedAtDesc(postId),
                versionRepository.findAllByPostIdOrderByVersionNumberDesc(postId),
                post.getLatestVersion() == null ? List.of()
                        : decisionRepository.findAllByPostVersionId(post.getLatestVersion().getId()));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public List<PostActivityResponse> history(String postId) {
        Post post = findPost(postId);
        List<PostActivityResponse> history = new ArrayList<>();
        history.add(new PostActivityResponse(postId + ":created", "UPDATE", "CREATED",
                displayName(post.getAuthor()), post.getCreatedAt(), null, "CONTENT", null, "CREATED", null));
        var versions = versionRepository.findAllByPostIdOrderByVersionNumberDesc(postId);
        var activityEvents = activityEventRepository.findAllByPostIdOrderByCreatedAtDesc(postId);
        activityEvents.forEach(item -> history.add(new PostActivityResponse(item.getId(),
                item.getEventType().startsWith("COMMENT_") ? "MANAGEMENT" : "UPDATE",
                item.getEventType(), displayName(item.getActor()), item.getCreatedAt(),
                item.getSummary(), item.getEventType().startsWith("COMMENT_") ? "COMMENT" : "CONTENT",
                item.getPreviousStatus(), item.getNewStatus(), null)));
        var versionsWithUpdateEvents = activityEvents.stream()
                .filter(item -> "UPDATED".equals(item.getEventType()))
                .map(item -> item.getPostVersion().getId()).collect(Collectors.toSet());
        var versionsWithSubmissionEvents = activityEvents.stream()
                .filter(item -> "SUBMITTED".equals(item.getEventType()))
                .map(item -> item.getPostVersion().getId()).collect(Collectors.toSet());
        var seenDocuments = new HashSet<String>();
        for (PostVersion version : versions) {
            if (version.getVersionNumber() != null && version.getVersionNumber() > 1
                    && !versionsWithUpdateEvents.contains(version.getId())) {
                history.add(new PostActivityResponse(version.getId() + ":updated", "UPDATE", "UPDATED",
                        displayName(post.getAuthor()), version.getCreatedAt(), null, "CONTENT", null,
                        version.getStatus().name(), null));
            }
            if (version.getReviewSubmittedAt() != null
                    && !versionsWithSubmissionEvents.contains(version.getId())) {
                history.add(new PostActivityResponse(version.getId() + ":submitted", "UPDATE", "SUBMITTED",
                        displayName(post.getAuthor()), version.getReviewSubmittedAt(), null, "CONTENT",
                        null, PostVersionStatus.PENDING.name(), null));
            }
            aiReportRepository.findByPostVersionIdOrderByCreatedAtDesc(version.getId()).forEach(report ->
                    history.add(new PostActivityResponse(report.getId(), "AI", "AI_ANALYZED", "AI",
                            report.getUpdatedAt(), report.getSummary(), "CONTENT", null,
                            report.getStatus().name(), report.getId())));
            for (PostVersionDocument attachment : version.getDocuments()) {
                var documentVersion = attachment.getDocumentVersion();
                if (documentVersion == null || !seenDocuments.add(documentVersion.getId())) continue;
                String key = "DOCUMENT:" + attachment.getDocument().getId();
                aiReportRepository.findByDocumentVersionIdOrderByCreatedAtDesc(documentVersion.getId())
                        .forEach(report -> history.add(new PostActivityResponse(report.getId(), "AI",
                                "AI_ANALYZED", "AI", report.getUpdatedAt(), report.getSummary(), key,
                                null, report.getStatus().name(), report.getId())));
                documentModerationRepository.findAllByDocumentIdOrderByCreatedAtDesc(attachment.getDocument().getId())
                        .stream().filter(item -> item.getVersion() != null
                                && documentVersion.getId().equals(item.getVersion().getId()))
                        .forEach(item -> history.add(new PostActivityResponse(item.getId(), "MODERATION",
                                "DOCUMENT_" + item.getAction().name(), displayName(item.getModerator()),
                                item.getCreatedAt(), item.getReason(), key, null,
                                item.getAction().name(), null)));
            }
        }
        eventRepository.findAllByPostVersionPostIdOrderByCreatedAtDesc(postId).forEach(item ->
                history.add(new PostActivityResponse(item.getId(), "MODERATION", "DECISION",
                        displayName(item.getReviewer()), item.getCreatedAt(), item.getReason(),
                        item.getTargetKey(), item.getPreviousDecision() == null ? null
                        : item.getPreviousDecision().name(), item.getNewDecision().name(), null)));
        moderationRepository.findAllByPostIdOrderByCreatedAtDesc(postId).forEach(item ->
                history.add(new PostActivityResponse(item.getId(), "MANAGEMENT", item.getAction().name(),
                        displayName(item.getModerator()), item.getCreatedAt(), item.getReason(), "POST",
                        switch (item.getAction()) {
                            case APPROVED, REJECTED -> "PENDING";
                            case HIDDEN -> "PUBLISHED";
                            case RESTORED -> "HIDDEN";
                        },
                        switch (item.getAction()) {
                            case APPROVED, RESTORED -> "PUBLISHED";
                            case REJECTED -> "REJECTED";
                            case HIDDEN -> "HIDDEN";
                        }, null)));
        history.sort(Comparator.comparing(PostActivityResponse::createdAt,
                Comparator.nullsLast(Comparator.reverseOrder())));
        return history;
    }

    private String displayName(User user) {
        if (user == null) return "Hệ thống";
        var profile = user.getProfile();
        return profile == null || !StringUtils.hasText(profile.getFullName())
                ? user.getEmail() : profile.getFullName();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public PostModerationStatsResponse stats() {
        LocalDateTime start = LocalDate.now().atStartOfDay();
        LocalDateTime end = start.plusDays(1);
        return PostModerationStatsResponse.builder()
                .pending(postRepository.countPendingForModeration(PostVersionStatus.PENDING))
                .approved(postRepository.countByStatusAndLatestVersionStatus(
                        PostStatus.PUBLISHED, PostVersionStatus.APPROVED))
                .rejected(postRepository.countByLatestVersionStatus(PostVersionStatus.REJECTED, PostStatus.DELETED))
                .hidden(postRepository.countByStatus(PostStatus.HIDDEN))
                .approvedToday(moderationRepository.countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(PostModerationAction.APPROVED, start, end))
                .rejectedToday(moderationRepository.countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(PostModerationAction.REJECTED, start, end))
                .total(postRepository.countByStatusNot(PostStatus.DELETED))
                .build();
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.postReviewDecision(#request.decision)")
    public PostReviewDecisionResponse reviewDecision(String postId, @Valid PostReviewDecisionRequest request) {
        Post post = postRepository.findForReviewUpdate(postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        PostVersion version = requirePendingVersion(post, request.postVersionId());
        String targetKey = request.targetKey();
        String documentVersionId = null;
        if (!"CONTENT".equals(targetKey)) {
            PostVersionDocument attachment = version.getDocuments().stream()
                    .filter(link -> ("DOCUMENT:" + link.getDocument().getId()).equals(targetKey))
                    .findFirst().orElseThrow(() -> new AppException(ErrorCode.INVALID_REQUEST));
            requireCurrentAttachment(attachment);
            if (reusableApproved(attachment)) {
                throw new AppException(ErrorCode.INVALID_REQUEST);
            }
            if (attachment.getDocument().getStatus() == DocumentStatus.HIDDEN
                    || attachment.getDocument().getStatus() == DocumentStatus.DELETED
                    || attachment.getDocument().getLatestVersion().getStatus() != DocumentVersionStatus.PENDING) {
                throw new AppException(ErrorCode.POST_REVIEW_STALE);
            }
            if (request.decision() == PostReviewDecision.Decision.ACCEPTED
                    && attachment.getDocument().getLatestVersion().getScanStatus() != ScanStatus.CLEAN) {
                throw new AppException(ErrorCode.DOCUMENT_NOT_CLEAN);
            }
            documentVersionId = attachment.getDocumentVersion().getId();
            if (!documentVersionId.equals(request.documentVersionId())) {
                throw new AppException(ErrorCode.POST_REVIEW_STALE);
            }
        } else if (request.documentVersionId() != null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        String reason = trimToNull(request.reason());
        if (request.decision() == PostReviewDecision.Decision.REJECTED && reason == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        User reviewer = currentUser();
        PostReviewDecision decision = decisionRepository
                .findByPostVersionIdAndTargetKey(version.getId(), targetKey)
                .orElseGet(() -> PostReviewDecision.builder()
                        .postVersion(version).targetKey(targetKey).build());
        PostReviewDecision.Decision previous = decision.getDecision();
        decision.setDocumentVersionId(documentVersionId);
        decision.setPostVersionLockVersion(version.getLockVersion());
        decision.setDecision(request.decision());
        decision.setReason(request.decision() == PostReviewDecision.Decision.REJECTED ? reason : null);
        decision.setReviewer(reviewer);
        decisionRepository.saveAndFlush(decision);
        eventRepository.save(PostReviewEvent.builder().postVersion(version).targetKey(targetKey)
                .previousDecision(previous).newDecision(request.decision())
                .reason(decision.getReason()).reviewer(reviewer).build());
        return PostReviewDecisionResponse.from(decision);
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.postAction(#request.action)")
    public void moderate(String postId, @Valid PostModerationRequest request) {
        Post post = postRepository.findForReviewUpdate(postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        PostVersion version = post.getLatestVersion();
        String reason = trimToNull(request.getReason());
        if ((request.getAction() == PostModerationAction.HIDDEN
                || request.getAction() == PostModerationAction.RESTORED) && reason == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        User moderator = currentUser();
        if (request.getAction() == PostModerationAction.HIDDEN) {
            if (post.getStatus() != PostStatus.PUBLISHED) {
                throw new AppException(ErrorCode.INVALID_REQUEST);
            }
            post.setStatus(PostStatus.HIDDEN);
            moderationRepository.save(PostModeration.builder()
                    .post(post)
                    .version(version)
                    .moderator(moderator)
                    .action(PostModerationAction.HIDDEN)
                    .reason(reason)
                    .build());
            notificationService.notifyPostVisibility(post, true, reason);
            return;
        }
        if (request.getAction() == PostModerationAction.RESTORED) {
            if (post.getStatus() != PostStatus.HIDDEN || post.getPublishedVersion() == null
                    || post.getPublishedVersion().getStatus() != PostVersionStatus.APPROVED) {
                throw new AppException(ErrorCode.INVALID_REQUEST);
            }
            post.setStatus(PostStatus.PUBLISHED);
            moderationRepository.save(PostModeration.builder().post(post)
                    .version(post.getPublishedVersion()).moderator(moderator)
                    .action(PostModerationAction.RESTORED).reason(reason).build());
            notificationService.notifyPostVisibility(post, false, reason);
            return;
        }
        requirePendingVersion(post, request.getExpectedVersionId());
        Map<String, PostReviewDecision> decisions = decisionRepository.findAllByPostVersionId(version.getId())
                .stream().filter(item -> version.getLockVersion().equals(item.getPostVersionLockVersion()))
                .collect(Collectors.toMap(PostReviewDecision::getTargetKey, Function.identity()));
        for (PostVersionDocument attachment : version.getDocuments()) requireCurrentAttachment(attachment);
        switch (request.getAction()) {
            case APPROVED -> {
                if (!accepted(decisions.get("CONTENT"))) throw new AppException(ErrorCode.POST_REVIEW_INCOMPLETE);
                for (PostVersionDocument attachment : version.getDocuments()) {
                    if (reusableApproved(attachment)) continue;
                    if (attachment.getDocument().getStatus() == DocumentStatus.HIDDEN
                            || attachment.getDocument().getStatus() == DocumentStatus.DELETED
                            || attachment.getDocument().getLatestVersion().getStatus() != DocumentVersionStatus.PENDING
                            || attachment.getDocument().getLatestVersion().getScanStatus() != ScanStatus.CLEAN
                            || !accepted(decisions.get("DOCUMENT:" + attachment.getDocument().getId()))) {
                        throw new AppException(ErrorCode.POST_REVIEW_INCOMPLETE);
                    }
                }
                for (PostVersionDocument attachment : version.getDocuments()) {
                    if (!reusableApproved(attachment)) {
                        documentModerationService.approveAttachedDocument(attachment.getDocument(), moderator);
                    }
                }
                version.setStatus(PostVersionStatus.APPROVED);
                version.setRejectionReason(null);
                post.setPublishedVersion(version);
                post.setLatestVersion(version);
                post.setStatus(PostStatus.PUBLISHED);
                post.setPublishedAt(LocalDateTime.now());
            }
            case REJECTED -> {
                List<PostReviewDecision> rejected = decisions.values().stream()
                        .filter(item -> item.getDecision() == PostReviewDecision.Decision.REJECTED).toList();
                List<PostVersionDocument> previouslyRejected = version.getDocuments().stream()
                        .filter(link -> link.getDocument().getLatestVersion().getStatus()
                                == DocumentVersionStatus.REJECTED).toList();
                if (rejected.isEmpty() && previouslyRejected.isEmpty()) {
                    throw new AppException(ErrorCode.POST_REVIEW_INCOMPLETE);
                }
                String decisionReasons = rejected.stream().map(item ->
                        ("CONTENT".equals(item.getTargetKey()) ? "Nội dung bài viết" :
                                version.getDocuments().stream()
                                        .filter(link -> ("DOCUMENT:" + link.getDocument().getId())
                                                .equals(item.getTargetKey()))
                                        .map(link -> link.getDocument().getTitle()).findFirst().orElse("Tài liệu"))
                        + ": " + item.getReason()).collect(Collectors.joining("; "));
                String blockedReasons = previouslyRejected.stream()
                        .map(link -> link.getDocument().getTitle() + ": "
                                + (link.getDocument().getLatestVersion().getRejectionReason() == null
                                ? "Tài liệu đã bị từ chối" : link.getDocument().getLatestVersion().getRejectionReason()))
                        .collect(Collectors.joining("; "));
                reason = List.of(decisionReasons, blockedReasons).stream()
                        .filter(StringUtils::hasText).collect(Collectors.joining("; "));
                if (reason.length() > 1000) reason = reason.substring(0, 1000);
                for (PostVersionDocument attachment : version.getDocuments()) {
                    PostReviewDecision decision = decisions.get("DOCUMENT:" + attachment.getDocument().getId());
                    if (decision != null && decision.getDecision() == PostReviewDecision.Decision.REJECTED) {
                        documentModerationService.rejectAttachedDocument(attachment.getDocument(),
                                attachment.getDocumentVersion().getId(), moderator, decision.getReason());
                    }
                }
                version.setStatus(PostVersionStatus.REJECTED);
                version.setRejectionReason(reason);
                boolean rejectingPublishedVersion = post.getPublishedVersion() != null
                        && post.getPublishedVersion().getId().equals(version.getId());
                if (rejectingPublishedVersion || post.getPublishedVersion() == null) {
                    post.setStatus(PostStatus.UNPUBLISHED);
                } else {
                    // Keep the previously approved version visible while the new edit is rejected.
                    post.setStatus(PostStatus.PUBLISHED);
                }
            }
            case HIDDEN, RESTORED -> throw new IllegalStateException("Visibility is handled before pending moderation");
        }
        version.setReviewedBy(moderator);
        version.setReviewedAt(LocalDateTime.now());
        moderationRepository.save(PostModeration.builder()
                .post(post)
                .version(version)
                .moderator(moderator)
                .action(request.getAction())
                .reason(reason)
                .build());
        notificationService.notifyPostModerationResult(post,
                request.getAction() == PostModerationAction.APPROVED, reason);
    }

    private PostVersion requirePendingVersion(Post post, String expectedVersionId) {
        PostVersion version = post.getLatestVersion();
        if (version == null || version.getStatus() != PostVersionStatus.PENDING) {
            throw new AppException(ErrorCode.POST_NOT_PENDING);
        }
        if (expectedVersionId != null && !expectedVersionId.equals(version.getId())) {
            throw new AppException(ErrorCode.POST_REVIEW_STALE);
        }
        return version;
    }

    private void requireCurrentAttachment(PostVersionDocument attachment) {
        var document = attachment.getDocument();
        var current = document.getLatestVersion();
        var expected = attachment.getDocumentVersion();
        if (current == null || expected == null || !current.getId().equals(expected.getId())
                || (attachment.getDocumentSnapshotHash() != null
                    && !attachment.getDocumentSnapshotHash().equals(PostAttachmentSnapshot.fingerprint(current)))) {
            throw new AppException(ErrorCode.POST_REVIEW_STALE);
        }
    }

    private boolean reusableApproved(PostVersionDocument attachment) {
        var document = attachment.getDocument();
        var version = document.getLatestVersion();
        return document.getStatus() == DocumentStatus.PUBLISHED
                && document.getPublishedVersion() != null
                && document.getPublishedVersion().getId().equals(version.getId())
                && version.getStatus() == DocumentVersionStatus.APPROVED
                && version.getScanStatus() == ScanStatus.CLEAN;
    }

    private boolean accepted(PostReviewDecision decision) {
        return decision != null && decision.getDecision() == PostReviewDecision.Decision.ACCEPTED;
    }

    private Post findPost(String id) {
        return postRepository.findDetailedById(id)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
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
