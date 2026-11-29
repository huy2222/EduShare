package org.example.edushare.feature.document.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.user.entity.User;
import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.Check;

import java.time.LocalDateTime;

/**
 * Root identity and lifecycle for a document. Version-scoped metadata and file
 * processing state live exclusively in {@link DocumentVersion}.
 */
@Entity
@DynamicUpdate
@Check(constraints = "download_count >= 0 and view_count >= 0 "
        + "and average_rating >= 0 and average_rating <= 5")
@Table(name = "documents", indexes = {
        @Index(name = "idx_document_uploader", columnList = "uploader_id"),
        @Index(name = "idx_document_status", columnList = "status")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Document {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "uploader_id", nullable = false)
    private User uploader;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private DocumentStatus status = DocumentStatus.UNPUBLISHED;

    @Column(name = "download_count", nullable = false)
    @Builder.Default
    private Long downloadCount = 0L;

    @Column(name = "view_count", nullable = false)
    @Builder.Default
    private Long viewCount = 0L;

    @Column(name = "average_rating", nullable = false)
    @Builder.Default
    private Double averageRating = 0.0;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "latest_version_id")
    private DocumentVersion latestVersion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "published_version_id")
    private DocumentVersion publishedVersion;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Version
    @Column(name = "lock_version", nullable = false)
    private Long lockVersion;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = createdAt == null ? now : createdAt;
        updatedAt = now;
        status = status == null ? DocumentStatus.UNPUBLISHED : status;
        downloadCount = nonNegativeOrZero(downloadCount, "downloadCount");
        viewCount = nonNegativeOrZero(viewCount, "viewCount");
        averageRating = averageRating == null ? 0.0 : averageRating;
        validateAverageRating();
    }

    @PreUpdate
    void onUpdate() {
        downloadCount = nonNegativeOrZero(downloadCount, "downloadCount");
        viewCount = nonNegativeOrZero(viewCount, "viewCount");
        validateAverageRating();
        updatedAt = LocalDateTime.now();
    }

    private static long nonNegativeOrZero(Long value, String field) {
        long normalized = value == null ? 0L : value;
        if (normalized < 0L) {
            throw new IllegalStateException(field + " must not be negative");
        }
        return normalized;
    }

    private void validateAverageRating() {
        if (averageRating == null) {
            averageRating = 0.0;
        }
        if (averageRating < 0.0 || averageRating > 5.0) {
            throw new IllegalStateException("averageRating must be between 0 and 5");
        }
    }

    private DocumentVersion readableVersion() {
        return latestVersion != null ? latestVersion : publishedVersion;
    }

    private DocumentVersion writableVersion() {
        if (latestVersion == null) {
            throw new IllegalStateException("Document has no latest version");
        }
        return latestVersion;
    }

    public String getTitle() { return readableVersion() == null ? null : readableVersion().getTitle(); }
    public String getDescription() { return readableVersion() == null ? null : readableVersion().getDescription(); }
    public Subject getSubject() { return readableVersion() == null ? null : readableVersion().getSubject(); }
    public Semester getSemester() { return readableVersion() == null ? null : readableVersion().getSemester(); }
    public String getAcademicYear() { return readableVersion() == null ? null : readableVersion().getAcademicYear(); }
    public DocumentType getDocumentType() { return readableVersion() == null ? null : readableVersion().getDocumentType(); }
    public String getFileUrl() { return readableVersion() == null ? null : readableVersion().getFileUrl(); }
    public String getFileName() { return readableVersion() == null ? null : readableVersion().getFileName(); }
    public Long getFileSize() { return readableVersion() == null ? null : readableVersion().getFileSize(); }
    public FileType getFileType() { return readableVersion() == null ? null : readableVersion().getFileType(); }
    public ScanStatus getScanStatus() { return readableVersion() == null ? null : readableVersion().getScanStatus(); }
    public LocalDateTime getScanCompletedAt() { return readableVersion() == null ? null : readableVersion().getScanCompletedAt(); }
    public LocalDateTime getReviewSubmittedAt() { return readableVersion() == null ? null : readableVersion().getReviewSubmittedAt(); }
    public PreviewStatus getPreviewStatus() { return readableVersion() == null ? null : readableVersion().getPreviewStatus(); }
    public String getPreviewFileUrl() { return readableVersion() == null ? null : readableVersion().getPreviewFileUrl(); }
    public String getPreviewError() { return readableVersion() == null ? null : readableVersion().getPreviewError(); }

    public void setTitle(String value) { writableVersion().setTitle(value); }
    public void setDescription(String value) { writableVersion().setDescription(value); }
    public void setSubject(Subject value) { writableVersion().setSubject(value); }
    public void setSemester(Semester value) { writableVersion().setSemester(value); }
    public void setAcademicYear(String value) { writableVersion().setAcademicYear(value); }
    public void setDocumentType(DocumentType value) { writableVersion().setDocumentType(value); }
    public void setFileUrl(String value) { writableVersion().setFileUrl(value); }
    public void setFileName(String value) { writableVersion().setFileName(value); }
    public void setFileSize(Long value) { writableVersion().setFileSize(value); }
    public void setFileType(FileType value) { writableVersion().setFileType(value); }
    public void setScanStatus(ScanStatus value) { writableVersion().setScanStatus(value); }
    public void setScanCompletedAt(LocalDateTime value) { writableVersion().setScanCompletedAt(value); }
    public void setReviewSubmittedAt(LocalDateTime value) { writableVersion().setReviewSubmittedAt(value); }
    public void setPreviewStatus(PreviewStatus value) { writableVersion().setPreviewStatus(value); }
    public void setPreviewFileUrl(String value) { writableVersion().setPreviewFileUrl(value); }
    public void setPreviewError(String value) { writableVersion().setPreviewError(value); }
}
