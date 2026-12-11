package org.example.edushare.feature.post.dto.response;

import org.example.edushare.feature.post.entity.PostComment;
import java.time.LocalDateTime;

public record PostCommentResponse(String id, String authorId, String authorName,
        String content, String status, String hiddenReason, LocalDateTime createdAt) {
    public static PostCommentResponse from(PostComment comment) {
        var author = comment.getAuthor();
        var profile = author.getProfile();
        String name = profile == null || profile.getFullName() == null
                || profile.getFullName().isBlank() ? author.getEmail() : profile.getFullName();
        String status = comment.getDeletedAt() != null ? "DELETED"
                : comment.isHidden() ? "HIDDEN" : "VISIBLE";
        return new PostCommentResponse(comment.getId(), author.getId(), name,
                comment.getContent(), status, comment.getHiddenReason(),
                comment.getCreatedAt());
    }
}
