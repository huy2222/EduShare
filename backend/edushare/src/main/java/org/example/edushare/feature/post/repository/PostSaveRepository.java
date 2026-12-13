package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostSave;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.Optional;
import java.util.Set;

public interface PostSaveRepository extends JpaRepository<PostSave, String> {

    Optional<PostSave> findByPostIdAndUserId(String postId, String userId);

    boolean existsByPostIdAndUserId(String postId, String userId);

    long countByPostId(String postId);

    @Query("select s.post.id from PostSave s where s.user.id = :userId and s.post.id in :postIds")
    Set<String> findSavedPostIds(@Param("userId") String userId, @Param("postIds") Collection<String> postIds);

    @EntityGraph(attributePaths = {"post", "post.author", "post.author.profile", "post.publishedVersion"})
    @Query("""
            select s from PostSave s
            join s.post p
            join p.publishedVersion v
            where s.user.id = :userId
              and p.status = :status
              and v.status = :versionStatus
              and p.author.id not in :excludedAuthorIds
              and (p.visibility = :publicVisibility
                   or (p.visibility = :friendsVisibility and p.author.id in :friendAndSelfIds))
            order by s.createdAt desc
            """)
    Page<PostSave> findSavedVisiblePosts(
            @Param("userId") String userId,
            @Param("status") PostStatus status,
            @Param("versionStatus") PostVersionStatus versionStatus,
            @Param("publicVisibility") PostVisibility publicVisibility,
            @Param("friendsVisibility") PostVisibility friendsVisibility,
            @Param("friendAndSelfIds") Collection<String> friendAndSelfIds,
            @Param("excludedAuthorIds") Collection<String> excludedAuthorIds,
            Pageable pageable);
}
