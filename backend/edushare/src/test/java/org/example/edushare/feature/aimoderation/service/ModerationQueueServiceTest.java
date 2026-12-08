package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.persistence.AiModerationReport;
import org.example.edushare.feature.aimoderation.persistence.AiModerationReportRepository;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ModerationQueueServiceTest {
    @Mock ModerationSnapshotService snapshots;
    @Mock AiModerationReportRepository reports;
    @Mock PostVersionRepository posts;
    @Mock DocumentVersionRepository documents;
    private ModerationQueueService queue;

    @BeforeEach
    void setUp() {
        ModerationSettings settings = new ModerationSettings();
        settings.setEnabled(true);
        queue = new ModerationQueueService(settings, snapshots, reports, posts, documents);
    }

    @Test
    void queuesNewCleanPdfOnceWithoutDiscoveringPendingPosts() {
        DocumentVersion version = version(FileType.PDF, PreviewStatus.NOT_REQUIRED);
        when(documents.findAllByAutoModerationPendingTrueAndStatusAndScanStatus(
                DocumentVersionStatus.PENDING, ScanStatus.CLEAN)).thenReturn(List.of(version));
        when(snapshots.document(version)).thenReturn("snapshot");
        when(reports.save(any(AiModerationReport.class))).thenAnswer(call -> call.getArgument(0));

        queue.discover();

        assertFalse(version.isAutoModerationPending());
        verify(reports).save(any(AiModerationReport.class));
        verify(documents).save(version);
        verify(posts, never()).findAllByStatus(PostVersionStatus.PENDING);
    }

    @Test
    void waitsForOfficePdfPreviewBeforeQueuing() {
        DocumentVersion version = version(FileType.DOCX, PreviewStatus.PENDING);
        when(documents.findAllByAutoModerationPendingTrueAndStatusAndScanStatus(
                DocumentVersionStatus.PENDING, ScanStatus.CLEAN)).thenReturn(List.of(version));

        queue.discover();

        assertTrue(version.isAutoModerationPending());
        verify(reports, never()).save(any(AiModerationReport.class));

        version.setPreviewStatus(PreviewStatus.AVAILABLE);
        when(snapshots.document(version)).thenReturn("snapshot");
        when(reports.save(any(AiModerationReport.class))).thenAnswer(call -> call.getArgument(0));

        queue.discover();

        assertFalse(version.isAutoModerationPending());
        verify(reports).save(any(AiModerationReport.class));
    }

    @Test
    void adminCanStillReanalyzePendingPost() {
        PostVersion version = PostVersion.builder().id("post-version-id")
                .status(PostVersionStatus.PENDING).build();
        when(posts.findById("post-version-id")).thenReturn(Optional.of(version));
        when(snapshots.post(version)).thenReturn("snapshot");
        when(reports.save(any(AiModerationReport.class))).thenAnswer(call -> call.getArgument(0));

        AiModerationReport report = queue.reanalyzePost("post-version-id");

        assertTrue(report.getPostVersionId().equals("post-version-id"));
        verify(reports).save(report);
    }

    private static DocumentVersion version(FileType type, PreviewStatus preview) {
        return DocumentVersion.builder().id("version-id").fileType(type)
                .status(DocumentVersionStatus.PENDING).scanStatus(ScanStatus.CLEAN)
                .previewStatus(preview).autoModerationPending(true).build();
    }
}
