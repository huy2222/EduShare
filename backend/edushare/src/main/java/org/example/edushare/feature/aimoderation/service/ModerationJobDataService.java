package org.example.edushare.feature.aimoderation.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.entity.ModerationTarget;
import org.example.edushare.feature.aimoderation.entity.AiModerationReport;
import org.example.edushare.feature.aimoderation.repository.AiModerationReportRepository;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.repository.DocumentVersionRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ModerationJobDataService {
    private final AiModerationReportRepository reports;
    private final PostVersionRepository posts;
    private final DocumentVersionRepository documents;
    private final ModerationSnapshotService snapshots;
    private final ModerationSettings settings;

    public ModerationJobDataService(AiModerationReportRepository reports, PostVersionRepository posts,
                                    DocumentVersionRepository documents, ModerationSnapshotService snapshots,
                                    ModerationSettings settings) {
        this.reports = reports;
        this.posts = posts;
        this.documents = documents;
        this.snapshots = snapshots;
        this.settings = settings;
    }

    public record DocumentInput(DocumentVersion version, Map<String, Object> metadata) {}
    public record JobInput(String reportId, ModerationTarget target, String snapshot, String postContent,
                           List<DocumentInput> documents, int missingDocuments, String promptVersion) {
        public JobInput(String reportId, ModerationTarget target, String snapshot, String postContent,
                        List<DocumentInput> documents, int missingDocuments) {
            this(reportId, target, snapshot, postContent, documents, missingDocuments,
                    ModerationPromptService.VERSION);
        }
    }

    @Transactional(readOnly = true)
    public JobInput load(String reportId) {
        AiModerationReport report = reports.findById(reportId).orElseThrow();
        if (!report.getProvider().equals(settings.getProvider())
                || !report.getModel().equals(settings.getModel())
                || !ModerationPromptService.supports(report.getPromptVersion())) return null;
        if (report.getTargetType() == ModerationTarget.POST) {
            var post = posts.findById(report.getPostVersionId()).orElseThrow();
            if (post.getPost().getLatestVersion() == null
                    || !post.getPost().getLatestVersion().getId().equals(post.getId())) return null;
            String snapshot = snapshots.post(post);
            if (!snapshot.equals(report.getSnapshotHash())) return null;
            List<DocumentInput> inputs = new ArrayList<>();
            int linkedDocuments = post.getDocuments().size();
            post.getDocuments().forEach(link -> {
                DocumentVersion version = link.getDocument().getLatestVersion();
                if (version != null) inputs.add(new DocumentInput(version, metadata(version)));
            });
            return new JobInput(reportId, ModerationTarget.POST, snapshot, post.getContent(), inputs,
                    linkedDocuments - inputs.size(), report.getPromptVersion());
        }
        DocumentVersion version = documents.findById(report.getDocumentVersionId()).orElseThrow();
        if (version.getDocument().getLatestVersion() == null
                || !version.getDocument().getLatestVersion().getId().equals(version.getId())) return null;
        String snapshot = snapshots.document(version);
        if (!snapshot.equals(report.getSnapshotHash())) return null;
        return new JobInput(reportId, ModerationTarget.DOCUMENT, snapshot, null,
                List.of(new DocumentInput(version, metadata(version))), 0, report.getPromptVersion());
    }

    @Transactional(readOnly = true)
    public boolean stillCurrent(String reportId) {
        return load(reportId) != null;
    }

    private static Map<String, Object> metadata(DocumentVersion version) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("title", version.getTitle());
        values.put("description", version.getDescription());
        values.put("subject", version.getSubject().getName());
        values.put("documentType", version.getDocumentType().name());
        values.put("semester", version.getSemester() == null ? null : version.getSemester().name());
        values.put("academicYear", version.getAcademicYear());
        return values;
    }
}
