package org.example.edushare.feature.post.dto.response;

import lombok.Builder;
import lombok.Data;
import org.example.edushare.feature.post.PostImageUrls;
import org.example.edushare.feature.post.PostAttachmentSnapshot;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostModeration;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.entity.PostReviewDecision;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class PostModerationDetailResponse {
    private String id;
    private String versionId;
    private Long versionLockVersion;
    private String content;
    private String authorId;
    private String authorName;
    private String authorEmail;
    private String authorFacultyName;
    private String authorMajorName;
    private PostVisibility visibility;
    private String status;
    private String versionStatus;
    private String rejectionReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private LocalDateTime publishedAt;
    private LocalDateTime reviewedAt;
    private String reviewedBy;
    private boolean everPublished;
    private long viewCount;
    private long reactionCount;
    private long commentCount;
    private long shareCount;
    private LocalDateTime reviewSubmittedAt;
    private List<Image> images;
    private List<Document> documents;
    private List<History> history;
    private List<Version> versions;
    private List<PostReviewDecisionResponse> decisions;

    public record Image(String id, String imageUrl, Integer displayOrder) {}
    public record Document(
            String id,
            String documentVersionId,
            String title,
            Integer displayOrder,
            String fileName,
            String fileType,
            String previewStatus,
            String previewError,
            String status,
            String scanStatus,
            Long fileSize,
            Long documentVersionLockVersion,
            boolean reusableApproved,
            boolean stale) {}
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
        return from(post, history, versions, List.of());
    }

    public static PostModerationDetailResponse from(Post post, List<PostModeration> history,
                                                    List<PostVersion> versions,
                                                    List<PostReviewDecision> decisions) {
        PostVersion version = post.getLatestVersion();
        var authorProfile = post.getAuthor().getProfile();
        String authorName = authorProfile == null ? null : authorProfile.getFullName();
        var authorMajor = authorProfile == null ? null : authorProfile.getMajor();
        return builder()
                .id(post.getId())
                .versionId(version == null ? null : version.getId())
                .versionLockVersion(version == null ? null : version.getLockVersion())
                .content(version == null ? null : version.getContent())
                .authorId(post.getAuthor().getId())
                .authorName(authorName == null || authorName.isBlank() ? post.getAuthor().getEmail() : authorName)
                .authorEmail(post.getAuthor().getEmail())
                .authorFacultyName(authorMajor == null || authorMajor.getFaculty() == null
                        ? null : authorMajor.getFaculty().getName())
                .authorMajorName(authorMajor == null ? null : authorMajor.getName())
                .visibility(post.getVisibility())
                .status(post.getStatus().name())
                .versionStatus(version == null ? null : version.getStatus().name())
                .rejectionReason(version == null ? null : version.getRejectionReason())
                .createdAt(post.getCreatedAt())
                .updatedAt(post.getUpdatedAt())
                .publishedAt(post.getPublishedAt())
                .reviewedAt(version == null ? null : version.getReviewedAt())
                .reviewedBy(version == null || version.getReviewedBy() == null ? null
                        : version.getReviewedBy().getProfile() == null
                        ? version.getReviewedBy().getEmail()
                        : version.getReviewedBy().getProfile().getFullName())
                .everPublished(post.getPublishedVersion() != null)
                .viewCount(post.getViewCount() == null ? 0 : post.getViewCount())
                .reactionCount(post.getReactionCount() == null ? 0 : post.getReactionCount())
                .commentCount(post.getCommentCount() == null ? 0 : post.getCommentCount())
                .shareCount(post.getShareCount() == null ? 0 : post.getShareCount())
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
                                    link.getDocumentVersion() == null ? null : link.getDocumentVersion().getId(),
                                    document.getTitle(),
                                    link.getDisplayOrder(),
                                    document.getFileName(),
                                    fileType == null ? null : fileType.name(),
                                    previewStatus == null ? null : previewStatus.name(),
                                    document.getPreviewError(),
                                    document.getStatus().name().equals("HIDDEN") ? "HIDDEN"
                                            : document.getLatestVersion() == null ? document.getStatus().name()
                                            : document.getLatestVersion().getStatus().name(),
                                    document.getLatestVersion() == null ? null : document.getLatestVersion().getScanStatus().name(),
                                    document.getLatestVersion() == null ? document.getFileSize() : document.getLatestVersion().getFileSize(),
                                    link.getDocumentVersionLockVersion(),
                                    document.getStatus().name().equals("PUBLISHED")
                                            && document.getPublishedVersion() != null
                                            && document.getLatestVersion() != null
                                            && link.getDocumentVersion() != null
                                            && link.getDocumentVersion().getId().equals(document.getLatestVersion().getId())
                                            && document.getPublishedVersion().getId().equals(document.getLatestVersion().getId())
                                            && document.getLatestVersion().getStatus().name().equals("APPROVED")
                                            && document.getLatestVersion().getScanStatus().name().equals("CLEAN"),
                                    link.getDocumentVersion() == null || document.getLatestVersion() == null
                                            || !link.getDocumentVersion().getId().equals(document.getLatestVersion().getId())
                                            || (link.getDocumentSnapshotHash() != null
                                                && !link.getDocumentSnapshotHash().equals(
                                                        PostAttachmentSnapshot.fingerprint(document.getLatestVersion()))));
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
                .decisions(decisions.stream()
                        .filter(item -> version != null && (version.getStatus() != org.example.edushare.feature.post.entity.PostVersionStatus.PENDING
                                || version.getLockVersion().equals(item.getPostVersionLockVersion())))
                        .map(PostReviewDecisionResponse::from).toList())
                .build();
    }
}
