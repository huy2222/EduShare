package org.example.edushare.feature.aimoderation.service;

import java.util.List;
import java.util.Map;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.dto.response.ModerationReportResponse;
import org.example.edushare.feature.aimoderation.repository.AiModerationDocumentResultRepository;
import org.example.edushare.feature.aimoderation.entity.AiModerationReport;
import org.example.edushare.feature.aimoderation.repository.AiModerationReportRepository;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class ModerationAdminService {
    private final PostRepository posts;
    private final PostVersionRepository postVersions;
    private final DocumentRepository documents;
    private final AiModerationReportRepository reports;
    private final AiModerationDocumentResultRepository results;
    private final ModerationSnapshotService snapshots;
    private final ModerationQueueService queue;
    private final ModerationSettings settings;
    private final ObjectMapper mapper;

    public ModerationAdminService(PostRepository posts, PostVersionRepository postVersions, DocumentRepository documents,
            AiModerationReportRepository reports, AiModerationDocumentResultRepository results,
            ModerationSnapshotService snapshots, ModerationQueueService queue,
            ModerationSettings settings, ObjectMapper mapper) {
        this.posts = posts; this.postVersions = postVersions; this.documents = documents; this.reports = reports;
        this.results = results; this.snapshots = snapshots; this.queue = queue;
        this.settings = settings; this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public ModerationReportResponse post(String postId) {
        var post = posts.findDetailedById(postId).orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        var version = post.getLatestVersion();
        if (version == null) return null;
        String fingerprint = snapshots.post(version);
        return reports.findByPostVersionIdOrderByCreatedAtDesc(version.getId()).stream()
                .filter(item -> item.getSnapshotHash().equals(fingerprint))
                .findFirst().map(this::toResponse).orElse(null);
    }

    @Transactional(readOnly = true)
    public ModerationReportResponse document(String documentId) {
        var document = documents.findDetailedById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
        var version = document.getLatestVersion();
        if (version == null) return null;
        String fingerprint = snapshots.document(version);
        return reports.findByDocumentVersionIdOrderByCreatedAtDesc(version.getId()).stream()
                .filter(item -> item.getSnapshotHash().equals(fingerprint))
                .findFirst().map(this::toResponse).orElse(null);
    }

    @Transactional(readOnly = true)
    public ModerationReportResponse postReport(String postId, String reportId) {
        posts.findDetailedById(postId).orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        var report = reports.findById(reportId).orElseThrow(() -> new AppException(ErrorCode.INVALID_REQUEST));
        boolean belongs = postVersions.findAllByPostIdOrderByVersionNumberDesc(postId).stream()
                .anyMatch(version -> version.getId().equals(report.getPostVersionId())
                        || version.getDocuments().stream().anyMatch(link -> link.getDocumentVersion() != null
                                && link.getDocumentVersion().getId().equals(report.getDocumentVersionId())));
        if (!belongs) throw new AppException(ErrorCode.INVALID_REQUEST);
        return toResponse(report);
    }

    @Transactional
    public ModerationReportResponse reanalyzePost(String postId) {
        requireEnabled();
        var post = posts.findDetailedById(postId).orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        if (post.getLatestVersion() == null) throw new AppException(ErrorCode.INVALID_REQUEST);
        var report = queue.reanalyzePost(post.getLatestVersion().getId());
        if (report == null) throw new AppException(ErrorCode.INVALID_REQUEST);
        return toResponse(report);
    }

    @Transactional
    public ModerationReportResponse reanalyzeDocument(String documentId) {
        requireEnabled();
        var document = documents.findDetailedById(documentId)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
        if (document.getLatestVersion() == null) throw new AppException(ErrorCode.INVALID_REQUEST);
        var report = queue.reanalyzeDocument(document.getLatestVersion().getId());
        if (report == null) throw new AppException(ErrorCode.INVALID_REQUEST);
        return toResponse(report);
    }

    private void requireEnabled() {
        if (!settings.isEnabled()) throw new AppException(ErrorCode.INVALID_REQUEST);
    }

    private ModerationReportResponse toResponse(AiModerationReport report) {
        var items = results.findByReportId(report.getId()).stream().map(item ->
                new ModerationReportResponse.DocumentResult(item.getDocumentVersionId(),
                        item.getModelUsed(),
                        item.getPdfSha256(), item.getPdfPages(), item.isSentToProvider(),
                        item.getStatus(), item.getRiskLevel(), item.getSummary(),
                        parse(item.getChecksJson()), parse(item.getFindingsJson()),
                        item.getRecommendation(), item.getLimitations())).toList();
        return new ModerationReportResponse(report.getId(), report.getTargetType().name(),
                report.getProvider(), report.getModel(), report.getModelUsed(), report.getPromptVersion(),
                report.getStatus(), report.getRiskLevel(), report.getSummary(),
                parse(report.getChecksJson()), parse(report.getFindingsJson()),
                report.getRecommendation(), items.stream().map(item -> Map.of(
                        "documentVersionId", item.documentVersionId(),
                        "sentToProvider", item.sentToProvider(), "status", item.status().name())).toList(),
                report.getLimitations(),
                report.getErrorMessage(), report.getInputTokens(), report.getOutputTokens(),
                report.getProcessingMillis(), report.getCreatedAt(), report.getUpdatedAt(), items,
                report.getContentStatus() == null ? null
                        : new ModerationReportResponse.ContentResult(report.getContentStatus(),
                        report.getContentRiskLevel(), report.getContentSummary(),
                        parse(report.getContentChecksJson()), parse(report.getContentFindingsJson()),
                        report.getContentRecommendation(), report.getContentModelUsed()));
    }

    private Object parse(String json) { return json == null ? null : mapper.readValue(json, Object.class); }
}
