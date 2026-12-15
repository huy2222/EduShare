package org.example.edushare.feature.aimoderation.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import jakarta.persistence.EntityManager;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.entity.AiModerationDocumentResult;
import org.example.edushare.feature.aimoderation.entity.AiModerationReport;
import org.example.edushare.feature.aimoderation.entity.ModerationRisk;
import org.example.edushare.feature.aimoderation.entity.ModerationStatus;
import org.example.edushare.feature.aimoderation.entity.ModerationTarget;
import org.example.edushare.feature.aimoderation.service.ModerationAdminService;
import org.example.edushare.feature.aimoderation.service.ModerationQueueService;
import org.example.edushare.feature.aimoderation.service.ModerationSnapshotService;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import tools.jackson.databind.ObjectMapper;

@DataJpaTest
class AiModerationReportPersistenceTest {
    @Autowired AiModerationReportRepository reports;
    @Autowired AiModerationDocumentResultRepository results;
    @Autowired EntityManager entityManager;

    @Test
    void persistsAndAtomicallyClaimsOneJob() {
        AiModerationReport report = new AiModerationReport();
        report.setTargetType(ModerationTarget.POST);
        report.setPostVersionId("version");
        report.setSnapshotHash("a".repeat(64));
        report.setDedupeKey("b".repeat(64));
        report.setProvider("gemini");
        report.setModel("gemini-3.8-flash");
        report.setModelUsed("gemini-3.5-flash-lite");
        report.setPromptVersion("v1");
        report = reports.saveAndFlush(report);
        assertNotNull(report.getId());
        assertEquals(1, reports.claim(report.getId(), ModerationStatus.PENDING, ModerationStatus.PROCESSING, LocalDateTime.now()));
        assertEquals(0, reports.claim(report.getId(), ModerationStatus.PENDING, ModerationStatus.PROCESSING, LocalDateTime.now()));
        assertEquals(1, reports.findById(report.getId()).orElseThrow().getAttempts());
        assertEquals("gemini-3.5-flash-lite", reports.findById(report.getId()).orElseThrow().getModelUsed());
    }

    @Test
    void currentReportDerivesScopeFromPersistedDocumentResults() {
        AiModerationReport report = new AiModerationReport();
        report.setTargetType(ModerationTarget.DOCUMENT);
        report.setDocumentVersionId("version");
        report.setSnapshotHash("a".repeat(64));
        report.setDedupeKey("c".repeat(64));
        report.setProvider("openai");
        report.setModel("configured-model");
        report.setPromptVersion("v2");
        reports.saveAndFlush(report);

        AiModerationDocumentResult result = new AiModerationDocumentResult();
        result.setReportId(report.getId());
        result.setDocumentVersionId("version");
        result.setStatus(ModerationStatus.UNSUPPORTED);
        result.setRiskLevel(ModerationRisk.UNKNOWN);
        result.setSentToProvider(false);
        results.saveAndFlush(result);
        entityManager.clear();

        Document document = new Document();
        DocumentVersion version = new DocumentVersion();
        version.setId("version");
        document.setLatestVersion(version);
        DocumentRepository documents = mock(DocumentRepository.class);
        ModerationSnapshotService snapshots = mock(ModerationSnapshotService.class);
        when(documents.findDetailedById("document")).thenReturn(Optional.of(document));
        when(snapshots.document(version)).thenReturn("a".repeat(64));
        ModerationAdminService service = new ModerationAdminService(mock(PostRepository.class),
                mock(PostVersionRepository.class), documents, reports, results, snapshots,
                mock(ModerationQueueService.class), new ModerationSettings(), new ObjectMapper());

        var response = service.document("document");
        assertEquals(List.of(Map.of("documentVersionId", "version", "sentToProvider", false,
                "status", "UNSUPPORTED")), response.scope());
        assertEquals(1, response.documents().size());
        assertEquals(ModerationStatus.UNSUPPORTED, response.documents().getFirst().status());
    }
}
