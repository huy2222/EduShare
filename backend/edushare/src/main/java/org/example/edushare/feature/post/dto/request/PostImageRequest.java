package org.example.edushare.feature.post.dto.request;

import jakarta.validation.constraints.Min;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PostImageRequest {
    private String uploadReference;

    /** Existing image link id when editing a post. */
    private String existingImageId;

    @Min(0)
    private Integer displayOrder;
}
