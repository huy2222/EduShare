package org.example.edushare.feature.post.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.example.edushare.feature.post.entity.PostVisibility;

import java.util.List;

/**
 * Updates one post version. A null attachment list means "keep the current
 * attachments"; an empty list explicitly removes that attachment type.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PostEditRequest {
    @Size(max = 10000)
    private String content;

    @NotNull
    private PostVisibility visibility;

    @Valid
    private List<PostImageRequest> images;

    @Valid
    private List<PostDocumentRequest> documents;
}
