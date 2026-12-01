package org.example.edushare.feature.document.worker;

import lombok.RequiredArgsConstructor;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.document.service.DocumentVirusScanService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import lombok.extern.slf4j.Slf4j;

import java.time.LocalDateTime;

@Component
@RequiredArgsConstructor
@Slf4j
public class DocumentScanWorker {

    private final DocumentRepository documentRepository;
    private final DocumentVersionRepository versionRepository;
    private final DocumentVirusScanService virusScanService;

    /** Failed scans are retried after a short cooldown instead of being lost. */
    @Value("${document.scan.retry-delay-milliseconds:30000}")
    private long retryDelayMilliseconds = 30_000L;

    /** A process crash must not leave a version stuck in SCANNING forever. */
    @Value("${document.scan.stale-after-milliseconds:300000}")
    private long staleAfterMilliseconds = 300_000L;

    @Scheduled(fixedDelayString = "${document.scan.poll-delay-milliseconds:1000}")
    public void scanPendingDocuments() {
        LocalDateTime now = LocalDateTime.now();
        versionRepository.requeueFailedAndStaleScans(
                ScanStatus.PENDING,
                ScanStatus.FAILED,
                ScanStatus.SCANNING,
                now.minus(java.time.Duration.ofMillis(Math.max(1_000L, retryDelayMilliseconds))),
                now.minus(java.time.Duration.ofMillis(Math.max(60_000L, staleAfterMilliseconds))));
        versionRepository.findTop10ByScanStatusOrderByCreatedAtAsc(ScanStatus.PENDING)
                .forEach(version -> {
                    try {
                        virusScanService.scanVersion(version.getId());
                    } catch (RuntimeException exception) {
                        log.error("Unexpected virus scan worker error for version {}", version.getId(), exception);
                    }
                });
    }
}
