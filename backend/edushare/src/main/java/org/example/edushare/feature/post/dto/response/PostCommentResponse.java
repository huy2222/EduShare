package org.example.edushare.feature.post.dto.response;

import org.example.edushare.feature.document.dto.response.PublishedDocumentResponse;
import org.example.edushare.feature.post.entity.PostComment;
import org.example.edushare.feature.user.ProfileUrls;
import org.example.edushare.feature.user.entity.User;

import java.time.LocalDateTime;

public record PostCommentResponse(
        String id,
        String postId,
        String authorId,
        String author,
        String authorName,
        String authorAvatarUrl,
        String content,
        String status,
        String hiddenReason,
        String parentId,
        String replyToAuthor,
        int depth,
        long likeCount,
        boolean liked,
        long replyCount,
        boolean isOwner,
        boolean canDelete,
        boolean deleted,
        boolean edited,
        boolean reported,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public static PostCommentResponse from(
            PostComment comment,
            long likeCount,
            boolean liked,
            long replyCount,
            boolean isOwner,
            boolean canDelete,
            boolean reported
    ) {
        boolean isDeleted = comment.isDeleted();
        User author = comment.getAuthor();
        PostComment parent = comment.getParent();
        String replyToAuthor = parent == null ? null : PublishedDocumentResponse.displayName(parent.getAuthor());
        boolean edited = !isDeleted
                && comment.getUpdatedAt() != null
                && comment.getCreatedAt() != null
                && comment.getUpdatedAt().isAfter(comment.getCreatedAt());
        String displayAuthor = isDeleted ? "Người dùng" : PublishedDocumentResponse.displayName(author);
        String status = isDeleted ? "DELETED" : comment.isHidden() ? "HIDDEN" : "VISIBLE";
        return new PostCommentResponse(
                comment.getId(),
                comment.getPost().getId(),
                isDeleted || author == null ? null : author.getId(),
                displayAuthor,
                displayAuthor,
                isDeleted ? null : ProfileUrls.avatarUrl(author),
                isDeleted ? "Bình luận này đã bị xóa." : comment.getContent(),
                status,
                comment.getHiddenReason(),
                parent == null ? null : parent.getId(),
                replyToAuthor,
                comment.getDepth(),
                isDeleted ? 0L : likeCount,
                !isDeleted && liked,
                replyCount,
                isOwner && !isDeleted,
                canDelete && !isDeleted,
                isDeleted,
                edited,
                !isDeleted && reported,
                comment.getCreatedAt(),
                comment.getUpdatedAt()
        );
    }
}
