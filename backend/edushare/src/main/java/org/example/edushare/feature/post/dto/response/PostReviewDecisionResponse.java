package org.example.edushare.feature.post.dto.response;

import org.example.edushare.feature.post.entity.PostReviewDecision;
import java.time.LocalDateTime;

public record PostReviewDecisionResponse(String targetKey, String documentVersionId,
        PostReviewDecision.Decision decision, String reason, String reviewerName, LocalDateTime updatedAt) {
    public static PostReviewDecisionResponse from(PostReviewDecision item) {
        var reviewer = item.getReviewer();
        var profile = reviewer.getProfile();
        return new PostReviewDecisionResponse(item.getTargetKey(), item.getDocumentVersionId(),
                item.getDecision(), item.getReason(), profile == null || profile.getFullName() == null
                ? reviewer.getEmail() : profile.getFullName(), item.getUpdatedAt());
    }
}
