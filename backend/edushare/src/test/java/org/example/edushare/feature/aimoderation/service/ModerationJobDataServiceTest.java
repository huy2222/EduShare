package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Target;
import org.example.edushare.feature.aimoderation.persistence.AiModerationReport;
import org.example.edushare.feature.aimoderation.persistence.AiModerationReportRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.junit.jupiter.api.Test;

class ModerationJobDataServiceTest {
    @Test void doesNotProcessOldGeminiJobWithNewOpenAiConfiguration() {
        AiModerationReportRepository reports = mock(AiModerationReportRepository.class);
        PostVersionRepository posts = mock(PostVersionRepository.class);
        AiModerationReport old = new AiModerationReport();
        old.setTargetType(Target.POST);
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
