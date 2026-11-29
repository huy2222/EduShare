package org.example.edushare.feature.post.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PostDocumentRequest {
    @NotBlank
    private String documentId;

    @Min(0)
    private Integer displayOrder;
}
