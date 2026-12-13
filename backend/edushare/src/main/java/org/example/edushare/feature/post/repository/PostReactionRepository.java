package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostReaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.Optional;
import java.util.Set;

public interface PostReactionRepository extends JpaRepository<PostReaction, String> {

    Optional<PostReaction> findByPostIdAndUserId(String postId, String userId);

    boolean existsByPostIdAndUserId(String postId, String userId);

    long countByPostId(String postId);

    @Query("select r.post.id from PostReaction r where r.user.id = :userId and r.post.id in :postIds")
    Set<String> findLikedPostIds(@Param("userId") String userId, @Param("postIds") Collection<String> postIds);

    @EntityGraph(attributePaths = {"user", "user.profile", "user.profile.major", "user.profile.major.faculty"})
    Page<PostReaction> findByPostIdOrderByCreatedAtDesc(String postId, Pageable pageable);
}
