package org.example.edushare.feature.aimoderation.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.dto.PreparedPdf;
import org.example.edushare.feature.aimoderation.dto.ModerationResult;
import org.example.edushare.feature.aimoderation.entity.ModerationCheck;
import org.example.edushare.feature.aimoderation.entity.ModerationRisk;
import org.example.edushare.feature.aimoderation.entity.ModerationStatus;
import org.example.edushare.feature.aimoderation.entity.ModerationTarget;
import org.example.edushare.feature.aimoderation.service.ModerationJobDataService.DocumentInput;
import org.example.edushare.feature.aimoderation.service.ModerationJobDataService.JobInput;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities.Capability;
import org.example.edushare.feature.aimoderation.provider.ProviderFailure;
import org.example.edushare.feature.aimoderation.provider.ProviderRegistry;
import org.springframework.stereotype.Service;

@Service
public class ModerationProcessingService {
    private static final int MAX_REPORT_SUMMARY_CHARS = 14_000;
    public record DocumentOutcome(String documentVersionId, String pdfSha256, Integer pages,
                                  boolean sent, ModerationStatus status, ModerationRisk risk, ModerationResult result,
                                  String limitation) {}
    public record Outcome(ModerationStatus status, ModerationRisk risk, String summary, Map<String, ModerationCheck> checks,
                          List<ModerationResult.Finding> findings, String recommendation,
                          String limitation, Integer inputTokens, Integer outputTokens,
                          List<DocumentOutcome> documents, String modelUsed,
                          ModerationResult contentResult, ModerationStatus contentStatus,
                          ModerationRisk contentRisk) {
        public Outcome(ModerationStatus status, ModerationRisk risk, String summary, Map<String, ModerationCheck> checks,
                       List<ModerationResult.Finding> findings, String recommendation,
                       String limitation, Integer inputTokens, Integer outputTokens,
                       List<DocumentOutcome> documents) {
            this(status, risk, summary, checks, findings, recommendation, limitation,
                    inputTokens, outputTokens, documents, null, null, null, null);
        }
        public Outcome(ModerationStatus status, ModerationRisk risk, String summary, Map<String, ModerationCheck> checks,
                       List<ModerationResult.Finding> findings, String recommendation,
                       String limitation, Integer inputTokens, Integer outputTokens,
                       List<DocumentOutcome> documents, String modelUsed) {
            this(status, risk, summary, checks, findings, recommendation, limitation,
                    inputTokens, outputTokens, documents, modelUsed, null, null, null);
        }
    }

    private final ModerationSettings settings;
    private final ProviderRegistry registry;
    private final ModerationPromptService prompts;
    private final PdfPreparationService pdfs;
    private final ModerationJobDataService data;
    private final RiskEvaluator risks;
    private final ModerationJobStore store;

    public ModerationProcessingService(ModerationSettings settings, ProviderRegistry registry,
                                       ModerationPromptService prompts, PdfPreparationService pdfs,
                                       ModerationJobDataService data, RiskEvaluator risks,
                                       ModerationJobStore store) {
        this.settings = settings; this.registry = registry; this.prompts = prompts;
        this.pdfs = pdfs; this.data = data; this.risks = risks; this.store = store;
    }

    public void process(String reportId, int attempt) {
        long started = System.nanoTime();
        try {
            JobInput input = data.load(reportId);
            if (input == null) {
                store.finish(reportId, attempt, new Outcome(ModerationStatus.SKIPPED, ModerationRisk.UNKNOWN, null,
                        Map.of(), List.of(), null, "Nội dung hoặc cấu hình AI đã thay đổi; cần phân tích lại",
                        null, null, List.of()), elapsed(started));
                return;
            }
            Outcome outcome = analyze(input);
            if (!data.stillCurrent(reportId)) outcome = new Outcome(ModerationStatus.SKIPPED, ModerationRisk.UNKNOWN,
                    null, Map.of(), List.of(), null,
                    "Nội dung đã thay đổi trong lúc AI xử lý", null, null, List.of());
            store.finish(reportId, attempt, outcome, elapsed(started));
        } catch (ProviderFailure failure) {
            store.fail(reportId, attempt, failure.retryable(), elapsed(started));
        } catch (RuntimeException failure) {
            store.fail(reportId, attempt, false, elapsed(started));
        }
    }

