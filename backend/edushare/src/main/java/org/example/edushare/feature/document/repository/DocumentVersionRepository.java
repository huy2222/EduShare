package org.example.edushare.feature.document.repository;

import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.PreviewStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.time.LocalDateTime;
import org.springframework.transaction.annotation.Transactional;

public interface DocumentVersionRepository extends JpaRepository<DocumentVersion, UUID> {

    @EntityGraph(attributePaths = {"document", "subject", "subject.faculty"})
    List<DocumentVersion> findAllByDocumentIdOrderByVersionNumberDesc(UUID documentId);

    @EntityGraph(attributePaths = {"document", "subject", "subject.faculty"})
    Optional<DocumentVersion> findByIdAndDocumentUploaderId(UUID versionId, String uploaderId);

    Optional<DocumentVersion> findTopByDocumentIdOrderByVersionNumberDesc(UUID documentId);

    long countByDocumentId(UUID documentId);

    long countByStatus(DocumentVersionStatus status);

    List<DocumentVersion> findTop10ByScanStatusOrderByCreatedAtAsc(ScanStatus scanStatus);

    List<DocumentVersion> findTop10ByPreviewStatusAndScanStatusOrderByCreatedAtAsc(
            PreviewStatus previewStatus, ScanStatus scanStatus);

    @Modifying
    @Transactional
    @Query("update DocumentVersion v set v.previewStatus = :pending " +
            "where v.previewStatus = :converting and v.updatedAt < :cutoff")
    int requeueStalePreviews(@Param("pending") PreviewStatus pending,
                             @Param("converting") PreviewStatus converting,
                             @Param("cutoff") LocalDateTime cutoff);

    List<DocumentVersion> findTop10ByPreviewStatusAndScanStatusAndFileTypeInOrderByCreatedAtAsc(
            PreviewStatus previewStatus, ScanStatus scanStatus, java.util.Collection<FileType> fileTypes);

    @Query("select v from DocumentVersion v join fetch v.document d join fetch v.subject s " +
            "where v.status = :status and v.scanStatus = :scanStatus")
    Page<DocumentVersion> findByStatusAndScanStatus(@Param("status") DocumentVersionStatus status,
                                                    @Param("scanStatus") ScanStatus scanStatus,
                                                    Pageable pageable);
}
