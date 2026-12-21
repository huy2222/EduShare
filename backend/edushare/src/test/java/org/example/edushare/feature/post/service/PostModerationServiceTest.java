package org.example.edushare.feature.post.service;

import org.example.edushare.feature.document.service.DocumentModerationService;
import org.example.edushare.feature.post.dto.request.PostModerationRequest;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostModeration;
import org.example.edushare.feature.post.entity.PostModerationAction;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.repository.PostModerationRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.post.repository.PostReviewDecisionRepository;
import org.example.edushare.feature.post.repository.PostReviewEventRepository;
import org.example.edushare.feature.post.repository.PostActivityEventRepository;
import org.example.edushare.feature.document.repository.DocumentModerationRepository;
import org.example.edushare.feature.aimoderation.repository.AiModerationReportRepository;
import org.example.edushare.feature.document.service.DocumentPreviewService;
import org.example.edushare.feature.notification.service.NotificationService;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PostModerationServiceTest {

    @Mock private PostRepository postRepository;
    @Mock private PostModerationRepository moderationRepository;
    @Mock private UserRepository userRepository;
    @Mock private DocumentModerationService documentModerationService;
    @Mock private PostVersionRepository versionRepository;
    @Mock private PostReviewDecisionRepository decisionRepository;
    @Mock private PostReviewEventRepository eventRepository;
    @Mock private PostActivityEventRepository activityEventRepository;
    @Mock private DocumentModerationRepository documentModerationRepository;
    @Mock private AiModerationReportRepository aiReportRepository;
    @Mock private DocumentPreviewService previewService;
    @Mock private NotificationService notificationService;

    private PostModerationService service;

    @BeforeEach
    void setUp() {
        service = new PostModerationService(
                postRepository, moderationRepository, userRepository, documentModerationService,
                versionRepository, decisionRepository, eventRepository, activityEventRepository, documentModerationRepository,
                aiReportRepository, previewService, notificationService);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("moderator@example.com", "", List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void listPassesManagementFiltersToRepository() {
        LocalDateTime createdFrom = LocalDateTime.of(2026, 12, 1, 0, 0);
        PageRequest pageable = PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "createdAt"));
        when(postRepository.searchForAdministration(
                "cloud", PostStatus.PUBLISHED, PostVersionStatus.APPROVED, createdFrom, PostStatus.DELETED, pageable))
                .thenReturn(Page.empty(pageable));

        var result = service.list(" cloud ", "PUBLISHED", createdFrom, 0, 10);

        assertEquals(0, result.getTotalElements());
        verify(postRepository).searchForAdministration(
                "cloud", PostStatus.PUBLISHED, PostVersionStatus.APPROVED, createdFrom, PostStatus.DELETED, pageable);
    }

    @Test
    void hidePublishedPostStoresModerationHistory() {
        PostVersion version = PostVersion.builder()
                .id("version-id")
                .status(PostVersionStatus.APPROVED)
                .build();
        Post post = Post.builder()
                .id("post-id")
                .status(PostStatus.PUBLISHED)
                .latestVersion(version)
                .build();
        User moderator = User.builder().id("moderator-id").email("moderator@example.com").build();
        when(postRepository.findForReviewUpdate("post-id")).thenReturn(Optional.of(post));
        when(userRepository.findByEmail("moderator@example.com")).thenReturn(Optional.of(moderator));

        service.moderate("post-id", new PostModerationRequest(
                PostModerationAction.HIDDEN, "Nội dung không còn phù hợp"));

        assertEquals(PostStatus.HIDDEN, post.getStatus());
        ArgumentCaptor<PostModeration> moderation = ArgumentCaptor.forClass(PostModeration.class);
        verify(moderationRepository).save(moderation.capture());
        assertEquals(PostModerationAction.HIDDEN, moderation.getValue().getAction());
        assertEquals("Nội dung không còn phù hợp", moderation.getValue().getReason());
        assertEquals(moderator, moderation.getValue().getModerator());
        verify(notificationService).notifyPostVisibility(post, true, "Nội dung không còn phù hợp");
    }

    @Test
    void statisticsCountHiddenPostsByLifecycleStatus() {
        when(postRepository.countByStatus(PostStatus.HIDDEN)).thenReturn(5L);

        var result = service.stats();

        assertEquals(5L, result.getHidden());
        verify(postRepository).countByStatus(PostStatus.HIDDEN);
    }
}
