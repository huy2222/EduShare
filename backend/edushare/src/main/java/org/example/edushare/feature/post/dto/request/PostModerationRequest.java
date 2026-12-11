package org.example.edushare.feature.post.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.example.edushare.feature.post.entity.PostModerationAction;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PostModerationRequest {
    @NotNull(message = "Moderation action is required")
    private PostModerationAction action;

    @Size(max = 1000, message = "Moderation reason must not exceed 1000 characters")
    private String reason;

    private String expectedVersionId;

    public PostModerationRequest(PostModerationAction action, String reason) {
        this.action = action;
        this.reason = reason;
    }
}
