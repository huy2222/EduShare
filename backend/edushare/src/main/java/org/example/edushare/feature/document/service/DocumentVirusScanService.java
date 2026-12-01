package org.example.edushare.feature.document.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.notification.service.NotificationService;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.time.LocalDateTime;

/** Scans quarantined uploads before they can enter the document store or moderation queue. */
@Service
@RequiredArgsConstructor
@Slf4j
public class DocumentVirusScanService {

    private final DocumentRepository documentRepository;
    private final DocumentVersionRepository versionRepository;
    private final R2StorageService storageService;
    private final VirusScanService virusScanService;
    private final NotificationService notificationService;

    public void scanDocument(String documentId) {
        Document document = documentRepository.findDetailedById(documentId).orElse(null);
        if (document == null || document.getScanStatus() != ScanStatus.PENDING) {
            return;
        }

        document.setScanStatus(ScanStatus.SCANNING);
        documentRepository.saveAndFlush(document);

        try (InputStream input = new ByteArrayInputStream(
                storageService.getQuarantineObjectBytes(document.getFileUrl()).asByteArray())) {
            if (virusScanService.scan(input) == VirusScanService.ScanResult.INFECTED) {
                storageService.delete(document.getFileUrl());
                document.setScanStatus(ScanStatus.INFECTED);
                document.setScanCompletedAt(LocalDateTime.now());
                document.setStatus(DocumentStatus.UNPUBLISHED);
                documentRepository.save(document);
            } else {
                document.setFileUrl(storageService.promoteFromQuarantine(document.getFileUrl()));
                document.setScanStatus(ScanStatus.CLEAN);
                LocalDateTime completedAt = LocalDateTime.now();
                document.setScanCompletedAt(completedAt);
                document.setReviewSubmittedAt(completedAt);
                documentRepository.save(document);
            }
        } catch (IOException | RuntimeException exception) {
            log.warn("Virus scan failed for document {}", documentId, exception);
            document.setScanStatus(ScanStatus.FAILED);
            documentRepository.save(document);
            return;
        }

        if (document.getScanStatus() == ScanStatus.INFECTED) {
            notificationService.notifyVirusRejected(document);
        } else {
            notificationService.notifyScanCompleted(document);
            notificationService.notifyPendingReview(document);
        }
    }

    @org.springframework.transaction.annotation.Transactional
    public void scanVersion(String versionId) {
        DocumentVersion version = versionRepository.findById(versionId).orElse(null);
        if (version == null || version.getScanStatus() != ScanStatus.PENDING) {
            return;
        }
        Document document = version.getDocument();
        boolean submitted = version.getStatus() == DocumentVersionStatus.PENDING;
        version.setScanStatus(ScanStatus.SCANNING);
        versionRepository.saveAndFlush(version);

        try (InputStream input = new ByteArrayInputStream(
                storageService.getQuarantineObjectBytes(version.getFileUrl()).asByteArray())) {
            if (virusScanService.scan(input) == VirusScanService.ScanResult.INFECTED) {
                storageService.delete(version.getFileUrl());
                version.setScanStatus(ScanStatus.INFECTED);
                version.setStatus(DocumentVersionStatus.REJECTED);
                version.setScanCompletedAt(LocalDateTime.now());
            } else {
                version.setFileUrl(storageService.promoteFromQuarantine(version.getFileUrl()));
                version.setScanStatus(ScanStatus.CLEAN);
                version.setStatus(submitted ? DocumentVersionStatus.PENDING : DocumentVersionStatus.DRAFT);
                LocalDateTime completedAt = LocalDateTime.now();
                version.setScanCompletedAt(completedAt);
                if (submitted) {
                    version.setReviewSubmittedAt(completedAt);
                }
            }
        } catch (IOException | RuntimeException exception) {
            log.warn("Virus scan failed for version {}", versionId, exception);
            version.setScanStatus(ScanStatus.FAILED);
            versionRepository.save(version);
            return;
        }

        versionRepository.save(version);
        if (document.getPublishedVersion() == null
                || document.getPublishedVersion().getId().equals(version.getId())) {
            if (version.getScanStatus() == ScanStatus.INFECTED) {
                document.setStatus(DocumentStatus.UNPUBLISHED);
                if (document.getPublishedVersion() != null
                        && document.getPublishedVersion().getId().equals(version.getId())) {
                    document.setPublishedVersion(null);
                }
            }
            documentRepository.save(document);
        }
        if (version.getScanStatus() == ScanStatus.INFECTED) {
            notificationService.notifyVirusRejected(document);
        } else if (submitted) {
            notificationService.notifyScanCompleted(document);
            notificationService.notifyPendingReview(document);
        }
    }

}
