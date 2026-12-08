package org.example.edushare.feature.aimoderation.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.document.PdfPreparationService;
import org.example.edushare.feature.aimoderation.document.PreparedPdf;
import org.example.edushare.feature.aimoderation.domain.ModerationResult;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Check;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Risk;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Status;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Target;
import org.example.edushare.feature.aimoderation.prompt.ModerationPromptService;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities.Capability;
import org.example.edushare.feature.aimoderation.provider.ProviderFailure;
import org.example.edushare.feature.aimoderation.provider.ProviderRegistry;
import org.example.edushare.feature.aimoderation.service.ModerationJobDataService.DocumentInput;
import org.example.edushare.feature.aimoderation.service.ModerationJobDataService.JobInput;
import org.springframework.stereotype.Service;

@Service
public class ModerationProcessingService {
    public record DocumentOutcome(String documentVersionId, String pdfSha256, Integer pages,
                                  boolean sent, Status status, Risk risk, ModerationResult result,
                                  String limitation) {}
    public record Outcome(Status status, Risk risk, String summary, Map<String, Check> checks,
                          List<ModerationResult.Finding> findings, String recommendation,
                          String limitation, Integer inputTokens, Integer outputTokens,
                          List<DocumentOutcome> documents, String modelUsed) {
        public Outcome(Status status, Risk risk, String summary, Map<String, Check> checks,
                       List<ModerationResult.Finding> findings, String recommendation,
                       String limitation, Integer inputTokens, Integer outputTokens,
                       List<DocumentOutcome> documents) {
            this(status, risk, summary, checks, findings, recommendation, limitation,
                    inputTokens, outputTokens, documents, null);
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
                store.finish(reportId, attempt, new Outcome(Status.SKIPPED, Risk.UNKNOWN, null,
                        Map.of(), List.of(), null, "Nội dung hoặc cấu hình AI đã thay đổi; cần phân tích lại",
                        null, null, List.of()), elapsed(started));
                return;
            }
            Outcome outcome = analyze(input);
            if (!data.stillCurrent(reportId)) outcome = new Outcome(Status.SKIPPED, Risk.UNKNOWN,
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
        if (input.missingDocuments() > 0) {
            limitations.add(input.missingDocuments() + " tài liệu đính kèm không có phiên bản hiện hành");
        }
        if (input.target() == Target.POST && input.documents().isEmpty()
                && input.missingDocuments() == 0) {
            if (!capability.supports(Capability.TEXT_INPUT) || input.postContent() == null
                    || input.postContent().isBlank()) {
                limitations.add("Không có văn bản hoặc mô hình không hỗ trợ văn bản");
            } else {
                valid.add(provider.analyzeText(settings.getModel(), prompts.system(),
                        prompts.user(Map.of("postContent", input.postContent()))));
            }
        }
        for (DocumentInput document : input.documents()) {
            String versionId = document.version().getId();
            PreparedPdf pdf;
            try {
                pdf = pdfs.prepare(document.version(), capability);
            } catch (PdfPreparationService.PdfUnavailable unavailable) {
                Status status = unavailable.getMessage().contains("chưa quét") ? Status.SKIPPED : Status.UNSUPPORTED;
                documentOutcomes.add(new DocumentOutcome(versionId, null, null, false, status,
                        Risk.UNKNOWN, null, unavailable.getMessage()));
                limitations.add(unavailable.getMessage());
                continue;
            } catch (PdfPreparationService.PdfFetchFailure unavailable) {
                throw new ProviderFailure(true, unavailable);
            }
            Map<String, Object> metadata = new LinkedHashMap<>(document.metadata());
            if (input.postContent() != null) metadata.put("postContent", input.postContent());
            try {
                ModerationResult result = provider.analyzePdf(settings.getModel(), prompts.system(),
                        prompts.user(metadata), pdf.bytes());
                if (result.findings().stream().anyMatch(item -> item.pageNumber() != null
                        && item.pageNumber() > pdf.pages())) throw new IllegalArgumentException("Invalid page number");
                valid.add(result);
                documentOutcomes.add(new DocumentOutcome(versionId, pdf.sha256(), pdf.pages(),
                        true, Status.COMPLETED, risks.evaluate(List.of(result), false), result,
                        "Đã gửi toàn bộ PDF; AI không xác nhận mức bao phủ từng trang"));
            } catch (ProviderFailure failure) {
                if (failure.retryable()) throw failure;
                documentOutcomes.add(new DocumentOutcome(versionId, pdf.sha256(), pdf.pages(),
                        true, Status.FAILED, Risk.UNKNOWN, null, "Dịch vụ AI không phân tích được PDF"));
                limitations.add("Một tài liệu không được AI phân tích");
            } catch (IllegalArgumentException invalid) {
                documentOutcomes.add(new DocumentOutcome(versionId, pdf.sha256(), pdf.pages(),
                        true, Status.FAILED, Risk.UNKNOWN, null, "Kết quả AI không hợp lệ"));
                limitations.add("Một kết quả AI không hợp lệ");
            }
        }
        if (valid.isEmpty() && input.target() == Target.POST && input.postContent() != null
                && !input.postContent().isBlank() && capability.supports(Capability.TEXT_INPUT)) {
            valid.add(provider.analyzeText(settings.getModel(), prompts.system(),
                    prompts.user(Map.of("postContent", input.postContent()))));
            limitations.add("Chỉ phân tích được nội dung bài viết; tài liệu cần xem thủ công");
        }
        if (valid.isEmpty()) {
            Status status = documentOutcomes.stream().anyMatch(item -> item.status() == Status.FAILED)
                    ? Status.FAILED : documentOutcomes.stream().anyMatch(item -> item.status() == Status.UNSUPPORTED)
                    ? Status.UNSUPPORTED : Status.SKIPPED;
            return new Outcome(status, Risk.UNKNOWN, null, Map.of(), List.of(), null,
                    String.join("; ", limitations), null, null, documentOutcomes);
        }
        boolean incomplete = !limitations.isEmpty() || documentOutcomes.stream()
                .anyMatch(item -> item.status() != Status.COMPLETED);
        Map<String, Check> checks = new LinkedHashMap<>();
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
        return new Outcome(incomplete ? Status.PARTIAL : Status.COMPLETED,
                risks.evaluate(valid, incomplete), String.join("\n", summaries), checks,
                findings, String.join("\n", recommendations),
                String.join("; ", limitations), hasInput ? inputTokens : null,
                hasOutput ? outputTokens : null, documentOutcomes,
                usedModels.size() == 1 ? usedModels.get(0) : null);
    }

    private static int rank(Check check) {
        return switch (check) { case FAIL -> 5; case WARNING -> 4; case UNKNOWN -> 3;
            case PASS -> 2; case NOT_APPLICABLE -> 1; };
    }
    private static long elapsed(long started) { return (System.nanoTime() - started) / 1_000_000; }
}
