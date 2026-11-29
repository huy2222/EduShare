package org.example.edushare.feature.post.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;

import java.time.LocalDateTime;

@Data
@Builder
public class PostModerationListItemResponse {
    private String id;
    private String versionId;
    private String content;
    private String authorName;
    private String authorEmail;
    private PostStatus status;
    private PostVersionStatus versionStatus;
    private PostVisibility visibility;
    private int imageCount;
    private int documentCount;
    private LocalDateTime createdAt;
    private LocalDateTime reviewSubmittedAt;

    public static PostModerationListItemResponse from(Post post) {
        PostVersion version = post.getLatestVersion();
        String name = post.getAuthor().getProfile() == null ? null : post.getAuthor().getProfile().getFullName();
        return builder()
                .id(post.getId())
                .versionId(version == null ? null : version.getId())
                .content(version == null ? null : version.getContent())
                .authorName(name == null || name.isBlank() ? post.getAuthor().getEmail() : name)
                .authorEmail(post.getAuthor().getEmail())
                .status(post.getStatus())
                .versionStatus(version == null ? null : version.getStatus())
                .visibility(post.getVisibility())
                .imageCount(version == null ? 0 : version.getImages().size())
                .documentCount(version == null ? 0 : version.getDocuments().size())
                .createdAt(post.getCreatedAt())
                .reviewSubmittedAt(version == null ? null : version.getReviewSubmittedAt())
                .build();
    }
}
