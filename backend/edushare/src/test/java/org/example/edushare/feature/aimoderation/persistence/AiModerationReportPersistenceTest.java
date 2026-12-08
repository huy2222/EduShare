package org.example.edushare.feature.aimoderation.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import java.time.LocalDateTime;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Status;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Target;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;

@DataJpaTest
class AiModerationReportPersistenceTest {
    @Autowired AiModerationReportRepository reports;

    @Test
    void persistsAndAtomicallyClaimsOneJob() {
        AiModerationReport report = new AiModerationReport();
        report.setTargetType(Target.POST);
        report.setPostVersionId("version");
        report.setSnapshotHash("a".repeat(64));
        report.setDedupeKey("b".repeat(64));
        report.setProvider("gemini");
        report.setModel("gemini-3.8-flash");
        report.setModelUsed("gemini-3.5-flash-lite");
        report.setPromptVersion("v1");
        report = reports.saveAndFlush(report);
        assertNotNull(report.getId());
        assertEquals(1, reports.claim(report.getId(), Status.PENDING, Status.PROCESSING, LocalDateTime.now()));
        assertEquals(0, reports.claim(report.getId(), Status.PENDING, Status.PROCESSING, LocalDateTime.now()));
        assertEquals(1, reports.findById(report.getId()).orElseThrow().getAttempts());
        assertEquals("gemini-3.5-flash-lite", reports.findById(report.getId()).orElseThrow().getModelUsed());
    }
}
