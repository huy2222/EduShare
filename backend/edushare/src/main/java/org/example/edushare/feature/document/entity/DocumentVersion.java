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
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.user.entity.User;
import org.hibernate.annotations.Check;

import java.time.LocalDateTime;

/**
 * Version-scoped metadata, file and review state.
 * Root-level interactions and counters remain on {@link Document}.
 */
@Entity
@Check(constraints = "version_number >= 1")
@Table(name = "document_versions",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_document_version_number",
                columnNames = {"document_id", "version_number"}
        ), indexes = {
        @Index(name = "idx_document_version_subject", columnList = "subject_id"),
        @Index(name = "idx_document_version_status_submitted", columnList = "status, review_submitted_at"),
        @Index(name = "idx_document_version_scan", columnList = "scan_status"),
        @Index(name = "idx_document_version_auto_moderation",
                columnList = "auto_moderation_pending, status, scan_status")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DocumentVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "document_id", nullable = false)
    private Document document;

    @Column(nullable = false)
    private Integer versionNumber;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 2000)
    private String description;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_id", nullable = false)
    private Subject subject;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Semester semester;

    @Column(length = 20)
    private String academicYear;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private DocumentType documentType;

    @Column(nullable = false, length = 1000)
    private String fileUrl;

    @Column(nullable = false, length = 255)
    private String fileName;

    @Column(nullable = false)
    private Long fileSize;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private FileType fileType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private DocumentVersionStatus status = DocumentVersionStatus.DRAFT;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private ScanStatus scanStatus = ScanStatus.PENDING;

    @Column
    private LocalDateTime scanCompletedAt;

    @Column
    private LocalDateTime reviewSubmittedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private PreviewStatus previewStatus = PreviewStatus.NOT_REQUIRED;

    @Column(length = 1000)
    private String previewFileUrl;

    @Column(length = 1000)
    private String previewError;

    @Column(name = "auto_moderation_pending", nullable = false)
    @Builder.Default
    private boolean autoModerationPending = false;

    @Column(length = 1000)
    private String rejectionReason;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private User reviewedBy;

    @Column
    private LocalDateTime reviewedAt;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    @Version
    @Column(nullable = false)
    private Long lockVersion;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = createdAt == null ? now : createdAt;
        updatedAt = now;
        versionNumber = versionNumber == null ? 1 : versionNumber;
        status = status == null ? DocumentVersionStatus.DRAFT : status;
        scanStatus = scanStatus == null ? ScanStatus.PENDING : scanStatus;
        previewStatus = previewStatus == null ? PreviewStatus.NOT_REQUIRED : previewStatus;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public static DocumentVersion copyOf(DocumentVersion source, Document document, int versionNumber) {
        return DocumentVersion.builder()
                .document(document)
                .versionNumber(versionNumber)
                .title(source.getTitle())
                .description(source.getDescription())
                .subject(source.getSubject())
                .semester(source.getSemester())
                .academicYear(source.getAcademicYear())
                .documentType(source.getDocumentType())
                .fileUrl(source.getFileUrl())
                .fileName(source.getFileName())
                .fileSize(source.getFileSize())
                .fileType(source.getFileType())
                .status(DocumentVersionStatus.DRAFT)
                .scanStatus(ScanStatus.CLEAN)
                .previewStatus(source.getPreviewStatus())
                .previewFileUrl(source.getPreviewFileUrl())
                .previewError(source.getPreviewError())
                .build();
    }
}
