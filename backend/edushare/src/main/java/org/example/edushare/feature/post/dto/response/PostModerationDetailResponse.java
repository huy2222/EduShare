package org.example.edushare.feature.post.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.post.PostImageUrls;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostModeration;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVisibility;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class PostModerationDetailResponse {
    private String id;
    private String versionId;
    private String content;
    private String authorName;
    private String authorEmail;
    private PostVisibility visibility;
    private String status;
    private String versionStatus;
    private String rejectionReason;
    private LocalDateTime createdAt;
    private LocalDateTime reviewSubmittedAt;
    private List<Image> images;
    private List<Document> documents;
    private List<History> history;
    private List<Version> versions;

    public record Image(String id, String imageUrl, Integer displayOrder) {}
    public record Document(
            String id,
            String documentVersionId,
            String title,
            Integer displayOrder,
            String fileName,
            String fileType,
            String previewStatus,
            String previewError) {}
    public record History(String id, String action, String reason, String moderatorName, LocalDateTime createdAt) {}

    public record Version(String id, Integer versionNumber, String content,
                          String status, String rejectionReason,
                          LocalDateTime createdAt, LocalDateTime updatedAt,
                          LocalDateTime reviewSubmittedAt, LocalDateTime reviewedAt) {}

    public static PostModerationDetailResponse from(Post post, List<PostModeration> history) {
        return from(post, history, List.of());
    }

    public static PostModerationDetailResponse from(Post post, List<PostModeration> history,
                                                    List<PostVersion> versions) {
        PostVersion version = post.getLatestVersion();
        String authorName = post.getAuthor().getProfile() == null ? null : post.getAuthor().getProfile().getFullName();
        return builder()
                .id(post.getId())
                .versionId(version == null ? null : version.getId())
                .content(version == null ? null : version.getContent())
                .authorName(authorName == null || authorName.isBlank() ? post.getAuthor().getEmail() : authorName)
                .authorEmail(post.getAuthor().getEmail())
                .visibility(post.getVisibility())
                .status(post.getStatus().name())
                .versionStatus(version == null ? null : version.getStatus().name())
                .rejectionReason(version == null ? null : version.getRejectionReason())
                .createdAt(post.getCreatedAt())
                .reviewSubmittedAt(version == null ? null : version.getReviewSubmittedAt())
                .images(version == null ? List.of() : version.getImages().stream()
                        .map(image -> new Image(image.getId(), PostImageUrls.normalize(image.getImageUrl()), image.getDisplayOrder())).toList())
                .documents(version == null ? List.of() : version.getDocuments().stream()
                        .map(link -> {
                            var document = link.getDocument();
                            var fileType = document.getFileType();
                            var previewStatus = document.getPreviewStatus();
                            return new Document(
                                    document.getId(),
                                    document.getLatestVersion() == null ? null : document.getLatestVersion().getId(),
                                    document.getTitle(),
                                    link.getDisplayOrder(),
                                    document.getFileName(),
                                    fileType == null ? null : fileType.name(),
                                    previewStatus == null ? null : previewStatus.name(),
                                    document.getPreviewError());
                        }).toList())
                .history(history.stream().map(item -> new History(
                        item.getId(), item.getAction().name(), item.getReason(),
                        item.getModerator().getProfile() == null ? item.getModerator().getEmail() : item.getModerator().getProfile().getFullName(),
                        item.getCreatedAt())).toList())
                .versions(versions.stream().map(item -> new Version(
                        item.getId(), item.getVersionNumber(), item.getContent(),
                        item.getStatus() == null ? null : item.getStatus().name(),
                        item.getRejectionReason(), item.getCreatedAt(), item.getUpdatedAt(),
                        item.getReviewSubmittedAt(), item.getReviewedAt())).toList())
                .build();
    }
}
