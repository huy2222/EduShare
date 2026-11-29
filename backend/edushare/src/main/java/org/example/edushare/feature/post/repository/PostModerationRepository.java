package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostModeration;
import org.example.edushare.feature.post.entity.PostModerationAction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;

public interface PostModerationRepository extends JpaRepository<PostModeration, String> {
    long countByActionAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(PostModerationAction action,
                                                                         LocalDateTime start,
                                                                         LocalDateTime end);

    long countByAction(PostModerationAction action);

    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"moderator", "moderator.profile"})
    java.util.List<PostModeration> findAllByPostIdOrderByCreatedAtDesc(String postId);
}
