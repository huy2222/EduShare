package org.example.edushare.feature.post.repository;

import org.example.edushare.feature.post.entity.PostReviewDecision;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface PostReviewDecisionRepository extends JpaRepository<PostReviewDecision, String> {
    List<PostReviewDecision> findAllByPostVersionId(String postVersionId);
    Optional<PostReviewDecision> findByPostVersionIdAndTargetKey(String postVersionId, String targetKey);
}
