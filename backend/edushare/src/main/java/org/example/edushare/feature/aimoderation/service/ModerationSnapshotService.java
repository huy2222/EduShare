package org.example.edushare.feature.aimoderation.service;

import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import org.example.edushare.feature.aimoderation.document.PdfPreparationService;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.post.entity.PostVersion;
import org.springframework.stereotype.Component;

@Component
public class ModerationSnapshotService {
    public String document(DocumentVersion version) {
        return PdfPreparationService.sha256((version.getId()
                + "|" + version.getTitle() + "|" + version.getDescription()
                + "|" + version.getSubject().getId() + "|" + version.getDocumentType()
                + "|" + version.getFileUrl() + "|" + version.getFileSize()
                + "|" + version.getScanStatus()
                + "|" + version.getPreviewFileUrl() + "|" + version.getPreviewStatus())
                .getBytes(StandardCharsets.UTF_8));
    }

    public String post(PostVersion version) {
        StringBuilder value = new StringBuilder(version.getId()).append('|').append(version.getContent());
        version.getDocuments().stream()
                .sorted(Comparator.comparing(link -> link.getDocument().getId()))
                .forEach(link -> {
                    value.append('|').append(link.getDocument().getId()).append('|');
                    DocumentVersion document = link.getDocument().getLatestVersion();
                    value.append(document == null ? "missing" : document(document));
                });
        return PdfPreparationService.sha256(value.toString().getBytes(StandardCharsets.UTF_8));
    }
}
