package org.example.edushare.feature.aimoderation.service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.entity.ModerationRisk;
import org.example.edushare.feature.aimoderation.entity.ModerationStatus;
import org.example.edushare.feature.aimoderation.entity.AiModerationDocumentResult;
import org.example.edushare.feature.aimoderation.repository.AiModerationDocumentResultRepository;
import org.example.edushare.feature.aimoderation.repository.AiModerationReportRepository;
import org.example.edushare.feature.aimoderation.service.ModerationProcessingService.DocumentOutcome;
import org.example.edushare.feature.aimoderation.service.ModerationProcessingService.Outcome;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class ModerationJobStore {
    private final AiModerationReportRepository reports;
    private final AiModerationDocumentResultRepository documents;
    private final ModerationSettings settings;
    private final ObjectMapper mapper;

    public ModerationJobStore(AiModerationReportRepository reports,
                              AiModerationDocumentResultRepository documents,
                              ModerationSettings settings, ObjectMapper mapper) {
        this.reports = reports; this.documents = documents;
        this.settings = settings; this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<String> ready(int count) {
        return reports.ready(ModerationStatus.PENDING, LocalDateTime.now(), PageRequest.of(0, count))
                .stream().map(item -> item.getId()).toList();
    }

    @Transactional
    public int claim(String id) {
        if (reports.claim(id, ModerationStatus.PENDING, ModerationStatus.PROCESSING, LocalDateTime.now()) == 0) return 0;
        return reports.findById(id).orElseThrow().getAttempts();
    }

    @Transactional
    public void requeueStale() {
        reports.requeueStale(ModerationStatus.PENDING, ModerationStatus.PROCESSING, LocalDateTime.now().minusMinutes(30));
    }

    @Transactional
    public void finish(String id, int attempt, Outcome outcome, long millis) {
        var report = reports.findById(id).orElseThrow();
        if (report.getStatus() != ModerationStatus.PROCESSING || report.getAttempts() != attempt) return;
        report.setStatus(outcome.status());
        report.setRiskLevel(outcome.risk());
        report.setSummary(outcome.summary());
        report.setChecksJson(mapper.writeValueAsString(outcome.checks()));
        report.setFindingsJson(mapper.writeValueAsString(outcome.findings()));
        report.setRecommendation(outcome.recommendation());
        report.setLimitations(outcome.limitation());
        report.setInputTokens(outcome.inputTokens());
        report.setOutputTokens(outcome.outputTokens());
        report.setModelUsed(outcome.modelUsed());
        report.setContentStatus(outcome.contentStatus());
        report.setContentRiskLevel(outcome.contentRisk());
        report.setContentSummary(outcome.contentResult() == null ? null : outcome.contentResult().summary());
        report.setContentChecksJson(outcome.contentResult() == null ? null
                : mapper.writeValueAsString(outcome.contentResult().checks()));
        report.setContentFindingsJson(outcome.contentResult() == null ? null
                : mapper.writeValueAsString(outcome.contentResult().findings()));
        report.setContentRecommendation(outcome.contentResult() == null ? null
                : outcome.contentResult().recommendation());
        report.setContentModelUsed(outcome.contentResult() == null ? null
                : outcome.contentResult().modelUsed());
        report.setProcessingMillis(millis);
        report.setClaimedAt(null);
        report.setErrorMessage(null);
        report.setScopeJson(mapper.writeValueAsString(outcome.documents().stream().map(item -> Map.of(
                "documentVersionId", item.documentVersionId(), "sentToProvider", item.sent(),
                "status", item.status().name())).toList()));
        reports.save(report);
        documents.deleteByReportId(id);
        for (DocumentOutcome item : outcome.documents()) {
            AiModerationDocumentResult row = new AiModerationDocumentResult();
            row.setReportId(id);
            row.setDocumentVersionId(item.documentVersionId());
            row.setPdfSha256(item.pdfSha256());
            row.setPdfPages(item.pages());
            row.setSentToProvider(item.sent());
            row.setStatus(item.status());
            row.setRiskLevel(item.risk());
            row.setModelUsed(item.result() == null ? null : item.result().modelUsed());
            row.setSummary(item.result() == null ? null : item.result().summary());
            row.setChecksJson(item.result() == null ? null : mapper.writeValueAsString(item.result().checks()));
            row.setFindingsJson(item.result() == null ? null : mapper.writeValueAsString(item.result().findings()));
            row.setRecommendation(item.result() == null ? null : item.result().recommendation());
            row.setLimitations(item.limitation());
            documents.save(row);
        }
    }

    @Transactional
    public void fail(String id, int attempt, boolean retryable, long millis) {
        var report = reports.findById(id).orElseThrow();
        if (report.getStatus() != ModerationStatus.PROCESSING || report.getAttempts() != attempt) return;
        boolean retry = retryable && attempt <= settings.getMaxRetries();
        report.setStatus(retry ? ModerationStatus.PENDING : ModerationStatus.FAILED);
        report.setRiskLevel(ModerationRisk.UNKNOWN);
        report.setErrorMessage(retry ? "Dịch vụ AI tạm thời không sẵn sàng" : "Không thể hoàn tất phân tích AI");
        report.setLimitations(report.getErrorMessage());
        report.setClaimedAt(null);
        report.setNextAttemptAt(retry ? LocalDateTime.now().plusSeconds(Math.min(60, 1L << Math.min(attempt, 5))) : null);
        report.setProcessingMillis(millis);
        reports.save(report);
    }
}
