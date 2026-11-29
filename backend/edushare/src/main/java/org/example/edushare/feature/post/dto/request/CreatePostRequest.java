package org.example.edushare.feature.post.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.example.edushare.feature.post.entity.PostVisibility;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreatePostRequest {
    @Size(max = 10000)
    private String content;

    @NotNull
    private PostVisibility visibility;

    @Valid
    @Builder.Default
    private List<PostImageRequest> images = new ArrayList<>();

    @Valid
    @Builder.Default
    private List<PostDocumentRequest> documents = new ArrayList<>();
}
