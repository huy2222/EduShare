package org.example.edushare.feature.aimoderation.service;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.apache.pdfbox.Loader;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.dto.PreparedPdf;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities.Capability;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.service.DocumentPreviewService;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.stereotype.Component;

@Component
public class PdfPreparationService {
    private final R2StorageService storage;
    private final DocumentPreviewService previews;
    private final ModerationSettings settings;

    public PdfPreparationService(R2StorageService storage, DocumentPreviewService previews,
                                 ModerationSettings settings) {
        this.storage = storage;
        this.previews = previews;
        this.settings = settings;
    }

    public PreparedPdf prepare(DocumentVersion version, ProviderCapabilities capability) {
        if (version.getScanStatus() != ScanStatus.CLEAN) throw new PdfUnavailable("Tài liệu chưa quét sạch mã độc");
        if (!capability.supports(Capability.PDF_INPUT)
                || !capability.mimeTypes().contains("application/pdf")) {
            throw new PdfUnavailable("Mô hình không hỗ trợ PDF trực tiếp");
        }
        String key = previews.resolvePreviewObjectKey(version);
        if (key == null) throw new PdfUnavailable("Bản PDF của phiên bản này chưa sẵn sàng");
        long limit = Math.min((long) settings.getMaxFileSizeMb() * 1024 * 1024, capability.maxFileBytes());
        if (version.getFileSize() != null && version.getFileSize() > limit && key.equals(version.getFileUrl())) {
            throw new PdfUnavailable("PDF vượt giới hạn dung lượng");
        }
        byte[] bytes;
        try {
            bytes = storage.getObjectBytes(key).asByteArray();
        } catch (RuntimeException exception) {
            throw new PdfFetchFailure(exception);
        }
        if (bytes.length < 5 || bytes.length > limit || bytes[0] != '%' || bytes[1] != 'P'
                || bytes[2] != 'D' || bytes[3] != 'F' || bytes[4] != '-') {
            throw new PdfUnavailable("PDF không hợp lệ hoặc vượt giới hạn dung lượng");
        }
        try (var pdf = Loader.loadPDF(bytes)) {
            if (pdf.isEncrypted() || pdf.getNumberOfPages() < 1) throw new PdfUnavailable("PDF bị mã hóa hoặc không có trang");
            int pages = pdf.getNumberOfPages();
            if (pages > Math.min(settings.getMaxPdfPages(), capability.maxPdfPages())) {
                throw new PdfUnavailable("PDF vượt giới hạn số trang");
            }
            return new PreparedPdf(bytes, sha256(bytes), pages);
        } catch (IOException exception) {
            throw new PdfUnavailable("PDF bị mã hóa hoặc không đọc được");
        }
    }

    public static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    public static class PdfUnavailable extends RuntimeException {
        public PdfUnavailable(String reason) { super(reason); }
    }
    public static class PdfFetchFailure extends RuntimeException {
        public PdfFetchFailure(Throwable cause) { super(cause); }
    }
}
