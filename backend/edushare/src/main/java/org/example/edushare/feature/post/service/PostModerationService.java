package org.example.edushare.feature.post.service;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.post.dto.request.PostModerationRequest;
import org.example.edushare.feature.post.dto.response.PostModerationDetailResponse;
import org.example.edushare.feature.post.dto.response.PostModerationPageResponse;
import org.example.edushare.feature.post.dto.response.PostModerationStatsResponse;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostModeration;
import org.example.edushare.feature.post.entity.PostModerationAction;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionDocument;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.repository.PostModerationRepository;
import org.example.edushare.feature.post.repository.PostRepository;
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

import java.time.LocalDate;
import java.time.LocalDateTime;

@Service
@Validated
@RequiredArgsConstructor
public class PostModerationService {
    private final PostRepository postRepository;
    private final PostModerationRepository moderationRepository;
    private final UserRepository userRepository;
    private final DocumentModerationService documentModerationService;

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
                case "APPROVED", "PUBLISHED" -> postStatus = PostStatus.PUBLISHED;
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
                moderationRepository.findAllByPostIdOrderByCreatedAtDesc(postId));
    }

    @Transactional(readOnly = true)
    @PreAuthorize("@adminAuthorization.has('POST_APPROVE', 'POST_REJECT', 'APPROVE_POST', 'POST_HIDE')")
    public PostModerationStatsResponse stats() {
        LocalDateTime start = LocalDate.now().atStartOfDay();
        LocalDateTime end = start.plusDays(1);
        return PostModerationStatsResponse.builder()
                .pending(postRepository.countPendingForModeration(PostVersionStatus.PENDING))
                .approved(postRepository.countByStatus(PostStatus.PUBLISHED))
                .rejected(postRepository.countByLatestVersionStatus(PostVersionStatus.REJECTED, PostStatus.DELETED))
                .approvedToday(moderationRepository.countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(PostModerationAction.APPROVED, start, end))
                .rejectedToday(moderationRepository.countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(PostModerationAction.REJECTED, start, end))
                .total(postRepository.countByStatusNot(PostStatus.DELETED))
                .build();
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.postAction(#request.action)")
    public void moderate(String postId, @Valid PostModerationRequest request) {
        Post post = findPost(postId);
        PostVersion version = post.getLatestVersion();
        String reason = trimToNull(request.getReason());
        if (request.getAction() != PostModerationAction.APPROVED && reason == null) {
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
            return;
        }
        if (version == null || version.getStatus() != PostVersionStatus.PENDING) {
            throw new AppException(ErrorCode.POST_NOT_PENDING);
        }
        switch (request.getAction()) {
            case APPROVED -> {
                for (PostVersionDocument attachment : version.getDocuments()) {
                    documentModerationService.approveAttachedDocument(attachment.getDocument(), moderator);
                }
                version.setStatus(PostVersionStatus.APPROVED);
                version.setRejectionReason(null);
                post.setPublishedVersion(version);
                post.setLatestVersion(version);
                post.setStatus(PostStatus.PUBLISHED);
                post.setPublishedAt(LocalDateTime.now());
            }
            case REJECTED -> {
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
            case HIDDEN -> throw new IllegalStateException("HIDDEN is handled before pending moderation");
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
