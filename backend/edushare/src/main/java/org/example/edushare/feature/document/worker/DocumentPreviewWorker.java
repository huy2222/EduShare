package org.example.edushare.feature.document.worker;

import lombok.RequiredArgsConstructor;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.document.service.DocumentPreviewService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.EnumSet;
import java.util.Set;
import java.time.LocalDateTime;
@Component
@RequiredArgsConstructor
public class DocumentPreviewWorker {

    private static final Set<FileType> OFFICE_FILE_TYPES = EnumSet.of(
            FileType.DOC, FileType.DOCX, FileType.PPT, FileType.PPTX, FileType.XLS, FileType.XLSX);

    private final DocumentRepository documentRepository;
    private final DocumentVersionRepository versionRepository;
    private final DocumentPreviewService previewService;

    @Value("${document.preview.conversion-timeout-seconds:60}")
    private long conversionTimeoutSeconds;

    @Scheduled(fixedDelayString = "${document.preview.poll-delay-milliseconds:5000}")
    public void createPendingPreviews() {
        versionRepository.requeueStalePreviews(PreviewStatus.PENDING, PreviewStatus.CONVERTING,
                LocalDateTime.now().minusSeconds(Math.max(120, conversionTimeoutSeconds * 2)));
        var legacyDocuments = documentRepository
                .findTop10ByLatestVersionIsNullAndPreviewStatusAndScanStatusOrderByCreatedAtAsc(
                        PreviewStatus.NOT_REQUIRED, ScanStatus.CLEAN, OFFICE_FILE_TYPES);
        if (!legacyDocuments.isEmpty()) {
            legacyDocuments.forEach(document -> document.setPreviewStatus(PreviewStatus.PENDING));
            documentRepository.saveAll(legacyDocuments);
        }

        documentRepository.findTop10ByLatestVersionIsNullAndPreviewStatusAndScanStatusOrderByCreatedAtAsc(
                        PreviewStatus.PENDING, ScanStatus.CLEAN)
                .forEach(document -> previewService.generatePreview(document.getId()));
        var versionDocuments = versionRepository
                .findTop10ByPreviewStatusAndScanStatusAndFileTypeInOrderByCreatedAtAsc(
                        PreviewStatus.NOT_REQUIRED, ScanStatus.CLEAN, OFFICE_FILE_TYPES);
        if (!versionDocuments.isEmpty()) {
            versionDocuments.forEach(version -> version.setPreviewStatus(PreviewStatus.PENDING));
            versionRepository.saveAll(versionDocuments);
        }
        versionRepository.findTop10ByPreviewStatusAndScanStatusOrderByCreatedAtAsc(
                        PreviewStatus.PENDING, ScanStatus.CLEAN)
                .forEach(version -> previewService.generatePreviewVersion(version.getId()));
    }
}
