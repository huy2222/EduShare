package org.example.edushare.feature.document.worker;

import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.document.service.DocumentVirusScanService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DocumentScanWorkerTest {

    @Mock
    private DocumentRepository documentRepository;
    @Mock
    private DocumentVersionRepository versionRepository;
    @Mock
    private DocumentVirusScanService virusScanService;

    @Test
    void requeuesRetryableScansBeforeProcessingPendingVersions() {
        DocumentVersion pendingVersion = DocumentVersion.builder().id("version-id").build();
        when(versionRepository.findTop10ByScanStatusOrderByCreatedAtAsc(ScanStatus.PENDING))
                .thenReturn(List.of(pendingVersion));

        new DocumentScanWorker(documentRepository, versionRepository, virusScanService)
                .scanPendingDocuments();

        verify(versionRepository).requeueFailedAndStaleScans(
                eq(ScanStatus.PENDING),
                eq(ScanStatus.FAILED),
                eq(ScanStatus.SCANNING),
                any(LocalDateTime.class),
                any(LocalDateTime.class));
        verify(virusScanService).scanVersion("version-id");
    }
}
