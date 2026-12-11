package org.example.edushare.feature.document.dto.response;

import lombok.Builder;
import lombok.Value;
import org.example.edushare.feature.document.entity.DocumentVersion;

import java.time.LocalDateTime;

@Value
@Builder
public class DocumentVersionResponse {
    String id;
    String documentId;
    Integer versionNumber;
    String title;
    String description;
    String subjectCode;
    String subjectName;
    String fileName;
    Long fileSize;
    String fileType;
    String documentType;
    String status;
    String scanStatus;
    String rejectionReason;
    String reviewedBy;
    LocalDateTime reviewedAt;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;

    public static DocumentVersionResponse from(DocumentVersion version) {
        var subject = version.getSubject();
        var reviewer = version.getReviewedBy();
        return DocumentVersionResponse.builder()
                .id(version.getId())
                .documentId(version.getDocument().getId())
                .versionNumber(version.getVersionNumber())
                .title(version.getTitle())
                .description(version.getDescription())
                .subjectCode(subject == null ? null : subject.getCode())
                .subjectName(subject == null ? null : subject.getName())
                .fileName(version.getFileName())
                .fileSize(version.getFileSize())
                .fileType(version.getFileType() == null ? null : version.getFileType().name())
                .documentType(version.getDocumentType() == null ? null : version.getDocumentType().name())
                .status(version.getStatus() == null ? null : version.getStatus().name())
                .scanStatus(version.getScanStatus() == null ? null : version.getScanStatus().name())
                .rejectionReason(version.getRejectionReason())
                .reviewedBy(reviewer == null ? null : reviewer.getProfile() == null
                        || reviewer.getProfile().getFullName() == null
                        || reviewer.getProfile().getFullName().isBlank()
                        ? reviewer.getEmail() : reviewer.getProfile().getFullName())
                .reviewedAt(version.getReviewedAt())
                .createdAt(version.getCreatedAt())
                .updatedAt(version.getUpdatedAt())
                .build();
    }
}
