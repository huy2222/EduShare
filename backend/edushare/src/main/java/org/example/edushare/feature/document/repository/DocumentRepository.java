package org.example.edushare.feature.document.repository;

import jakarta.persistence.LockModeType;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentType;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.FileType;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.entity.Semester;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DocumentRepository extends JpaRepository<Document, String> {

    interface DocumentStatusCount {
        DocumentStatus getStatus();
        long getTotal();
    }

    interface EffectiveStatusCount {
        String getStatus();
        long getTotal();
    }

    interface DocumentInteractionSummary {
        String getDocumentId();
        long getRatingCount();
        long getCommentCount();
    }

    interface SubjectCount {
        String getSubjectId();
        long getTotal();
    }

    interface TypeCount {
        DocumentType getDocumentType();
        long getTotal();
    }

    @Query(value = """
            select d.id as documentId,
                   count(distinct case when di.rating is not null then di.id end) as ratingCount,
                   count(distinct dc.id) as commentCount
            from documents d
            left join document_interactions di on di.document_id = d.id
            left join document_discussion_comments dc on dc.document_id = d.id
            where d.id in (:documentIds)
            group by d.id
            """, nativeQuery = true)
    List<DocumentInteractionSummary> summarizeDocumentInteractions(@Param("documentIds") Collection<String> documentIds);

    @Query("select d.status as status, count(d) as total from Document d "
            + "where d.uploader.id = :uploaderId group by d.status")
    List<DocumentStatusCount> countStatusesByUploaderId(@Param("uploaderId") String uploaderId);

    @Query(value = """
            select case
                     when d.status in ('HIDDEN', 'ARCHIVED') then d.status
                     else coalesce(v.status, 'DRAFT')
                   end as status,
                   count(*) as total
            from documents d
            left join document_versions v on v.id = d.latest_version_id
            where d.uploader_id = :uploaderId
              and d.status <> 'DELETED'
            group by case
                       when d.status in ('HIDDEN', 'ARCHIVED') then d.status
                       else coalesce(v.status, 'DRAFT')
                     end
            """, nativeQuery = true)
    List<EffectiveStatusCount> countEffectiveStatusesByUploaderId(@Param("uploaderId") String uploaderId);

    @Query("select (count(v) > 0) from DocumentVersion v where v.subject.id = :subjectId")
    boolean existsBySubjectId(@Param("subjectId") String subjectId);

    @Query("""
            select (count(d) > 0) from Document d join d.publishedVersion v
            where d.id = :id and d.status = :status and v.scanStatus = :scanStatus
            """)
    boolean existsByIdAndStatusAndScanStatus(@Param("id") String id,
                                              @Param("status") DocumentStatus status,
                                              @Param("scanStatus") ScanStatus scanStatus);

    long countByStatus(DocumentStatus status);

    long countByStatusNot(DocumentStatus status);

    long countByLatestVersionStatus(DocumentVersionStatus status);

    long countByLatestVersionStatusAndStatusNotIn(
            DocumentVersionStatus versionStatus, Collection<DocumentStatus> excludedStatuses);

    long countByStatusAndLatestVersionStatus(DocumentStatus status, DocumentVersionStatus versionStatus);

    long countByLatestVersionIsNullAndStatus(DocumentStatus status);

    Page<Document> findAllByStatus(DocumentStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {
            "uploader", "uploader.profile", "uploader.profile.major",
            "publishedVersion", "publishedVersion.subject", "publishedVersion.subject.faculty"
    })
    @Query("""
            select d from Document d join d.publishedVersion v
            where d.status = :status and v.scanStatus = :scanStatus
            """)
    Page<Document> findAllByStatusAndScanStatus(@Param("status") DocumentStatus status,
                                                 @Param("scanStatus") ScanStatus scanStatus,
                                                 Pageable pageable);

    @EntityGraph(attributePaths = {
            "uploader", "uploader.profile", "uploader.profile.major",
            "latestVersion", "latestVersion.subject", "latestVersion.subject.faculty"
    })
    @Query("""
            select d from Document d
            join d.uploader u
            left join u.profile p
            join d.latestVersion lv
            join lv.subject s
            where (:status is null or d.status = :status)
              and (:fileType is null or lv.fileType = :fileType)
              and (:subjectId is null or s.id = :subjectId)
              and (:createdFrom is null or d.createdAt >= :createdFrom)
              and (:search is null
                   or lower(lv.title) like lower(concat('%', :search, '%'))
                   or lower(u.email) like lower(concat('%', :search, '%'))
                   or lower(coalesce(p.fullName, '')) like lower(concat('%', :search, '%'))
                   or lower(s.name) like lower(concat('%', :search, '%')))
            """)
    Page<Document> searchForAdministration(@Param("search") String search,
                                            @Param("status") DocumentStatus status,
                                            @Param("fileType") FileType fileType,
                                            @Param("subjectId") String subjectId,
                                            @Param("createdFrom") LocalDateTime createdFrom,
                                            Pageable pageable);

    @EntityGraph(attributePaths = {
            "uploader", "uploader.profile", "uploader.profile.major",
            "latestVersion", "latestVersion.subject", "latestVersion.subject.faculty"
    })
    @Query("""
            select d from Document d
            join d.uploader u
            left join u.profile p
            join d.latestVersion lv
            join lv.subject s
            where d.status <> org.example.edushare.feature.document.entity.DocumentStatus.DELETED
              and (:status is null or d.status = :status)
              and (:versionStatus is null or lv.status = :versionStatus)
              and (:versionStatus is null or d.status not in (
                   org.example.edushare.feature.document.entity.DocumentStatus.HIDDEN,
                   org.example.edushare.feature.document.entity.DocumentStatus.DELETED,
                   org.example.edushare.feature.document.entity.DocumentStatus.ARCHIVED))
              and (:fileType is null or lv.fileType = :fileType)
              and (:subjectId is null or s.id = :subjectId)
              and (:createdFrom is null or d.createdAt >= :createdFrom)
              and (:search is null
                   or lower(lv.title) like lower(concat('%', :search, '%'))
                   or lower(u.email) like lower(concat('%', :search, '%'))
                   or lower(coalesce(p.fullName, '')) like lower(concat('%', :search, '%'))
                   or lower(s.name) like lower(concat('%', :search, '%')))
            """)
    Page<Document> searchForAdministrationIncludingVersions(
            @Param("search") String search,
            @Param("status") DocumentStatus status,
            @Param("versionStatus") DocumentVersionStatus versionStatus,
            @Param("fileType") FileType fileType,
            @Param("subjectId") String subjectId,
            @Param("createdFrom") LocalDateTime createdFrom,
            Pageable pageable);

    @EntityGraph(attributePaths = {
            "uploader", "uploader.profile", "uploader.profile.major",
            "latestVersion", "latestVersion.subject", "latestVersion.subject.faculty",
            "publishedVersion", "publishedVersion.subject", "publishedVersion.subject.faculty"
    })
    Optional<Document> findDetailedById(String id);

    @EntityGraph(attributePaths = {
            "uploader", "uploader.profile",
            "publishedVersion", "publishedVersion.subject", "publishedVersion.subject.faculty"
    })
    @Query("""
            select d from Document d join d.publishedVersion v join v.subject s
            where d.status = :status and v.scanStatus = :scanStatus
              and (:search = '' or lower(v.title) like concat('%', :search, '%')
                   or lower(s.name) like concat('%', :search, '%')
                   or lower(s.code) like concat('%', :search, '%'))
            """)
    Page<Document> searchPublished(@Param("status") DocumentStatus status,
                                   @Param("scanStatus") ScanStatus scanStatus,
                                   @Param("search") String search,
                                   Pageable pageable);

    @EntityGraph(attributePaths = {
            "uploader", "uploader.profile",
            "publishedVersion", "publishedVersion.subject", "publishedVersion.subject.faculty"
    })
    @Query("""
            select d from Document d join d.publishedVersion v join v.subject s left join s.faculty f
            where d.status = :status and v.scanStatus = :scanStatus
              and (:search = '' or lower(v.title) like concat('%', :search, '%')
                   or lower(coalesce(v.description, '')) like concat('%', :search, '%')
                   or lower(s.name) like concat('%', :search, '%')
                   or lower(s.code) like concat('%', :search, '%'))
              and (:subjectId is null or s.id = :subjectId)
              and (:facultyId is null or f.id = :facultyId)
              and (:majorId is null or exists (
                    select m.id from Major m join m.subjects ms where ms.id = s.id and m.id = :majorId))
              and (:documentType is null or v.documentType = :documentType)
              and (:fileType is null or v.fileType = :fileType)
              and (:semester is null or v.semester = :semester)
              and (:academicYear is null or v.academicYear = :academicYear)
            """)
    Page<Document> browsePublished(@Param("search") String search,
                                   @Param("subjectId") String subjectId,
                                   @Param("facultyId") String facultyId,
                                   @Param("majorId") String majorId,
                                   @Param("documentType") DocumentType documentType,
                                   @Param("fileType") FileType fileType,
                                   @Param("semester") Semester semester,
                                   @Param("academicYear") String academicYear,
                                   @Param("status") DocumentStatus status,
                                   @Param("scanStatus") ScanStatus scanStatus,
                                   Pageable pageable);

    @Query("""
            select v.subject.id as subjectId, count(d) as total
            from Document d join d.publishedVersion v
            where v.subject.id in :ids and d.status = :status and v.scanStatus = :scanStatus
            group by v.subject.id
            """)
    List<SubjectCount> countPublishedForSubjects(@Param("ids") Collection<String> ids,
                                                 @Param("status") DocumentStatus status,
                                                 @Param("scanStatus") ScanStatus scanStatus);

    @Query("""
            select v.documentType as documentType, count(d) as total
            from Document d join d.publishedVersion v
            where v.subject.id = :subjectId and d.status = :status and v.scanStatus = :scanStatus
            group by v.documentType
            """)
    List<TypeCount> countPublishedTypes(@Param("subjectId") String subjectId,
                                        @Param("status") DocumentStatus status,
                                        @Param("scanStatus") ScanStatus scanStatus);

    @Query("""
            select count(d) from Document d join d.publishedVersion v
            where d.uploader.id = :uploaderId and d.status = :status and v.scanStatus = :scanStatus
            """)
    long countByUploaderIdAndStatusAndScanStatus(@Param("uploaderId") String uploaderId,
                                                  @Param("status") DocumentStatus status,
                                                  @Param("scanStatus") ScanStatus scanStatus);

    @EntityGraph(attributePaths = {
            "uploader", "uploader.profile",
            "publishedVersion", "publishedVersion.subject", "publishedVersion.subject.faculty"
    })
    @Query("""
            select d from Document d join d.publishedVersion v
            where d.uploader.id = :uploaderId and d.status = :status and v.scanStatus = :scanStatus
            order by d.createdAt desc, d.id desc
            """)
    Page<Document> findPublishedByUploaderId(@Param("uploaderId") String uploaderId,
                                             @Param("status") DocumentStatus status,
                                             @Param("scanStatus") ScanStatus scanStatus,
                                             Pageable pageable);

    @EntityGraph(attributePaths = {
            "uploader", "uploader.profile",
            "publishedVersion", "publishedVersion.subject", "publishedVersion.subject.faculty"
    })
    @Query("""
            select d from Document d join d.publishedVersion v
            where v.subject.id = :subjectId and d.id <> :id
              and d.status = :status and v.scanStatus = :scanStatus
            order by d.createdAt desc, d.id desc
            """)
    List<Document> findRelatedPublishedDocuments(
            @Param("subjectId") String subjectId,
            @Param("id") String id,
            @Param("status") DocumentStatus status,
            @Param("scanStatus") ScanStatus scanStatus,
            Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @EntityGraph(attributePaths = {"latestVersion", "publishedVersion"})
    @Query("select d from Document d where d.id = :id")
    Optional<Document> findForInteraction(@Param("id") String id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update Document d set d.viewCount = d.viewCount + 1
            where d.id = :id and d.status = :status
              and exists (select v.id from DocumentVersion v
                          where v = d.publishedVersion and v.scanStatus = :scanStatus)
            """)
    int incrementPublishedViewCount(@Param("id") String id,
                                    @Param("status") DocumentStatus status,
                                    @Param("scanStatus") ScanStatus scanStatus);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update Document d set d.downloadCount = d.downloadCount + 1
            where d.id = :id and d.status = :status
              and exists (select v.id from DocumentVersion v
                          where v = d.publishedVersion and v.scanStatus = :scanStatus)
            """)
    int incrementPublishedDownloadCount(@Param("id") String id,
                                        @Param("status") DocumentStatus status,
                                        @Param("scanStatus") ScanStatus scanStatus);

    @Modifying
    @Query("update Document d set d.averageRating = :average where d.id = :id")
    void updateAverageRating(@Param("id") String id, @Param("average") double average);

    @EntityGraph(attributePaths = {
            "latestVersion", "latestVersion.subject", "latestVersion.subject.faculty",
            "publishedVersion"
    })
    List<Document> findAllByUploaderIdAndStatusNotOrderByCreatedAtDesc(String uploaderId, DocumentStatus status);

    @EntityGraph(attributePaths = {
            "latestVersion", "latestVersion.subject", "latestVersion.subject.faculty",
            "publishedVersion"
    })
    Page<Document> findByUploaderIdAndStatusNotOrderByCreatedAtDesc(
            String uploaderId, DocumentStatus status, Pageable pageable);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Document d set d.viewCount = d.viewCount + 1 where d.id = :documentId")
    int incrementViewCount(@Param("documentId") String documentId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Document d set d.downloadCount = d.downloadCount + 1 where d.id = :documentId")
    int incrementDownloadCount(@Param("documentId") String documentId);
}
