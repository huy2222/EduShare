package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Set;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.dto.PreparedPdf;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities.Capability;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.service.DocumentPreviewService;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

@ExtendWith(MockitoExtension.class)
class PdfPreparationServiceTest {
    @Mock R2StorageService storage;
    @Mock DocumentPreviewService previews;
    private ModerationSettings settings;
    private PdfPreparationService service;
    private final ProviderCapabilities capability = new ProviderCapabilities(
            Set.of(Capability.PDF_INPUT, Capability.FILE_UPLOAD), 50_000_000,
            1000, 1_000_000, 4096, Set.of("application/pdf"));

    @BeforeEach void setUp() {
        settings = new ModerationSettings();
        service = new PdfPreparationService(storage, previews, settings);
    }

    @Test void passesEntireScanLikePdfAfterCleanScan() throws Exception {
        byte[] bytes = pdf(2); // Image-only/scan-like pages have no extractable text.
        DocumentVersion version = version(FileType.PDF, ScanStatus.CLEAN);
        when(previews.resolvePreviewObjectKey(version)).thenReturn("documents/source.pdf");
        when(storage.getObjectBytes("documents/source.pdf"))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), bytes));
        PreparedPdf prepared = service.prepare(version, capability);
        assertEquals(2, prepared.pages());
        assertEquals(bytes.length, prepared.bytes().length);
        assertEquals(64, prepared.sha256().length());
    }

    @Test void acceptsDirectPdfInputWithoutSeparateFileUploadCapability() throws Exception {
        byte[] bytes = pdf(1);
        DocumentVersion version = version(FileType.PDF, ScanStatus.CLEAN);
        when(previews.resolvePreviewObjectKey(version)).thenReturn("documents/source.pdf");
        when(storage.getObjectBytes("documents/source.pdf"))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), bytes));
        ProviderCapabilities inlinePdf = new ProviderCapabilities(Set.of(Capability.PDF_INPUT),
                50_000_000, 1000, 1_000_000, 4096, Set.of("application/pdf"));
        assertEquals(bytes.length, service.prepare(version, inlinePdf).bytes().length);
    }

    @Test void neverReadsUnscannedFile() {
        DocumentVersion version = version(FileType.PDF, ScanStatus.PENDING);
        assertThrows(PdfPreparationService.PdfUnavailable.class, () -> service.prepare(version, capability));
        verify(previews, never()).resolvePreviewObjectKey(version);
    }

    @Test void usesOfficePreviewAndRejectsPageLimit() throws Exception {
        DocumentVersion version = version(FileType.DOCX, ScanStatus.CLEAN);
        when(previews.resolvePreviewObjectKey(version)).thenReturn("previews/version.pdf");
        when(storage.getObjectBytes("previews/version.pdf"))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), pdf(2)));
        settings.setMaxPdfPages(1);
        var error = assertThrows(PdfPreparationService.PdfUnavailable.class,
                () -> service.prepare(version, capability));
        assertTrue(error.getMessage().contains("số trang"));
    }

    @Test void rejectsMalformedPdf() {
        DocumentVersion version = version(FileType.PDF, ScanStatus.CLEAN);
        when(previews.resolvePreviewObjectKey(version)).thenReturn("documents/source.pdf");
        when(storage.getObjectBytes("documents/source.pdf"))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), new byte[]{1, 2, 3}));
        assertThrows(PdfPreparationService.PdfUnavailable.class, () -> service.prepare(version, capability));
    }

    private static DocumentVersion version(FileType type, ScanStatus scan) {
        return DocumentVersion.builder().id("version").fileType(type).fileName("source.pdf")
                .fileUrl("documents/source.pdf").fileSize(1000L).scanStatus(scan)
                .previewStatus(PreviewStatus.AVAILABLE).build();
    }

    private static byte[] pdf(int pages) throws IOException {
        try (var document = new PDDocument(); var output = new ByteArrayOutputStream()) {
            for (int i = 0; i < pages; i++) document.addPage(new PDPage());
            document.save(output);
            return output.toByteArray();
        }
    }
}
