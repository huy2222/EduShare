package org.example.edushare.feature.document.dto.response;

import lombok.Builder;
import lombok.Value;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;

import java.util.UUID;

@Value
@Builder
public class DocumentScanStatusResponse {
    UUID id;
    String title;
    String scanStatus;
    String documentStatus;

    public static DocumentScanStatusResponse from(Document document) {
        DocumentVersion version = document.getLatestVersion();
        return DocumentScanStatusResponse.builder()
                .id(document.getId())
                .title(version == null ? document.getTitle() : version.getTitle())
                .scanStatus((version == null ? document.getScanStatus() : version.getScanStatus()).name())
                .documentStatus(version == null ? document.getStatus().name() : version.getStatus().name())
                .build();
    }
}
