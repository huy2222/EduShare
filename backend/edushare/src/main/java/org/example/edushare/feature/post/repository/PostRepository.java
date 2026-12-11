package org.example.edushare.feature.post.repository;

import jakarta.persistence.LockModeType;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.time.LocalDateTime;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PostRepository extends JpaRepository<Post, String> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Post p where p.id = :id")
    java.util.Optional<Post> findForReviewUpdate(@Param("id") String id);

    @EntityGraph(attributePaths = {"latestVersion"})
    @Query("select p from Post p where p.author.id = :authorId and p.status <> :deletedStatus "
            + "order by p.createdAt desc")
    Page<Post> findMine(@Param("authorId") String authorId,
                        @Param("deletedStatus") PostStatus deletedStatus,
                        Pageable pageable);

    @EntityGraph(attributePaths = {
            "author", "author.profile", "publishedVersion"
    })
    @Query("select distinct p from Post p join p.publishedVersion v "
            + "where p.status = :status and v.status = :versionStatus "
            + "and p.visibility = :visibility "
            + "order by coalesce(p.publishedAt, p.createdAt) desc")
    Page<Post> findPublishedFeed(@Param("status") PostStatus status,
                                 @Param("versionStatus") PostVersionStatus versionStatus,
                                 @Param("visibility") org.example.edushare.feature.post.entity.PostVisibility visibility,
                                 Pageable pageable);

    @EntityGraph(attributePaths = {
            "author", "author.profile", "publishedVersion"
    })
    @Query("select distinct p from Post p join p.publishedVersion v "
            + "where p.author.id = :authorId and p.status = :status and v.status = :versionStatus "
            + "and p.visibility = :visibility "
            + "order by coalesce(p.publishedAt, p.createdAt) desc")
    Page<Post> findPublishedFeedByAuthor(@Param("authorId") String authorId,
                                         @Param("status") PostStatus status,
                                         @Param("versionStatus") PostVersionStatus versionStatus,
                                         @Param("visibility") org.example.edushare.feature.post.entity.PostVisibility visibility,
                                         Pageable pageable);

    @EntityGraph(attributePaths = {"author", "author.profile", "latestVersion"})
    @Query("select distinct p from Post p join p.latestVersion v join p.author a "
            + "left join a.profile profile where (p.status = :status or v.status = :versionStatus) "
            + "and (:search is null or v.content like concat('%', :search, '%') "
            + "or lower(coalesce(profile.fullName, '')) like lower(concat('%', :search, '%')) "
            + "or lower(a.email) like lower(concat('%', :search, '%'))) ")
    Page<Post> searchForModeration(@Param("search") String search,
                                    @Param("status") PostStatus status,
                                    @Param("versionStatus") PostVersionStatus versionStatus,
                                    Pageable pageable);

    @EntityGraph(attributePaths = {"author", "author.profile", "latestVersion"})
    @Query("select distinct p from Post p join p.latestVersion v join p.author a "
            + "left join a.profile profile where p.status <> :deletedStatus "
            + "and (:postStatus is null or p.status = :postStatus) "
            + "and (:versionStatus is null or v.status = :versionStatus) "
            + "and (:versionStatus is null or p.status not in "
            + "(org.example.edushare.feature.post.entity.PostStatus.HIDDEN, "
            + "org.example.edushare.feature.post.entity.PostStatus.ARCHIVED)) "
            + "and (:createdFrom is null or p.createdAt >= :createdFrom) "
            + "and (:search is null or v.content like concat('%', :search, '%') "
            + "or lower(coalesce(profile.fullName, '')) like lower(concat('%', :search, '%')) "
            + "or lower(a.email) like lower(concat('%', :search, '%'))) ")
    Page<Post> searchForAdministration(@Param("search") String search,
                                       @Param("postStatus") PostStatus postStatus,
                                       @Param("versionStatus") PostVersionStatus versionStatus,
                                       @Param("createdFrom") LocalDateTime createdFrom,
                                       @Param("deletedStatus") PostStatus deletedStatus,
                                       Pageable pageable);

    @EntityGraph(attributePaths = {
            "author", "author.profile", "latestVersion",
            "latestVersion.documents", "latestVersion.documents.document",
            "latestVersion.documents.document.latestVersion"
    })
    @Query("select distinct p from Post p where p.id = :id")
    java.util.Optional<Post> findDetailedById(@Param("id") String id);

    long countByStatus(PostStatus status);

    long countByStatusAndLatestVersionStatus(PostStatus status, PostVersionStatus versionStatus);

    long countByStatusNot(PostStatus status);

    @Query("select count(p) from Post p join p.latestVersion v where v.status = :versionStatus "
            + "and p.status not in (:deletedStatus, "
            + "org.example.edushare.feature.post.entity.PostStatus.HIDDEN, "
            + "org.example.edushare.feature.post.entity.PostStatus.ARCHIVED)")
    long countByLatestVersionStatus(@Param("versionStatus") PostVersionStatus versionStatus,
                                    @Param("deletedStatus") PostStatus deletedStatus);

    @Query("select count(p) from Post p join p.latestVersion v where v.status = :versionStatus "
            + "and p.status not in (org.example.edushare.feature.post.entity.PostStatus.DELETED, "
            + "org.example.edushare.feature.post.entity.PostStatus.HIDDEN, "
            + "org.example.edushare.feature.post.entity.PostStatus.ARCHIVED)")
    long countPendingForModeration(@Param("versionStatus") PostVersionStatus versionStatus);
}
