package org.example.edushare.feature.post.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.example.edushare.feature.post.entity.PostReviewDecision;

public record PostReviewDecisionRequest(
        @NotBlank String postVersionId,
        @NotBlank String targetKey,
        String documentVersionId,
        @NotNull PostReviewDecision.Decision decision,
        @Size(max = 1000) String reason) {}
