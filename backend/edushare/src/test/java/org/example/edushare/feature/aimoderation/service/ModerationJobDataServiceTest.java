package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.entity.ModerationTarget;
import org.example.edushare.feature.aimoderation.entity.AiModerationReport;
import org.example.edushare.feature.aimoderation.repository.AiModerationReportRepository;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentType;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.junit.jupiter.api.Test;

class ModerationJobDataServiceTest {
    @Test void keepsQueuedV1DocumentOnItsOriginalPrompt() {
        AiModerationReportRepository reports = mock(AiModerationReportRepository.class);
        DocumentVersionRepository documents = mock(DocumentVersionRepository.class);
        ModerationSnapshotService snapshots = mock(ModerationSnapshotService.class);
        DocumentVersion version = mock(DocumentVersion.class);
        Document document = mock(Document.class);
        Subject subject = mock(Subject.class);
        AiModerationReport report = new AiModerationReport();
        report.setProvider("openai");
        report.setModel("gpt-5.4-mini");
        report.setPromptVersion("v1");
        report.setTargetType(ModerationTarget.DOCUMENT);
        report.setDocumentVersionId("version");
        report.setSnapshotHash("snapshot");
        when(reports.findById("old")).thenReturn(Optional.of(report));
        when(documents.findById("version")).thenReturn(Optional.of(version));
        when(version.getId()).thenReturn("version");
        when(version.getDocument()).thenReturn(document);
        when(document.getLatestVersion()).thenReturn(version);
        when(snapshots.document(version)).thenReturn("snapshot");
        when(version.getSubject()).thenReturn(subject);
        when(subject.getName()).thenReturn("Lập trình");
        when(version.getDocumentType()).thenReturn(DocumentType.REFERENCE);

        var service = new ModerationJobDataService(reports, mock(PostVersionRepository.class),
                documents, snapshots, new ModerationSettings());
        assertEquals("v1", service.load("old").promptVersion());
    }

    @Test void doesNotProcessOldGeminiJobWithNewOpenAiConfiguration() {
        AiModerationReportRepository reports = mock(AiModerationReportRepository.class);
        PostVersionRepository posts = mock(PostVersionRepository.class);
        AiModerationReport old = new AiModerationReport();
        old.setTargetType(ModerationTarget.POST);
        old.setProvider("gemini");
        old.setModel("gemini-3.8-flash");
        old.setPromptVersion("v1");
        when(reports.findById("old")).thenReturn(Optional.of(old));
        var service = new ModerationJobDataService(reports, posts, mock(DocumentVersionRepository.class),
                new ModerationSnapshotService(), new ModerationSettings());
        assertNull(service.load("old"));
        verify(posts, never()).findById(org.mockito.ArgumentMatchers.any());
    }
}
