package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostReviewEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import java.util.List;

public interface PostReviewEventRepository extends JpaRepository<PostReviewEvent, String> {
    @EntityGraph(attributePaths = {"reviewer", "reviewer.profile"})
    List<PostReviewEvent> findAllByPostVersionPostIdOrderByCreatedAtDesc(String postId);
}
