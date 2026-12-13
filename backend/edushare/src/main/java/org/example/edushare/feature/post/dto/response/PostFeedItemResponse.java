package org.example.edushare.feature.post.dto.response;

import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersionStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.post.PostImageUrls;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.user.ProfileUrls;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.List;

public record PostFeedItemResponse(
        String id,
        String authorId,
        String author,
        String authorInitial,
        String authorAvatarUrl,
        String content,
        String audience,
        String visibility,
        LocalDateTime createdAt,
        long reactions,
        long comments,
        long shares,
        long saves,
        boolean likedByMe,
        boolean savedByMe,
        boolean reportedByMe,
        String subjectId,
        String subject,
        List<Image> images,
        List<DocumentItem> documents
) {
    public record Image(String id, String imageUrl, Integer displayOrder) {}

    public record DocumentItem(
            String id,
            String title,
            String fileName,
            String fileType,
            Long fileSize,
            String subjectId,
            String subjectCode,
            String subjectName,
            boolean available
    ) {}

    public static PostFeedItemResponse from(Post post) {
        return from(post, false, false, false);
    }

    public static PostFeedItemResponse from(Post post, boolean likedByMe, boolean savedByMe, boolean reportedByMe) {
        return from(post, likedByMe, savedByMe, reportedByMe, safe(post.getCommentCount()));
    }

    public static PostFeedItemResponse from(
            Post post,
            boolean likedByMe,
            boolean savedByMe,
            boolean reportedByMe,
            long visibleCommentCount
    ) {
        PostVersion version = post.getPublishedVersion();
        if (version == null) version = post.getLatestVersion();
        String author = displayName(post);
        List<DocumentItem> documents = version == null ? List.of() : version.getDocuments().stream()
                .sorted((left, right) -> Integer.compare(left.getDisplayOrder(), right.getDisplayOrder()))
                .map(link -> {
                    Document document = link.getDocument();
                    var subject = document.getSubject();
                    return new DocumentItem(
                            document.getId(),
                            document.getTitle(),
                            document.getFileName(),
                            document.getFileType() == null ? null : document.getFileType().name(),
                            document.getFileSize(),
                            subject == null ? null : subject.getId(),
                            subject == null ? null : subject.getCode(),
                            subject == null ? null : subject.getName(),
                            isDocumentAvailable(document));
                }).toList();
        String subjectId = documents.isEmpty() ? null : documents.get(0).subjectId();
        String subject = documents.isEmpty() ? null : documents.get(0).subjectName();
        return new PostFeedItemResponse(
                post.getId(),
                post.getAuthor().getId(),
                author,
                author.substring(0, 1).toUpperCase(),
                ProfileUrls.avatarUrl(post.getAuthor()),
                version == null ? null : version.getContent(),
                audience(post),
                post.getVisibility().name(),
                post.getPublishedAt() == null ? post.getCreatedAt() : post.getPublishedAt(),
                safe(post.getReactionCount()),
                Math.max(0L, visibleCommentCount),
                safe(post.getShareCount()),
                safe(post.getSaveCount()),
                likedByMe,
                savedByMe,
                reportedByMe,
                subjectId,
                subject,
                version == null ? List.of() : version.getImages().stream()
                        .sorted((left, right) -> Integer.compare(left.getDisplayOrder(), right.getDisplayOrder()))
                        .map(image -> new Image(image.getId(), PostImageUrls.normalize(image.getImageUrl()), image.getDisplayOrder())).toList(),
                documents);
    }

    private static boolean isDocumentAvailable(Document document) {
        var published = document.getPublishedVersion();
        return document.getStatus() == DocumentStatus.PUBLISHED
                && published != null
                && published.getStatus() == DocumentVersionStatus.APPROVED
                && published.getScanStatus() == ScanStatus.CLEAN;
    }

    private static String displayName(Post post) {
        var profile = post.getAuthor().getProfile();
        if (profile != null && StringUtils.hasText(profile.getFullName())) return profile.getFullName();
        return "Thành viên EduShare";
    }

    private static String audience(Post post) {
        return switch (post.getVisibility()) {
            case PUBLIC -> "Công khai sinh viên";
            case FRIENDS -> "Chỉ bạn bè";
            case FOLLOWERS -> "Người theo dõi";
            case PRIVATE -> "Chỉ mình tôi";
        };
    }

    private static long safe(Long value) {
        return value == null ? 0L : value;
    }
}
