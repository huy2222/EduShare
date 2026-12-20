package org.example.edushare.feature.document.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.document.dto.response.PublishedDocumentResponse;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.DocumentComment;
import org.example.edushare.feature.document.entity.DocumentCommentLike;
import org.example.edushare.feature.document.entity.DocumentInteraction;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentCommentRepository;
import org.example.edushare.feature.document.repository.DocumentCommentLikeRepository;
import org.example.edushare.feature.document.repository.DocumentInteractionRepository;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;
import org.example.edushare.feature.report.repository.ContentReportRepository;
import org.example.edushare.feature.user.ProfileUrls;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.core.exception.SdkException;

import java.time.LocalDateTime;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@Slf4j
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PublishedDocumentService {
    private static final Sort NEWEST = Sort.by(Sort.Direction.DESC, "createdAt", "id");
    private static final Sort OLDEST = Sort.by(Sort.Direction.ASC, "createdAt", "id");
    private static final int MAX_COMMENT_DEPTH = 8;

    private final DocumentRepository documents;
    private final DocumentCommentRepository comments;
    private final DocumentCommentLikeRepository commentLikes;
    private final DocumentInteractionRepository interactions;
    private final UserRepository users;
    private final DocumentPreviewService previewService;
    private final GuestDocumentPreviewService guestPreviewService;
    private final R2StorageService storageService;
    private final ContentReportRepository contentReports;

    public record Results<T>(List<T> items, long total, boolean hasNext) {
        static <T> Results<T> from(Page<T> page) {
            return new Results<>(page.getContent(), page.getTotalElements(), page.hasNext());
        }
    }

    public record RatingSummary(double average, long total, long[] counts) {}
    public record Uploader(String id, String name, String avatarUrl, String bio, String majorName, LocalDateTime joinedAt,
                           long publishedDocuments) {}
    public record Detail(PublishedDocumentResponse document, boolean previewAvailable, RatingSummary ratings,
                         Uploader uploader, List<PublishedDocumentResponse> relatedDocuments) {}
    public record Viewer(boolean favorite, Integer rating, boolean isOwner, boolean reported) {}
    public record Comment(String id, String authorId, String author, String authorAvatarUrl, String body,
                          LocalDateTime createdAt, long likeCount, boolean liked, long replyCount,
                          boolean isOwner, boolean reported, String parentId, String replyToAuthor) {
        static Comment from(DocumentComment comment, LikeState likes, long replyCount, boolean isOwner, boolean reported) {
            User author = comment.getAuthor();
            DocumentComment parent = comment.getParent();
            String replyToAuthor = parent == null ? null : PublishedDocumentResponse.displayName(parent.getAuthor());
            return new Comment(
                    comment.getId(),
                    author == null ? null : author.getId(),
                    PublishedDocumentResponse.displayName(author),
                    ProfileUrls.avatarUrl(author),
                    comment.getBody(),
                    comment.getCreatedAt(),
                    likes.likeCount(),
                    likes.liked(),
                    replyCount,
                    isOwner,
                    reported,
                    parent == null ? null : parent.getId(),
                    replyToAuthor);
        }
    }
    public record LikeState(long likeCount, boolean liked) {}
    private static final LikeState NO_LIKES = new LikeState(0, false);
    public record FileContent(String name, byte[] bytes) {}

    public Results<PublishedDocumentResponse> list(String query, int page) {
        String search = query.strip().toLowerCase(Locale.ROOT);
        return Results.from(documents.searchPublished(DocumentStatus.PUBLISHED, ScanStatus.CLEAN,
                search, page(page, 12, NEWEST)).map(PublishedDocumentResponse::from));
    }

    @Transactional
    public Detail detail(String id) {
        if (documents.incrementPublishedViewCount(id, DocumentStatus.PUBLISHED, ScanStatus.CLEAN) == 0) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        Document document = findPublished(id);
        User uploader = document.getUploader();
        var profile = uploader.getProfile();
        var uploaderInfo = new Uploader(
                uploader.getId(),
                PublishedDocumentResponse.displayName(uploader),
                ProfileUrls.avatarUrl(uploader),
                profile == null ? null : profile.getBio(),
                profile == null || profile.getMajor() == null ? null : profile.getMajor().getName(),
                uploader.getCreatedAt(),
                documents.countByUploaderIdAndStatusAndScanStatus(
                        uploader.getId(), DocumentStatus.PUBLISHED, ScanStatus.CLEAN));
        var related = documents.findRelatedPublishedDocuments(
                        publishedVersion(document).getSubject().getId(), id,
                        DocumentStatus.PUBLISHED, ScanStatus.CLEAN, PageRequest.of(0, 3))
                .stream().map(PublishedDocumentResponse::from).toList();
        return new Detail(PublishedDocumentResponse.from(document),
                previewService.resolvePreviewObjectKey(publishedVersion(document)) != null, ratings(id), uploaderInfo, related);
    }

    public byte[] preview(String id) {
        Document document = findPublished(id);
        String key = previewService.resolvePreviewObjectKey(publishedVersion(document));
        if (key == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Tài liệu chưa có bản xem trước.");
        }
        return readFile(id, key);
    }

    public byte[] guestPreview(String id) {
        byte[] pdf = preview(id);
        try {
            return guestPreviewService.render(pdf);
        } catch (IOException | IllegalArgumentException exception) {
            log.warn("Unable to render guest preview for document {}", id, exception);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Chưa thể tạo bản xem trước. Vui lòng thử lại sau.");
        }
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.hasUserRight('DOCUMENT_DOWNLOAD')")
    public FileContent download(String id) {
        Document document = findPublished(id);
        DocumentVersion version = publishedVersion(document);
        byte[] content = readFile(id, version.getFileUrl());
        if (documents.incrementPublishedDownloadCount(id, DocumentStatus.PUBLISHED, ScanStatus.CLEAN) == 0) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        return new FileContent(version.getFileName(), content);
    }

    public Results<Comment> comments(String id, String parentId, int page, String email) {
        requirePublished(id);
        var pageable = page(page, 20, parentId == null ? NEWEST : OLDEST);
        if (parentId != null) {
            findComment(id, parentId);
        }
        var rows = parentId == null ? comments.findByDocumentIdAndParentIsNullAndHiddenFalse(id, pageable)
                : comments.findByDocumentIdAndParentIdAndHiddenFalse(id, parentId, pageable);
        if (rows.isEmpty()) {
            return new Results<>(List.of(), rows.getTotalElements(), rows.hasNext());
        }

        var ids = rows.getContent().stream().map(DocumentComment::getId).toList();
        var likes = new HashMap<String, LikeState>();
        var replies = new HashMap<String, Long>();
        String viewerId = email == null ? null : currentUser(email).getId();
        Set<String> reportedIds = viewerId == null ? Set.of()
                : contentReports.findOpenReportedTargetIds(
                        viewerId, ReportTargetType.COMMENT, ids, ReportStatus.OPEN_STATUSES);
        commentLikes.summarize(ids, viewerId).forEach(row ->
                likes.put(row.getCommentId(), new LikeState(row.getTotal(), row.getViewerLikes() > 0)));
        comments.countReplies(ids).forEach(row -> replies.put(row.getParentId(), row.getTotal()));
        return Results.from(rows.map(comment -> Comment.from(
                comment,
                likes.getOrDefault(comment.getId(), NO_LIKES),
                replies.getOrDefault(comment.getId(), 0L),
                viewerId != null && comment.getAuthor().getId().equals(viewerId),
                reportedIds.contains(comment.getId()))));
    }

    @Transactional
    public Comment addComment(String id, String email, String body, String parentId) {
        Document document = lockPublished(id);
        DocumentComment parent = parentId == null ? null : findThread(id, parentId);
        DocumentComment comment = comments.save(new DocumentComment(document, currentUser(email), body.strip(), parent));
        return Comment.from(comment, NO_LIKES, 0, true, false);
    }

    @Transactional
    public LikeState likeComment(String documentId, String commentId, String email, boolean liked) {
        lockPublished(documentId);
        DocumentComment comment = findComment(documentId, commentId);
        User user = currentUser(email);
        var existing = commentLikes.findByCommentIdAndUserId(commentId, user.getId());
        if (liked && existing.isEmpty()) {
            commentLikes.save(new DocumentCommentLike(comment, user));
        }
        if (!liked) {
            existing.ifPresent(commentLikes::delete);
        }
        return new LikeState(commentLikes.countByCommentId(commentId), liked);
    }

    private DocumentComment findThread(String documentId, String parentId) {
        DocumentComment parent = findComment(documentId, parentId);
        int parentDepth = 0;
        DocumentComment cursor = parent.getParent();
        while (cursor != null) {
            parentDepth += 1;
            if (parentDepth >= MAX_COMMENT_DEPTH) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Đã đạt giới hạn độ sâu tối đa cho bình luận lồng nhau.");
            }
            cursor = cursor.getParent();
        }
        return parent;
    }

    private DocumentComment findComment(String documentId, String commentId) {
        return comments.findByIdAndDocumentIdAndHiddenFalse(commentId, documentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Bình luận không tồn tại."));
    }

    public Viewer viewer(String id, String email) {
        Document document = findPublished(id);
        User user = currentUser(email);
        boolean isOwner = document.getUploader().getId().equals(user.getId());
        boolean reported = contentReports.existsByReporterIdAndTargetTypeAndTargetIdAndStatusIn(
                user.getId(), ReportTargetType.DOCUMENT, id, ReportStatus.OPEN_STATUSES);
        return interactions.findByDocumentIdAndUserId(id, user.getId())
                .map(i -> new Viewer(i.isFavorite(), i.getRating(), isOwner, reported))
                .orElse(new Viewer(false, null, isOwner, reported));
    }

    @Transactional
    public RatingSummary rate(String id, String email, int stars) {
        DocumentInteraction interaction = getInteraction(lockPublished(id), currentUser(email));
        interaction.setRating(stars);
        interactions.saveAndFlush(interaction);
        RatingSummary summary = ratings(id);
        documents.updateAverageRating(id, summary.average());
        return summary;
    }

    @Transactional
    public void favorite(String id, String email, boolean favorite) {
        Document document = lockPublished(id);
        User user = currentUser(email);
        var existing = interactions.findByDocumentIdAndUserId(id, user.getId());
        if (!favorite && existing.isEmpty()) {
            return;
        }
        DocumentInteraction interaction = existing.orElseGet(() -> new DocumentInteraction(document, user));
        interaction.setFavorite(favorite);
        if (!favorite && interaction.getRating() == null) {
            interactions.delete(interaction);
        } else {
            interactions.save(interaction);
        }
    }

    public Results<PublishedDocumentResponse> favorites(String email, String query, int page) {
        return Results.from(interactions.searchFavorites(currentUser(email).getId(),
                DocumentStatus.PUBLISHED, ScanStatus.CLEAN, query.strip().toLowerCase(Locale.ROOT),
                page(page, 12, Sort.by(Sort.Direction.DESC, "favoritedAt", "id")))
                .map(interaction -> PublishedDocumentResponse.from(interaction.getDocument())));
    }

    private RatingSummary ratings(String id) {
        long[] counts = new long[6];
        long sum = 0;
        for (var row : interactions.countRatings(id)) {
            counts[row.getStars()] = row.getTotal();
            sum += row.getStars() * row.getTotal();
        }
        long total = Arrays.stream(counts).sum();
        return new RatingSummary(total == 0 ? 0 : (double) sum / total, total, counts);
    }

    private DocumentInteraction getInteraction(Document document, User user) {
        return interactions.findByDocumentIdAndUserId(document.getId(), user.getId())
                .orElseGet(() -> new DocumentInteraction(document, user));
    }

    private Document findPublished(String id) {
        return documents.findDetailedById(id).filter(this::isPublished)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
    }

    private void requirePublished(String id) {
        if (!documents.existsByIdAndStatusAndScanStatus(id, DocumentStatus.PUBLISHED, ScanStatus.CLEAN)) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
    }

    private byte[] readFile(String id, String key) {
        try {
            return storageService.getObjectBytes(key).asByteArray();
        } catch (SdkException | IllegalArgumentException exception) {
            log.warn("Unable to read published document {}", id, exception);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Tệp hiện chưa tải được.");
        }
    }

    private Document lockPublished(String id) {
        return documents.findForInteraction(id).filter(this::isPublished)
                .orElseThrow(() -> new AppException(ErrorCode.DOCUMENT_NOT_FOUND));
    }

    private boolean isPublished(Document document) {
        DocumentVersion version = document.getPublishedVersion();
        return document.getStatus() == DocumentStatus.PUBLISHED
                && version != null
                && version.getStatus() == org.example.edushare.feature.document.entity.DocumentVersionStatus.APPROVED
                && version.getScanStatus() == ScanStatus.CLEAN;
    }

    private DocumentVersion publishedVersion(Document document) {
        if (document.getPublishedVersion() == null) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        return document.getPublishedVersion();
    }

    private User currentUser(String email) {
        return users.findByEmail(email).orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }

    private PageRequest page(int page, int size, Sort sort) {
        if (page < 0 || page > Integer.MAX_VALUE / size) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Số trang không hợp lệ.");
        }
        return PageRequest.of(page, size, sort);
    }
}
