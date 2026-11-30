package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PostRepository extends JpaRepository<Post, String> {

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

    @EntityGraph(attributePaths = {"author", "author.profile", "latestVersion"})
    @Query("select distinct p from Post p join p.latestVersion v join p.author a "
            + "left join a.profile profile where p.status = :status and v.status = :versionStatus "
            + "and (:search is null or v.content like concat('%', :search, '%') "
            + "or lower(coalesce(profile.fullName, '')) like lower(concat('%', :search, '%')) "
            + "or lower(a.email) like lower(concat('%', :search, '%'))) ")
    Page<Post> searchForModeration(@Param("search") String search,
                                    @Param("status") PostStatus status,
                                    @Param("versionStatus") PostVersionStatus versionStatus,
                                    Pageable pageable);

    @EntityGraph(attributePaths = {
            "author", "author.profile", "latestVersion",
            "latestVersion.documents", "latestVersion.documents.document",
            "latestVersion.documents.document.latestVersion"
    })
    @Query("select distinct p from Post p where p.id = :id")
    java.util.Optional<Post> findDetailedById(@Param("id") String id);

    long countByStatus(PostStatus status);

    @Query("select count(p) from Post p join p.latestVersion v where p.status = :status and v.status = :versionStatus")
    long countPendingForModeration(@Param("status") PostStatus status,
                                   @Param("versionStatus") PostVersionStatus versionStatus);
}
