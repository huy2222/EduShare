package org.example.edushare.feature.document.dto.response;

import lombok.Builder;
import lombok.Value;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;

import java.time.LocalDateTime;

@Value
@Builder
public class MyDocumentResponse {
    String id;
    String code;
    String title;
    String description;
    String subjectCode;
    String subjectName;
    String fileName;
    String fileType;
    Long fileSize;
    String documentType;
    String semester;
    String academicYear;
    String status;
    boolean published;
    String scanStatus;
    String moderationReason;
    Long downloadCount;
    Long viewCount;
    Double averageRating;
    Long ratingCount;
    Long commentCount;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;

    public static MyDocumentResponse from(Document document) {
        DocumentVersion version = document.getLatestVersion();
        var subject = version == null ? document.getSubject() : version.getSubject();
        String effectiveStatus = document.getStatus() == DocumentStatus.HIDDEN
                || document.getStatus() == DocumentStatus.DELETED
                || document.getStatus() == DocumentStatus.ARCHIVED
                ? document.getStatus().name()
                : (version == null || version.getStatus() == null
                        ? document.getStatus().name()
                        : version.getStatus().name());
        return MyDocumentResponse.builder()
                .id(document.getId())
                .code(subject == null ? null : subject.getCode())
                .title(version == null ? document.getTitle() : version.getTitle())
                .description(version == null ? document.getDescription() : version.getDescription())
                .subjectCode(subject == null ? null : subject.getCode())
                .subjectName(subject == null ? null : subject.getName())
                .fileName(version == null ? document.getFileName() : version.getFileName())
                .fileType((version == null ? document.getFileType() : version.getFileType()) == null ? null
                        : (version == null ? document.getFileType() : version.getFileType()).name())
                .fileSize(version == null ? document.getFileSize() : version.getFileSize())
                .documentType((version == null ? document.getDocumentType() : version.getDocumentType()) == null ? null
                        : (version == null ? document.getDocumentType() : version.getDocumentType()).name())
                .semester((version == null ? document.getSemester() : version.getSemester()) == null ? null
                        : (version == null ? document.getSemester() : version.getSemester()).name())
                .academicYear(version == null ? document.getAcademicYear() : version.getAcademicYear())
                .status(effectiveStatus)
                .published(document.getStatus() == DocumentStatus.PUBLISHED
                        && (document.getPublishedVersion() != null || version == null))
                .scanStatus((version == null ? document.getScanStatus() : version.getScanStatus()).name())
                .moderationReason(version == null ? null : version.getRejectionReason())
                .downloadCount(document.getDownloadCount())
                .viewCount(document.getViewCount())
                .averageRating(document.getAverageRating())
                .ratingCount(0L)
                .commentCount(0L)
                .createdAt(document.getCreatedAt())
                .updatedAt(document.getUpdatedAt())
                .build();
    }

    public static MyDocumentResponse from(Document document, long ratingCount, long commentCount) {
        MyDocumentResponse base = from(document);
        return MyDocumentResponse.builder()
                .id(base.getId()).code(base.getCode()).title(base.getTitle()).description(base.getDescription())
                .subjectCode(base.getSubjectCode()).subjectName(base.getSubjectName()).fileName(base.getFileName())
                .fileType(base.getFileType()).fileSize(base.getFileSize()).documentType(base.getDocumentType())
                .semester(base.getSemester()).academicYear(base.getAcademicYear())
                .status(base.getStatus()).scanStatus(base.getScanStatus()).moderationReason(base.getModerationReason())
                .published(base.isPublished())
                .downloadCount(base.getDownloadCount()).viewCount(base.getViewCount()).averageRating(base.getAverageRating())
                .ratingCount(ratingCount).commentCount(commentCount).createdAt(base.getCreatedAt()).updatedAt(base.getUpdatedAt())
                .build();
    }
}
