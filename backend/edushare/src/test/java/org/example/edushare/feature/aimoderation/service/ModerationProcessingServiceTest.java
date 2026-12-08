package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.document.PdfPreparationService;
import org.example.edushare.feature.aimoderation.document.PreparedPdf;
import org.example.edushare.feature.aimoderation.domain.ModerationResult;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Check;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Risk;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Status;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Target;
import org.example.edushare.feature.aimoderation.prompt.ModerationPromptService;
import org.example.edushare.feature.aimoderation.provider.AiModerationProvider;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities.Capability;
import org.example.edushare.feature.aimoderation.provider.ProviderFailure;
import org.example.edushare.feature.aimoderation.provider.ProviderRegistry;
import org.example.edushare.feature.aimoderation.service.ModerationJobDataService.DocumentInput;
import org.example.edushare.feature.aimoderation.service.ModerationJobDataService.JobInput;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ModerationProcessingServiceTest {
    @Mock ProviderRegistry registry;
    @Mock AiModerationProvider provider;
    @Mock ModerationPromptService prompts;
    @Mock PdfPreparationService pdfs;
    @Mock ModerationJobDataService data;
    @Mock ModerationJobStore store;
    private ModerationProcessingService processor;
    private final ProviderCapabilities capability = new ProviderCapabilities(
            Set.of(Capability.TEXT_INPUT, Capability.PDF_INPUT, Capability.FILE_UPLOAD),
            20_000_000, 200, 1_000_000, 4096, Set.of("application/pdf"));

    @BeforeEach void setUp() {
        processor = new ModerationProcessingService(new ModerationSettings(), registry, prompts,
                pdfs, data, new RiskEvaluator(), store);
    }

    @Test void aggregatesMultipleDocumentsWithoutLettingPassHideFail() {
        DocumentVersion first = DocumentVersion.builder().id("one").build();
        DocumentVersion second = DocumentVersion.builder().id("two").build();
        when(data.load("r")).thenReturn(new JobInput("r", Target.POST, "hash", "post",
                List.of(new DocumentInput(first, Map.of("title", "one")),
                        new DocumentInput(second, Map.of("title", "two"))), 0));
        when(data.stillCurrent("r")).thenReturn(true);
        when(registry.selected()).thenReturn(provider);
        when(provider.capabilities(any())).thenReturn(capability);
        when(prompts.system()).thenReturn("system");
        when(prompts.user(any())).thenReturn("user");
        when(pdfs.prepare(eq(first), any())).thenReturn(new PreparedPdf(new byte[]{1}, "a", 1));
        when(pdfs.prepare(eq(second), any())).thenReturn(new PreparedPdf(new byte[]{2}, "b", 1));
        when(provider.analyzePdf(any(), any(), any(), any()))
                .thenReturn(result(Check.PASS).withModel("gemini-3.5-flash-lite"),
                        result(Check.FAIL).withModel("gemini-3.1-flash-lite"));
        processor.process("r", 1);
        ArgumentCaptor<ModerationProcessingService.Outcome> captured =
                ArgumentCaptor.forClass(ModerationProcessingService.Outcome.class);
        verify(store).finish(eq("r"), eq(1), captured.capture(), anyLong());
        assertEquals(Risk.HIGH, captured.getValue().risk());
        assertEquals(Check.FAIL, captured.getValue().checks().get("spam"));
        assertEquals(2, captured.getValue().documents().size());
        assertEquals(null, captured.getValue().modelUsed());
        assertEquals("gemini-3.5-flash-lite",
                captured.getValue().documents().get(0).result().modelUsed());
        assertEquals("gemini-3.1-flash-lite",
                captured.getValue().documents().get(1).result().modelUsed());
    }

    @Test void discardsAnalysisIfVersionChangedDuringCall() {
        when(data.load("r")).thenReturn(new JobInput("r", Target.POST, "old", "text", List.of(), 0));
        when(data.stillCurrent("r")).thenReturn(false);
        when(registry.selected()).thenReturn(provider);
        when(provider.capabilities(any())).thenReturn(capability);
        when(prompts.system()).thenReturn("system");
        when(prompts.user(any())).thenReturn("user");
        when(provider.analyzeText(any(), any(), any()))
                .thenReturn(result(Check.PASS).withModel("gemini-3.5-flash-lite"));
        processor.process("r", 1);
        ArgumentCaptor<ModerationProcessingService.Outcome> captured =
                ArgumentCaptor.forClass(ModerationProcessingService.Outcome.class);
        verify(store).finish(eq("r"), eq(1), captured.capture(), anyLong());
        assertEquals(Status.SKIPPED, captured.getValue().status());
        assertEquals(Risk.UNKNOWN, captured.getValue().risk());
    }

    @Test void retriesTemporaryProviderFailure() {
        when(data.load("r")).thenReturn(new JobInput("r", Target.POST, "hash", "text", List.of(), 0));
        when(registry.selected()).thenReturn(provider);
        when(provider.capabilities(any())).thenReturn(capability);
        when(prompts.system()).thenReturn("system");
        when(prompts.user(any())).thenReturn("user");
        when(provider.analyzeText(any(), any(), any()))
                .thenThrow(new ProviderFailure(true, new RuntimeException("rate limit")));
        processor.process("r", 1);
        verify(store).fail(eq("r"), eq(1), eq(true), anyLong());
        verify(store, never()).finish(any(), anyInt(), any(), anyLong());
    }

    @Test void missingAttachmentMakesTextOnlyReportPartial() {
        when(data.load("r")).thenReturn(new JobInput("r", Target.POST, "hash", "text", List.of(), 1));
        when(data.stillCurrent("r")).thenReturn(true);
        when(registry.selected()).thenReturn(provider);
        when(provider.capabilities(any())).thenReturn(capability);
        when(prompts.system()).thenReturn("system");
        when(prompts.user(any())).thenReturn("user");
        when(provider.analyzeText(any(), any(), any()))
                .thenReturn(result(Check.PASS).withModel("gemini-3.5-flash-lite"));
        processor.process("r", 1);
        ArgumentCaptor<ModerationProcessingService.Outcome> captured =
                ArgumentCaptor.forClass(ModerationProcessingService.Outcome.class);
        verify(store).finish(eq("r"), eq(1), captured.capture(), anyLong());
        assertEquals(Status.PARTIAL, captured.getValue().status());
        assertEquals(Risk.MEDIUM, captured.getValue().risk());
        assertEquals("gemini-3.5-flash-lite", captured.getValue().modelUsed());
    }

    @Test void retriesTemporaryPdfStorageFailure() {
        DocumentVersion version = DocumentVersion.builder().id("one").build();
        when(data.load("r")).thenReturn(new JobInput("r", Target.DOCUMENT, "hash", null,
                List.of(new DocumentInput(version, Map.of())), 0));
        when(registry.selected()).thenReturn(provider);
        when(provider.capabilities(any())).thenReturn(capability);
        when(pdfs.prepare(eq(version), any())).thenThrow(
                new PdfPreparationService.PdfFetchFailure(new RuntimeException("storage unavailable")));
        processor.process("r", 1);
        verify(store).fail(eq("r"), eq(1), eq(true), anyLong());
    }

    private ModerationResult result(Check check) {
        return new ModerationResult("summary", Map.of("spam", check), List.of(), "review", 10, 2);
    }
}