    private Outcome analyze(JobInput input) {
        var provider = registry.selected();
        var capability = provider.capabilities(settings.getModel());
        List<DocumentOutcome> documentOutcomes = new ArrayList<>();
        List<ModerationResult> valid = new ArrayList<>();
        List<String> limitations = new ArrayList<>();
        ModerationResult contentResult = null;
        ModerationStatus contentStatus = null;
        ModerationRisk contentRisk = null;
        if (input.missingDocuments() > 0) {
            limitations.add(input.missingDocuments() + " tài liệu đính kèm không có phiên bản hiện hành");
        }
        if (input.target() == ModerationTarget.POST) {
            if (!capability.supports(Capability.TEXT_INPUT) || input.postContent() == null
                    || input.postContent().isBlank()) {
                contentStatus = ModerationStatus.UNSUPPORTED;
                limitations.add("Không có văn bản hoặc mô hình không hỗ trợ văn bản");
            } else {
                try {
                    contentResult = provider.analyzeText(settings.getModel(), prompts.system(input.promptVersion()),
                            prompts.user(Map.of("postContent", input.postContent())));
                    contentStatus = ModerationStatus.COMPLETED;
                    contentRisk = risks.evaluate(List.of(contentResult), false);
                    valid.add(contentResult);
                } catch (ProviderFailure failure) {
                    if (failure.retryable()) throw failure;
                    contentStatus = ModerationStatus.FAILED;
                    limitations.add("Không thể phân tích văn bản bài viết");
                }
            }
        }
        for (DocumentInput document : input.documents()) {
            String versionId = document.version().getId();
            PreparedPdf pdf;
            try {
                pdf = pdfs.prepare(document.version(), capability);
            } catch (PdfPreparationService.PdfUnavailable unavailable) {
                ModerationStatus status = unavailable.getMessage().contains("chưa quét") ? ModerationStatus.SKIPPED : ModerationStatus.UNSUPPORTED;
                documentOutcomes.add(new DocumentOutcome(versionId, null, null, false, status,
                        ModerationRisk.UNKNOWN, null, unavailable.getMessage()));
                limitations.add(unavailable.getMessage());
                continue;
            } catch (PdfPreparationService.PdfFetchFailure unavailable) {
                throw new ProviderFailure(true, unavailable);
            }
            Map<String, Object> metadata = new LinkedHashMap<>(document.metadata());
            if (input.postContent() != null) metadata.put("postContent", input.postContent());
            try {
                ModerationResult result = provider.analyzePdf(settings.getModel(), prompts.system(input.promptVersion()),
                        prompts.user(metadata), pdf.bytes());
                if (result.findings().stream().anyMatch(item -> item.pageNumber() != null
                        && item.pageNumber() > pdf.pages())) throw new IllegalArgumentException("Invalid page number");
                valid.add(result);
                documentOutcomes.add(new DocumentOutcome(versionId, pdf.sha256(), pdf.pages(),
                        true, ModerationStatus.COMPLETED, risks.evaluate(List.of(result), false), result,
                        "Đã gửi toàn bộ PDF; AI không xác nhận mức bao phủ từng trang"));
            } catch (ProviderFailure failure) {
                if (failure.retryable()) throw failure;
                documentOutcomes.add(new DocumentOutcome(versionId, pdf.sha256(), pdf.pages(),
                        true, ModerationStatus.FAILED, ModerationRisk.UNKNOWN, null, "Dịch vụ AI không phân tích được PDF"));
                limitations.add("Một tài liệu không được AI phân tích");
            } catch (IllegalArgumentException invalid) {
                documentOutcomes.add(new DocumentOutcome(versionId, pdf.sha256(), pdf.pages(),
                        true, ModerationStatus.FAILED, ModerationRisk.UNKNOWN, null, "Kết quả AI không hợp lệ"));
                limitations.add("Một kết quả AI không hợp lệ");
            }
        }
        if (valid.isEmpty()) {
            ModerationStatus status = contentStatus == ModerationStatus.FAILED
                    || documentOutcomes.stream().anyMatch(item -> item.status() == ModerationStatus.FAILED)
                    ? ModerationStatus.FAILED : documentOutcomes.stream().anyMatch(item -> item.status() == ModerationStatus.UNSUPPORTED)
                    ? ModerationStatus.UNSUPPORTED : ModerationStatus.SKIPPED;
            return new Outcome(status, ModerationRisk.UNKNOWN, null, Map.of(), List.of(), null,
                    String.join("; ", limitations), null, null, documentOutcomes, null,
                    contentResult, contentStatus, contentRisk);
        }
        boolean incomplete = !limitations.isEmpty() || documentOutcomes.stream()
                .anyMatch(item -> item.status() != ModerationStatus.COMPLETED);
        Map<String, ModerationCheck> checks = new LinkedHashMap<>();
        List<ModerationResult.Finding> findings = new ArrayList<>();
        List<String> summaries = new ArrayList<>();
        List<String> recommendations = new ArrayList<>();
        int inputTokens = 0, outputTokens = 0;
        boolean hasInput = false, hasOutput = false;
        for (ModerationResult result : valid) {
            result.checks().forEach((name, check) -> checks.merge(name, check,
                    (left, right) -> rank(left) >= rank(right) ? left : right));
            findings.addAll(result.findings());
            summaries.add(result.summary());
            recommendations.add(result.recommendation());
            if (result.inputTokens() != null) { inputTokens += result.inputTokens(); hasInput = true; }
            if (result.outputTokens() != null) { outputTokens += result.outputTokens(); hasOutput = true; }
        }
        List<String> usedModels = valid.stream().map(ModerationResult::modelUsed)
                .filter(model -> model != null && !model.isBlank()).distinct().toList();
        return new Outcome(incomplete ? ModerationStatus.PARTIAL : ModerationStatus.COMPLETED,
                risks.evaluate(valid, incomplete), reportSummary(summaries), checks,
                findings, String.join("\n", recommendations),
                String.join("; ", limitations), hasInput ? inputTokens : null,
                hasOutput ? outputTokens : null, documentOutcomes,
                usedModels.size() == 1 ? usedModels.get(0) : null,
                contentResult, contentStatus, contentRisk);
    }

    private static String reportSummary(List<String> summaries) {
        String notice = "Xem tóm tắt đầy đủ của từng tài liệu trong phần phạm vi tài liệu.";
        StringBuilder combined = new StringBuilder();
        for (int index = 0; index < summaries.size(); index++) {
            String summary = summaries.get(index);
            int remainingNotice = index < summaries.size() - 1 ? notice.length() + 1 : 0;
            if (combined.length() + summary.length() + 1 + remainingNotice > MAX_REPORT_SUMMARY_CHARS) {
                if (!combined.isEmpty()) combined.append("\n");
                combined.append(notice);
                break;
            }
            if (!combined.isEmpty()) combined.append("\n");
            combined.append(summary);
        }
        return combined.toString();
    }

    private static int rank(ModerationCheck check) {
        return switch (check) { case FAIL -> 5; case WARNING -> 4; case UNKNOWN -> 3;
            case PASS -> 2; case NOT_APPLICABLE -> 1; };
    }
    private static long elapsed(long started) { return (System.nanoTime() - started) / 1_000_000; }
}
