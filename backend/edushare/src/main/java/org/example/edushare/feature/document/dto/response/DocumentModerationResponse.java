package org.example.edushare.feature.document.dto.response;

import lombok.Builder;
import lombok.Value;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;

import java.time.LocalDateTime;
import java.util.UUID;

@Value
@Builder
public class DocumentModerationResponse {
    UUID id;
    String title;
    String description;
    String objectKey;
    String fileName;
    Long fileSize;
    String fileType;
    String documentType;
    String status;
    String scanStatus;
    String previewStatus;
    String previewError;
    LocalDateTime createdAt;
    Long viewCount;
    Long downloadCount;
    String uploaderId;
    String uploaderName;
    String uploaderEmail;
    String subjectCode;
    String subjectName;
    String facultyName;
    String majorName;
    String semester;
    String academicYear;

    public static DocumentModerationResponse from(Document document) {
        var uploader = document.getUploader();
        DocumentVersion version = document.getLatestVersion();
        var subject = version == null ? document.getSubject() : version.getSubject();
        return DocumentModerationResponse.builder()
                .id(document.getId())
                .title(version == null ? document.getTitle() : version.getTitle())
                .description(version == null ? document.getDescription() : version.getDescription())
                .objectKey(version == null ? document.getFileUrl() : version.getFileUrl())
                .fileName(version == null ? document.getFileName() : version.getFileName())
                .fileSize(version == null ? document.getFileSize() : version.getFileSize())
                .fileType((version == null ? document.getFileType() : version.getFileType()) == null ? null
                        : (version == null ? document.getFileType() : version.getFileType()).name())
                .documentType((version == null ? document.getDocumentType() : version.getDocumentType()) == null ? null
                        : (version == null ? document.getDocumentType() : version.getDocumentType()).name())
                .status(version == null ? document.getStatus().name()
                        : moderationStatus(version.getStatus().name()))
                .scanStatus((version == null ? document.getScanStatus() : version.getScanStatus()).name())
                .previewStatus((version == null ? document.getPreviewStatus() : version.getPreviewStatus()).name())
                .previewError(version == null ? document.getPreviewError() : version.getPreviewError())
                .createdAt(version == null ? document.getCreatedAt() : version.getCreatedAt())
                .viewCount(document.getViewCount())
                .downloadCount(document.getDownloadCount())
                .uploaderId(uploader == null ? null : uploader.getId())
                .uploaderName(uploader == null || uploader.getProfile() == null
                        ? null : uploader.getProfile().getFullName())
                .uploaderEmail(uploader == null ? null : uploader.getEmail())
                .subjectCode(subject == null ? null : subject.getCode())
                .subjectName(subject == null ? null : subject.getName())
                .facultyName(subject == null || subject.getFaculty() == null
                        ? null : subject.getFaculty().getName())
                .majorName(uploader == null || uploader.getProfile() == null
                        || uploader.getProfile().getMajor() == null
                        ? null : uploader.getProfile().getMajor().getName())
                .semester(document.getSemester() == null ? null : document.getSemester().name())
                .academicYear(document.getAcademicYear())
                .build();
    }

    private static String moderationStatus(String status) {
        return "PENDING_REVIEW".equals(status) ? "PENDING" : status;
    }
}
