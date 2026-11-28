package org.example.edushare.feature.document.dto.response;

import lombok.Builder;
import lombok.Value;
import org.example.edushare.feature.document.entity.Document;

import java.time.LocalDateTime;
import java.util.UUID;

@Value
@Builder
public class MyDocumentListItemResponse {
    UUID id;
    String code;
    String title;
    String description;
    String subjectCode;
    String subjectName;
    String fileName;
    String fileType;
    Long fileSize;
    String documentType;
    String status;
    boolean published;
    String scanStatus;
    Long downloadCount;
    Long viewCount;
    Double averageRating;
    Long ratingCount;
    Long commentCount;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;

    public static MyDocumentListItemResponse from(Document document, long ratingCount, long commentCount) {
        MyDocumentResponse source = MyDocumentResponse.from(document, ratingCount, commentCount);
        return MyDocumentListItemResponse.builder()
                .id(source.getId())
                .code(source.getCode())
                .title(source.getTitle())
                .description(source.getDescription())
                .subjectCode(source.getSubjectCode())
                .subjectName(source.getSubjectName())
                .fileName(source.getFileName())
                .fileType(source.getFileType())
                .fileSize(source.getFileSize())
                .documentType(source.getDocumentType())
                .status(source.getStatus())
                .published(source.isPublished())
                .scanStatus(source.getScanStatus())
                .downloadCount(source.getDownloadCount())
                .viewCount(source.getViewCount())
                .averageRating(source.getAverageRating())
                .ratingCount(source.getRatingCount())
                .commentCount(source.getCommentCount())
                .createdAt(source.getCreatedAt())
                .updatedAt(source.getUpdatedAt())
                .build();
    }
}
