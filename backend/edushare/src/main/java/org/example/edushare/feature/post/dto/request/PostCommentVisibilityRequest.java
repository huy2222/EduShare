package org.example.edushare.feature.post.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PostCommentVisibilityRequest(@NotBlank @Size(max = 1000) String reason) {}
