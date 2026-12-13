package org.example.edushare.feature.report.repository;

import org.example.edushare.feature.report.entity.ContentReport;
import org.example.edushare.feature.report.entity.ReportReason;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface ContentReportRepository extends JpaRepository<ContentReport, String> {

    @EntityGraph(attributePaths = {"reporter", "reporter.profile", "document", "document.latestVersion",
            "document.publishedVersion", "documentVersion", "reviewedBy", "reviewedBy.profile"})
    List<ContentReport> findAllByTargetTypeAndTargetIdOrderByCreatedAtDesc(
            ReportTargetType targetType, String targetId);

    boolean existsByReporterIdAndTargetTypeAndTargetIdAndStatusIn(
            String reporterId,
            ReportTargetType targetType,
            String targetId,
            Collection<ReportStatus> statuses
    );

    @Query("""
            select r.targetId from ContentReport r
            where r.reporter.id = :reporterId
              and r.targetType = :targetType
              and r.targetId in :targetIds
              and r.status in :statuses
            """)
    Set<String> findOpenReportedTargetIds(
            @Param("reporterId") String reporterId,
            @Param("targetType") ReportTargetType targetType,
            @Param("targetIds") Collection<String> targetIds,
            @Param("statuses") Collection<ReportStatus> statuses
    );

    @EntityGraph(attributePaths = {"reporter", "reporter.profile"})
    List<ContentReport> findAllByTargetTypeAndTargetIdAndStatusInOrderByCreatedAtDesc(
            ReportTargetType targetType,
            String targetId,
            Collection<ReportStatus> statuses
    );

    long countByStatus(ReportStatus status);

    long countByTargetType(ReportTargetType targetType);

    long countByTargetTypeAndTargetId(ReportTargetType targetType, String targetId);

    long countByTargetTypeAndTargetIdAndStatusIn(
            ReportTargetType targetType,
            String targetId,
            Collection<ReportStatus> statuses
    );

    interface TargetOpenCount {
        ReportTargetType getTargetType();
        String getTargetId();
        long getTotal();
    }

    @Query("""
            select r.targetType as targetType, r.targetId as targetId, count(r) as total
            from ContentReport r
            where r.targetId in :targetIds
              and r.status in :statuses
            group by r.targetType, r.targetId
            """)
    List<TargetOpenCount> countOpenByTargetIds(
            @Param("targetIds") Collection<String> targetIds,
            @Param("statuses") Collection<ReportStatus> statuses
    );

    @EntityGraph(attributePaths = {
            "reporter", "reporter.profile",
            "reviewedBy", "reviewedBy.profile",
            "document", "document.uploader", "document.uploader.profile",
            "document.publishedVersion", "document.publishedVersion.subject",
            "document.latestVersion", "document.latestVersion.subject",
            "documentVersion", "documentVersion.subject",
            "post", "post.author", "post.author.profile",
            "post.publishedVersion", "post.latestVersion",
            "postVersion",
            "comment", "comment.author", "comment.author.profile",
            "comment.document", "comment.document.publishedVersion", "comment.document.latestVersion",
            "postComment", "postComment.author", "postComment.author.profile",
            "postComment.post", "postComment.post.publishedVersion", "postComment.post.latestVersion",
            "quiz", "quiz.creator", "quiz.creator.profile", "quiz.subject", "quiz.subject.faculty"
    })
    @Query("""
            select r from ContentReport r
            left join r.reporter rep
            left join rep.profile rp
            left join r.document d
            left join r.documentVersion dv
            left join d.publishedVersion dpv
            left join d.latestVersion dlv
            left join r.post p
            left join r.postVersion pv
            left join p.publishedVersion ppv
            left join p.latestVersion plv
            left join r.comment c
            left join r.postComment pc
            left join r.quiz qz
            where (:status is null or r.status = :status)
              and (:targetType is null or r.targetType = :targetType)
              and (:reason is null or r.reason = :reason)
              and (:search is null or (
                   lower(coalesce(r.description, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(rep.email, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(rp.fullName, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(dv.title, dpv.title, dlv.title, '')) like lower(concat('%', :search, '%'))
                or pv.content like concat('%', :search, '%')
                or ppv.content like concat('%', :search, '%')
                or plv.content like concat('%', :search, '%')
                or lower(coalesce(c.body, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(pc.content, '')) like lower(concat('%', :search, '%'))
                or lower(coalesce(qz.title, '')) like lower(concat('%', :search, '%'))
              ))
            """)
    Page<ContentReport> searchForAdministration(
            @Param("search") String search,
            @Param("status") ReportStatus status,
            @Param("targetType") ReportTargetType targetType,
            @Param("reason") ReportReason reason,
            Pageable pageable
    );

    @EntityGraph(attributePaths = {
            "reporter", "reporter.profile",
            "reviewedBy", "reviewedBy.profile",
            "document", "document.uploader", "document.uploader.profile",
            "document.publishedVersion", "document.publishedVersion.subject", "document.publishedVersion.subject.faculty",
            "document.latestVersion", "document.latestVersion.subject", "document.latestVersion.subject.faculty",
            "documentVersion", "documentVersion.subject", "documentVersion.subject.faculty",
            "post", "post.author", "post.author.profile",
            "post.publishedVersion", "post.latestVersion",
            "postVersion",
            "comment", "comment.author", "comment.author.profile",
            "comment.parent", "comment.parent.author", "comment.parent.author.profile",
            "comment.document", "comment.document.publishedVersion", "comment.document.publishedVersion.subject",
            "comment.document.latestVersion", "comment.document.latestVersion.subject",
            "postComment", "postComment.author", "postComment.author.profile",
            "postComment.parent", "postComment.parent.author", "postComment.parent.author.profile",
            "postComment.post", "postComment.post.publishedVersion", "postComment.post.latestVersion",
            "quiz", "quiz.creator", "quiz.creator.profile", "quiz.subject", "quiz.subject.faculty"
    })
    @Query("select r from ContentReport r where r.id = :id")
    Optional<ContentReport> findDetailedById(@Param("id") String id);
}
