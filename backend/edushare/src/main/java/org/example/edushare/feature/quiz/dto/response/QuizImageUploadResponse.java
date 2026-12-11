package org.example.edushare.feature.quiz.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.quiz.QuizImageUrls;
import org.example.edushare.feature.quiz.entity.QuizImageUpload;

import java.time.LocalDateTime;

@Data
@Builder
public class QuizImageUploadResponse {
    private String uploadReference;
    private String imageUrl;
    private String originalName;
    private String contentType;
    private LocalDateTime expiresAt;

    public static QuizImageUploadResponse from(QuizImageUpload upload) {
        return QuizImageUploadResponse.builder()
                .uploadReference(upload.getId())
                .imageUrl(QuizImageUrls.forUpload(upload.getId()))
                .originalName(upload.getOriginalName())
                .contentType(upload.getContentType())
                .expiresAt(upload.getExpiresAt())
                .build();
    }
}
