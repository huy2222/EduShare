package org.example.edushare.feature.chat.dto.response;

import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.ScanStatus;

public record SharedDocumentCard(
        String id,
        String title,
        String subjectCode,
        String subjectName,
        String fileType,
        Long fileSize,
        boolean available
) {
    public static boolean isAvailable(Document document) {
        if (document == null || document.getStatus() != DocumentStatus.PUBLISHED) {
            return false;
        }
        DocumentVersion published = document.getPublishedVersion();
        return published != null
                && published.getStatus() == DocumentVersionStatus.APPROVED
                && published.getScanStatus() == ScanStatus.CLEAN;
    }

    public static SharedDocumentCard from(Document document) {
        if (document == null) {
            return null;
        }
        boolean available = isAvailable(document);
        DocumentVersion version = document.getPublishedVersion() != null
                ? document.getPublishedVersion()
                : document.getLatestVersion();
        var subject = version == null ? null : version.getSubject();
        return new SharedDocumentCard(
                document.getId(),
                available && version != null ? version.getTitle() : "Tài liệu hiện không khả dụng",
                subject == null ? null : subject.getCode(),
                subject == null ? null : subject.getName(),
                version == null || version.getFileType() == null ? null : version.getFileType().name(),
                version == null ? null : version.getFileSize(),
                available
        );
    }
}
