package org.example.edushare.feature.post.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreatePostResponse {
    private String postId;
    private String postVersionId;
    private Integer versionNumber;
    private PostStatus postStatus;
    private PostVersionStatus versionStatus;
    private PostVisibility visibility;
    private int imageCount;
    private int documentCount;
    private LocalDateTime createdAt;
    private LocalDateTime reviewSubmittedAt;
}
