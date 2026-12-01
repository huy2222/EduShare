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
    public PostModerationPageResponse list(String search, int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 50),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        return PostModerationPageResponse.from(postRepository.searchForModeration(
                trimToNull(search), PostStatus.UNPUBLISHED, PostVersionStatus.PENDING, pageable));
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
                .pending(postRepository.countPendingForModeration(PostStatus.UNPUBLISHED, PostVersionStatus.PENDING))
                .approved(postRepository.countByStatus(PostStatus.PUBLISHED))
                .rejected(moderationRepository.countByAction(PostModerationAction.REJECTED))
                .approvedToday(moderationRepository.countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(PostModerationAction.APPROVED, start, end))
                .rejectedToday(moderationRepository.countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(PostModerationAction.REJECTED, start, end))
                .total(postRepository.count())
                .build();
    }

    @Transactional
    @PreAuthorize("@adminAuthorization.postAction(#request.action)")
    public void moderate(String postId, @Valid PostModerationRequest request) {
        Post post = findPost(postId);
        PostVersion version = post.getLatestVersion();
        if (version == null || version.getStatus() != PostVersionStatus.PENDING) {
            throw new AppException(ErrorCode.POST_NOT_PENDING);
        }
        String reason = trimToNull(request.getReason());
        if (request.getAction() != PostModerationAction.APPROVED && reason == null) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        User moderator = currentUser();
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
            case HIDDEN -> post.setStatus(PostStatus.HIDDEN);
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
