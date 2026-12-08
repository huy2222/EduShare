package org.example.edushare.feature.aimoderation.service;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Target;
import org.example.edushare.feature.aimoderation.document.PdfPreparationService;
import org.example.edushare.feature.aimoderation.persistence.AiModerationReport;
import org.example.edushare.feature.aimoderation.persistence.AiModerationReportRepository;
import org.example.edushare.feature.aimoderation.prompt.ModerationPromptService;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ModerationQueueService {
    private final ModerationSettings settings;
    private final ModerationSnapshotService snapshots;
    private final AiModerationReportRepository reports;
    private final PostVersionRepository posts;
    private final DocumentVersionRepository documents;

    public ModerationQueueService(ModerationSettings settings, ModerationSnapshotService snapshots,
                                  AiModerationReportRepository reports, PostVersionRepository posts,
                                  DocumentVersionRepository documents) {
        this.settings = settings;
        this.snapshots = snapshots;
        this.reports = reports;
        this.posts = posts;
        this.documents = documents;
    }

    @Transactional
    public void discover() {
        if (!settings.isEnabled()) return;
        documents.findAllByAutoModerationPendingTrueAndStatusAndScanStatus(
                DocumentVersionStatus.PENDING, ScanStatus.CLEAN).stream()
                .filter(version -> version.getFileType() == FileType.PDF
                        || version.getFileType() == FileType.TXT
                        || version.getPreviewStatus() == PreviewStatus.AVAILABLE)
                .forEach(version -> {
                    if (enqueueDocument(version, false) != null) {
                        version.setAutoModerationPending(false);
                        documents.save(version);
                    }
                });
    }

    @Transactional
    public AiModerationReport reanalyzePost(String postVersionId) {
        PostVersion version = posts.findById(postVersionId).orElseThrow();
        return enqueuePost(version, true);
    }

    @Transactional
    public AiModerationReport reanalyzeDocument(String documentVersionId) {
        DocumentVersion version = documents.findById(documentVersionId).orElseThrow();
        return enqueueDocument(version, true);
    }

    private AiModerationReport enqueuePost(PostVersion version, boolean force) {
        if (version.getStatus() != PostVersionStatus.PENDING) return null;
        return enqueue(Target.POST, version.getId(), snapshots.post(version), force);
    }

    private AiModerationReport enqueueDocument(DocumentVersion version, boolean force) {
        if (version.getStatus() != DocumentVersionStatus.PENDING || version.getScanStatus() != ScanStatus.CLEAN) return null;
        return enqueue(Target.DOCUMENT, version.getId(), snapshots.document(version), force);
    }

    private AiModerationReport enqueue(Target target, String versionId, String snapshot, boolean force) {
        String base = target + "|" + versionId + "|" + snapshot + "|" + settings.getProvider()
                + "|" + settings.getModel() + "|" + ModerationPromptService.VERSION;
        String dedupe = PdfPreparationService.sha256((base + (force ? UUID.randomUUID() : ""))
                .getBytes(StandardCharsets.UTF_8));
        if (!force) {
            var existing = reports.findByDedupeKey(dedupe);
            if (existing.isPresent()) return existing.get();
        }
        AiModerationReport report = new AiModerationReport();
        report.setTargetType(target);
        if (target == Target.POST) report.setPostVersionId(versionId);
        else report.setDocumentVersionId(versionId);
        report.setSnapshotHash(snapshot);
        report.setDedupeKey(dedupe);
        report.setProvider(settings.getProvider());
        report.setModel(settings.getModel());
        report.setPromptVersion(ModerationPromptService.VERSION);
        return reports.save(report);
    }
}
