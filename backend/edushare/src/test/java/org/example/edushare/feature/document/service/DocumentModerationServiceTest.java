package org.example.edushare.feature.document.service;

import org.example.edushare.feature.document.dto.request.DocumentModerationRequest;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentModeration;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.ModerationAction;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.repository.DocumentModerationRepository;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.aimoderation.repository.AiModerationReportRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.feature.notification.service.NotificationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;
import java.time.LocalDateTime;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;

@ExtendWith(MockitoExtension.class)
class DocumentModerationServiceTest {

    @Mock
    private DocumentRepository documentRepository;
    @Mock
    private DocumentModerationRepository moderationRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private DocumentVersionRepository versionRepository;
    @Mock
    private AiModerationReportRepository aiReportRepository;

    private DocumentModerationService moderationService;

    @BeforeEach
    void setUp() {
        moderationService = new DocumentModerationService(
                documentRepository, moderationRepository, userRepository, notificationService, versionRepository,
                aiReportRepository
        );
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "moderator@example.com",
                        "",
                        List.of(new SimpleGrantedAuthority("ROLE_MODERATOR"))
                )
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void rejectUpdatesDocumentAndStoresModerationHistory() {
        String documentId = "document-id";
        Document document = Document.builder().id(documentId).status(DocumentStatus.UNPUBLISHED).build();
        User moderator = User.builder().id("moderator-id").email("moderator@example.com").build();

        when(documentRepository.findById(documentId)).thenReturn(Optional.of(document));
        when(userRepository.findByEmail("moderator@example.com")).thenReturn(Optional.of(moderator));
        when(moderationRepository.save(any(DocumentModeration.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        DocumentModeration result = moderationService.moderate(
                documentId,
                new DocumentModerationRequest(ModerationAction.REJECTED, "Copyright violation")
        );

        assertEquals(DocumentStatus.UNPUBLISHED, document.getStatus());
        assertEquals(ModerationAction.REJECTED, result.getAction());
        assertEquals("Copyright violation", result.getReason());
        assertEquals(moderator, result.getModerator());
    }

    @Test
    void rejectsReviewWhenLatestVersionIsNoLongerPending() {
        DocumentVersion version = DocumentVersion.builder().status(DocumentVersionStatus.APPROVED).build();
        Document document = Document.builder().id("document-id")
                .status(DocumentStatus.PUBLISHED).latestVersion(version).build();
        when(documentRepository.findById("document-id")).thenReturn(Optional.of(document));

        assertThrows(org.example.edushare.common.exception.AppException.class, () -> moderationService.moderate(
                "document-id", new DocumentModerationRequest(ModerationAction.REJECTED, "Lý do")));
        verify(moderationRepository, never()).save(any(DocumentModeration.class));
    }

    @Test
    void statisticsCountHiddenDocumentsByLifecycleStatus() {
        when(documentRepository.countByStatus(DocumentStatus.HIDDEN)).thenReturn(7L);

        var result = moderationService.stats();

        assertEquals(7L, result.getHidden());
        verify(documentRepository).countByStatus(DocumentStatus.HIDDEN);
    }

    @Test
    void restoresOnlyHiddenPublishedDocumentAndRecordsHistory() {
        DocumentVersion published = DocumentVersion.builder().status(DocumentVersionStatus.APPROVED).build();
        Document document = Document.builder().id("document-id")
                .status(DocumentStatus.HIDDEN).publishedVersion(published).latestVersion(published).build();
        User moderator = User.builder().id("moderator-id").email("moderator@example.com").build();
        when(documentRepository.findById("document-id")).thenReturn(Optional.of(document));
        when(userRepository.findByEmail("moderator@example.com")).thenReturn(Optional.of(moderator));
        when(moderationRepository.save(any(DocumentModeration.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        DocumentModeration result = moderationService.moderate("document-id",
                new DocumentModerationRequest(ModerationAction.RESTORED, "Đã xác minh nội dung"));

        assertEquals(DocumentStatus.PUBLISHED, document.getStatus());
        assertEquals(DocumentVersionStatus.APPROVED, published.getStatus());
        assertEquals(ModerationAction.RESTORED, result.getAction());
        assertEquals("Đã xác minh nội dung", result.getReason());
        assertEquals(moderator, result.getModerator());
    }

    @Test
    void filtersRejectedDocumentsByLatestVersion() {
        PageRequest pageable = PageRequest.of(0, 10);
        when(documentRepository.searchForAdministrationIncludingVersions(
                null, null, DocumentVersionStatus.REJECTED, null, null, null, pageable))
                .thenReturn(Page.empty(pageable));

        moderationService.list(null, null, DocumentVersionStatus.REJECTED,
                null, null, null, pageable);

        verify(documentRepository).searchForAdministrationIncludingVersions(
                null, null, DocumentVersionStatus.REJECTED, null, null, null, pageable);
    }

    @Test
    void statsUseRepositoryCountsInsteadOfCurrentPageSize() {
        when(documentRepository.countByLatestVersionStatusAndStatusNotIn(
                eq(DocumentVersionStatus.PENDING), any())).thenReturn(12L);
        when(documentRepository.countByStatusAndLatestVersionStatus(
                DocumentStatus.PUBLISHED, DocumentVersionStatus.APPROVED)).thenReturn(1980L);
        when(documentRepository.countByLatestVersionStatusAndStatusNotIn(
                eq(DocumentVersionStatus.REJECTED), any())).thenReturn(150L);
        when(documentRepository.countByStatusNot(DocumentStatus.DELETED)).thenReturn(4820L);
        when(moderationRepository.countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                eq(ModerationAction.APPROVED), any(), any())).thenReturn(38L);
        when(moderationRepository.countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
                eq(ModerationAction.REJECTED), any(), any())).thenReturn(3L);

        var stats = moderationService.stats();

        assertEquals(12L, stats.getPending());
        assertEquals(1980L, stats.getApproved());
        assertEquals(150L, stats.getRejected());
        assertEquals(38L, stats.getApprovedToday());
        assertEquals(3L, stats.getRejectedToday());
        assertEquals(4820L, stats.getTotal());
    }

    @Test
    void listPassesAdminFiltersToRepository() {
        LocalDateTime createdFrom = LocalDateTime.of(2026, 11, 1, 0, 0);
        PageRequest pageable = PageRequest.of(0, 10);
        when(documentRepository.searchForAdministrationIncludingVersions(
                "cloud", DocumentStatus.PUBLISHED, null, FileType.PDF, "subject-1", createdFrom, pageable))
                .thenReturn(Page.empty(pageable));

        var result = moderationService.list(
                " cloud ", DocumentStatus.PUBLISHED, FileType.PDF, "subject-1", createdFrom, pageable);

        assertEquals(0, result.getTotalElements());
        verify(documentRepository).searchForAdministrationIncludingVersions(
                "cloud", DocumentStatus.PUBLISHED, null, FileType.PDF, "subject-1", createdFrom, pageable);
    }

    @Test
    void hidePublishedDocumentNotifiesUploader() {
        User uploader = User.builder().id("uploader-id").email("student@example.com").build();
        DocumentVersion version = DocumentVersion.builder().id("v1").status(DocumentVersionStatus.APPROVED).build();
        Document document = Document.builder()
                .id("doc-1")
                .uploader(uploader)
                .status(DocumentStatus.PUBLISHED)
                .publishedVersion(version)
                .latestVersion(version)
                .build();
        User moderator = User.builder().id("mod-id").email("moderator@example.com").build();
        when(documentRepository.findById("doc-1")).thenReturn(Optional.of(document));
        when(userRepository.findByEmail("moderator@example.com")).thenReturn(Optional.of(moderator));
        when(moderationRepository.save(any(DocumentModeration.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        moderationService.moderate("doc-1", new DocumentModerationRequest(ModerationAction.HIDDEN, "Vi phạm bản quyền"));

        assertEquals(DocumentStatus.HIDDEN, document.getStatus());
        verify(notificationService).notifyDocumentVisibility(document, true, "Vi phạm bản quyền");
    }
}
