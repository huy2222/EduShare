package org.example.edushare.feature.document.service;

import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DocumentPreviewServiceTest {

    @Mock DocumentRepository documentRepository;
    @Mock DocumentVersionRepository versionRepository;
    @Mock R2StorageService storageService;

    @Test
    void savesFailureOnTheMergedVersionReturnedAfterClaimingConversion() {
        UUID versionId = UUID.randomUUID();
        DocumentVersion original = DocumentVersion.builder()
                .id(versionId).fileName("notes.docx").fileUrl("documents/notes.docx")
                .fileType(FileType.DOCX).scanStatus(ScanStatus.CLEAN)
                .previewStatus(PreviewStatus.PENDING).lockVersion(0L).build();
        DocumentVersion merged = DocumentVersion.builder()
                .id(versionId).fileName("notes.docx").fileUrl("documents/notes.docx")
                .fileType(FileType.DOCX).scanStatus(ScanStatus.CLEAN)
                .previewStatus(PreviewStatus.CONVERTING).lockVersion(1L).build();
        when(versionRepository.findById(versionId)).thenReturn(Optional.of(original));
        when(versionRepository.saveAndFlush(any())).thenReturn(merged);
        when(storageService.getObjectBytes("documents/notes.docx"))
                .thenThrow(new IllegalStateException("storage unavailable"));

        new DocumentPreviewService(documentRepository, versionRepository, storageService)
                .generatePreviewVersion(versionId);

        verify(versionRepository).save(merged);
        assertEquals(PreviewStatus.FAILED, merged.getPreviewStatus());
        assertEquals(0L, original.getLockVersion());
    }
}
