package org.example.edushare.feature.document.dto.response;

import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentType;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.Semester;
import org.example.edushare.feature.user.entity.User;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;

public record PublishedDocumentResponse(
        String id, String title, String description, String fileName, long fileSize, FileType fileType,
        DocumentType documentType, Semester semester, String academicYear,
        String author, String subjectId, String subjectCode, String subjectName, String facultyName,
        LocalDateTime createdAt, long views, long downloads, double averageRating
) {
    public static PublishedDocumentResponse from(Document document) {
        DocumentVersion version = document.getPublishedVersion() == null ? document.getLatestVersion() : document.getPublishedVersion();
        var subject = version == null ? document.getSubject() : version.getSubject();
        return new PublishedDocumentResponse(
                document.getId(), version == null ? document.getTitle() : version.getTitle(),
                version == null ? document.getDescription() : version.getDescription(),
                version == null ? document.getFileName() : version.getFileName(),
                version == null ? document.getFileSize() : version.getFileSize(),
                version == null ? document.getFileType() : version.getFileType(),
                version == null ? document.getDocumentType() : version.getDocumentType(),
                version == null ? document.getSemester() : version.getSemester(),
                version == null ? document.getAcademicYear() : version.getAcademicYear(),
                displayName(document.getUploader()), subject.getId(), subject.getCode(), subject.getName(),
                subject.getFaculty() == null ? null : subject.getFaculty().getName(),
                version == null ? document.getCreatedAt() : version.getCreatedAt(),
                document.getViewCount(), document.getDownloadCount(),
                document.getAverageRating());
    }

    public static String displayName(User user) {
        var profile = user.getProfile();
        return profile != null && StringUtils.hasText(profile.getFullName())
                ? profile.getFullName() : "Thành viên EduShare";
    }
}
