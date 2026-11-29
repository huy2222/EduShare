package org.example.edushare.feature.document.worker;

import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.document.service.DocumentPreviewService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DocumentPreviewWorkerTest {

    @Mock
    private DocumentRepository documentRepository;
    @Mock
    private DocumentPreviewService previewService;
    @Mock
    private DocumentVersionRepository versionRepository;

    @Test
    void queuesCleanOfficeDocumentVersionsBeforeGeneratingPreviews() {
        String documentId = "document-id";
        Document document = Document.builder()
                .id(documentId)
                .build();
        DocumentVersion version = DocumentVersion.builder()
                .id("version-id").document(document).versionNumber(1).fileType(FileType.PPTX)
                .scanStatus(ScanStatus.CLEAN).previewStatus(PreviewStatus.NOT_REQUIRED).build();
        document.setLatestVersion(version);
        when(versionRepository.findTop10ByPreviewStatusAndScanStatusAndFileTypeInOrderByCreatedAtAsc(
                PreviewStatus.NOT_REQUIRED, ScanStatus.CLEAN, java.util.EnumSet.of(
                        FileType.DOC, FileType.DOCX, FileType.PPT, FileType.PPTX, FileType.XLS, FileType.XLSX)))
                .thenReturn(List.of(version));

        when(versionRepository.findTop10ByPreviewStatusAndScanStatusOrderByCreatedAtAsc(
                PreviewStatus.PENDING, ScanStatus.CLEAN)).thenReturn(List.of(version));

        new DocumentPreviewWorker(documentRepository, versionRepository, previewService).createPendingPreviews();

        assertEquals(PreviewStatus.PENDING, version.getPreviewStatus());
        verify(versionRepository).saveAll(List.of(version));
        verify(previewService).generatePreviewVersion(version.getId());
    }
}
