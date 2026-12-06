package org.example.edushare.feature.post.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.example.edushare.feature.post.PostImageUrls;
import org.example.edushare.feature.post.entity.PostImageUpload;
import org.example.edushare.feature.post.entity.PostImageUploadStatus;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PostImageUploadResponse {
    private String uploadReference;
    private String previewUrl;
    private PostImageUploadStatus uploadStatus;

    public static PostImageUploadResponse from(PostImageUpload upload) {
        return PostImageUploadResponse.builder()
                .uploadReference(upload.getId())
                .previewUrl(PostImageUrls.forUpload(upload.getId()))
                .uploadStatus(upload.getStatus())
                .build();
    }
}
