package org.example.edushare.feature.post.dto.response;

import lombok.Builder;
import lombok.Value;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;

import java.time.LocalDateTime;

@Value
@Builder
public class MyPostListItemResponse {
    String id;
    String content;
    PostStatus postStatus;
    PostVersionStatus versionStatus;
    PostVisibility visibility;
    String rejectionReason;
    int imageCount;
    int documentCount;
    long reactions;
    long comments;
    long shares;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    LocalDateTime reviewSubmittedAt;
    LocalDateTime reviewedAt;

    public static MyPostListItemResponse from(Post post) {
        PostVersion version = post.getLatestVersion();
        return builder()
                .id(post.getId())
                .content(version == null ? null : version.getContent())
                .postStatus(post.getStatus())
                .versionStatus(version == null ? null : version.getStatus())
                .visibility(post.getVisibility())
                .rejectionReason(version == null ? null : version.getRejectionReason())
                .imageCount(version == null ? 0 : version.getImages().size())
                .documentCount(version == null ? 0 : version.getDocuments().size())
                .reactions(safe(post.getReactionCount()))
                .comments(safe(post.getCommentCount()))
                .shares(safe(post.getShareCount()))
                .createdAt(post.getCreatedAt())
                .updatedAt(post.getUpdatedAt())
                .reviewSubmittedAt(version == null ? null : version.getReviewSubmittedAt())
                .reviewedAt(version == null ? null : version.getReviewedAt())
                .build();
    }

    private static long safe(Long value) {
        return value == null ? 0L : value;
    }
}
