package org.example.edushare.feature.post.service;

import javax.imageio.ImageIO;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.post.PostImageUrls;
import org.example.edushare.feature.post.PostAttachmentSnapshot;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.post.dto.request.CreatePostRequest;
import org.example.edushare.feature.post.dto.request.PostEditRequest;
import org.example.edushare.feature.post.dto.request.PostDocumentRequest;
import org.example.edushare.feature.post.dto.request.PostImageRequest;
import org.example.edushare.feature.post.dto.response.CreatePostResponse;
import org.example.edushare.feature.post.dto.response.PostImageUploadResponse;
import org.example.edushare.feature.post.dto.response.PostFeedPageResponse;
import org.example.edushare.feature.post.dto.response.PostFeedItemResponse;
import org.example.edushare.feature.post.dto.response.MyPostPageResponse;
import org.example.edushare.feature.post.dto.response.PostModerationDetailResponse;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostImageUpload;
import org.example.edushare.feature.post.entity.PostImageUploadStatus;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionDocument;
import org.example.edushare.feature.post.entity.PostVersionImage;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostActivityEvent;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostImageUploadRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionDocumentRepository;
import org.example.edushare.feature.post.repository.PostVersionImageRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.post.repository.PostModerationRepository;
import org.example.edushare.feature.post.repository.PostActivityEventRepository;
import org.example.edushare.feature.notification.service.NotificationService;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class PostService {
    private static final int MAX_IMAGES = 20;
    private static final int MAX_DOCUMENTS = 10;
    private static final long MAX_IMAGE_SIZE = 10L * 1024 * 1024;

    private final PostRepository postRepository;
    private final PostVersionRepository postVersionRepository;
    private final PostModerationRepository moderationRepository;
    private final PostActivityEventRepository activityEventRepository;
    private final PostVersionImageRepository imageRepository;
    private final PostVersionDocumentRepository documentLinkRepository;
    private final PostImageUploadRepository imageUploadRepository;
    private final DocumentRepository documentRepository;
    private final UserRepository userRepository;
    private final R2StorageService storageService;
    private final PostInteractionService postInteractionService;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public PostFeedPageResponse feed(int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 30);
        Pageable pageable = PageRequest.of(safePage, safeSize,
                Sort.by(Sort.Direction.DESC, "publishedAt"));
        return PostFeedPageResponse.from(postRepository.findPublishedFeed(
                PostStatus.PUBLISHED, PostVersionStatus.APPROVED,
                PostVisibility.PUBLIC, pageable));
    }

    @Transactional(readOnly = true)
    public PostFeedItemResponse publicFeedPost(String postId) {
        Post post = postRepository.findDetailedById(postId)
                .filter(item -> item.getStatus() == PostStatus.PUBLISHED
                        && item.getVisibility() == PostVisibility.PUBLIC
                        && item.getPublishedVersion() != null
                        && item.getPublishedVersion().getStatus() == PostVersionStatus.APPROVED)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        return PostFeedItemResponse.from(post);
    }

    @Transactional(readOnly = true)
    public PostFeedPageResponse myFeed(int page, int size) {
        User author = currentUser();
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 30);
        Pageable pageable = PageRequest.of(safePage, safeSize,
                Sort.by(Sort.Direction.DESC, "publishedAt"));
        return PostFeedPageResponse.from(postRepository.findPublishedFeedByAuthor(
                author.getId(), PostStatus.PUBLISHED, PostVersionStatus.APPROVED,
                PostVisibility.PUBLIC, pageable));
    }

    @Transactional(readOnly = true)
    public MyPostPageResponse mine(int page, int size) {
        User author = currentUser();
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        return MyPostPageResponse.from(postRepository.findMine(
                author.getId(), PostStatus.DELETED, PageRequest.of(safePage, safeSize)));
    }

    @Transactional(readOnly = true)
    public PostModerationDetailResponse mineDetail(String postId) {
        User author = currentUser();
        Post post = postRepository.findDetailedById(postId)
                .filter(item -> item.getAuthor().getId().equals(author.getId()))
                .filter(item -> item.getStatus() != PostStatus.DELETED)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        return PostModerationDetailResponse.from(post,
                moderationRepository.findAllByPostIdOrderByCreatedAtDesc(postId),
                postVersionRepository.findAllByPostIdOrderByVersionNumberDesc(postId));
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.hasUserRight('POST_CREATE')")
    public CreatePostResponse create(@Valid CreatePostRequest request) {
        User author = currentUser();
        List<PostImageRequest> images = request.getImages() == null ? List.of() : request.getImages();
        List<PostDocumentRequest> documents = request.getDocuments() == null ? List.of() : request.getDocuments();
        if (images.size() > MAX_IMAGES || documents.size() > MAX_DOCUMENTS) {
            throw new AppException(ErrorCode.POST_ATTACHMENT_LIMIT_EXCEEDED);
        }
        if (request.getVisibility() == PostVisibility.FOLLOWERS) {
            throw new AppException(ErrorCode.POST_VISIBILITY_UNSUPPORTED);
        }
        String content = StringUtils.hasText(request.getContent()) ? request.getContent().trim() : null;
        if (content != null && content.length() > 10000) {
            throw new AppException(ErrorCode.POST_CONTENT_TOO_LONG);
        }
        if (!StringUtils.hasText(content) && images.isEmpty() && documents.isEmpty()) {
            throw new AppException(ErrorCode.POST_EMPTY);
        }
        validateOrders(images.stream().map(PostImageRequest::getDisplayOrder).toList());
        validateNewImageRequests(images);
        validateOrders(documents.stream().map(PostDocumentRequest::getDisplayOrder).toList());

        List<PostImageUpload> uploadedImages = images.stream().map(item -> imageUploadRepository
                .findByIdAndOwnerIdAndStatus(item.getUploadReference(), author.getId(), PostImageUploadStatus.READY)
                .filter(upload -> upload.getExpiresAt().isAfter(LocalDateTime.now()))
                .orElseThrow(() -> new AppException(ErrorCode.POST_IMAGE_UPLOAD_INVALID))).toList();
        uploadedImages.forEach(upload -> {
            if (upload.getStatus() != PostImageUploadStatus.READY) {
                throw new AppException(ErrorCode.POST_IMAGE_UPLOAD_INVALID);
            }
        });

        Set<String> documentIds = documents.stream().map(PostDocumentRequest::getDocumentId).collect(Collectors.toSet());
        if (documentIds.size() != documents.size()) {
            throw new AppException(ErrorCode.POST_DOCUMENT_DUPLICATE);
        }
        Map<String, Document> availableDocuments = documentRepository.findAllById(documentIds).stream()
                .collect(Collectors.toMap(Document::getId, Function.identity()));
        if (availableDocuments.size() != documentIds.size()) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        availableDocuments.values().forEach(document -> validateDocument(document, author));

        Post post = postRepository.saveAndFlush(Post.builder()
                .author(author)
                .status(PostStatus.UNPUBLISHED)
                .visibility(request.getVisibility())
                .build());
        boolean privatePost = request.getVisibility() == PostVisibility.PRIVATE;
        LocalDateTime submittedAt = LocalDateTime.now();
        PostVersion version = postVersionRepository.saveAndFlush(PostVersion.builder()
                .post(post)
                .versionNumber(1)
                .content(content)
                .status(privatePost ? PostVersionStatus.APPROVED : PostVersionStatus.PENDING)
                .reviewSubmittedAt(privatePost ? null : submittedAt)
                .build());

        for (int index = 0; index < images.size(); index++) {
            PostImageUpload upload = uploadedImages.get(index);
            imageRepository.save(PostVersionImage.builder()
                    .postVersion(version)
                    .imageUrl(PostImageUrls.forUpload(upload.getId()))
                    .displayOrder(images.get(index).getDisplayOrder())
                    .build());
            upload.setStatus(PostImageUploadStatus.CONSUMED);
        }
        for (PostDocumentRequest item : documents) {
            documentLinkRepository.save(PostVersionDocument.builder()
                    .postVersion(version)
                    .document(availableDocuments.get(item.getDocumentId()))
                    .documentVersion(availableDocuments.get(item.getDocumentId()).getLatestVersion())
                    .documentSnapshotHash(PostAttachmentSnapshot.fingerprint(
                            availableDocuments.get(item.getDocumentId()).getLatestVersion()))
                    .displayOrder(item.getDisplayOrder())
                    .build());
        }
        post.setLatestVersion(version);
        if (privatePost) {
            post.setPublishedVersion(null);
            post.setPublishedAt(null);
        }
        postRepository.save(post);
        if (!privatePost) {
            notificationService.notifyPostPendingReview(post);
        }
        return CreatePostResponse.builder()
                .postId(post.getId())
                .postVersionId(version.getId())
                .versionNumber(version.getVersionNumber())
                .postStatus(post.getStatus())
                .versionStatus(version.getStatus())
                .visibility(post.getVisibility())
                .imageCount(images.size())
                .documentCount(documents.size())
                .createdAt(post.getCreatedAt())
                .reviewSubmittedAt(version.getReviewSubmittedAt())
                .build();
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.hasUserRight('POST_EDIT_OWN')")
    public CreatePostResponse updateMine(String postId, @Valid PostEditRequest request) {
        User author = currentUser();
        Post post = postRepository.findDetailedById(postId)
                .filter(item -> item.getAuthor().getId().equals(author.getId()))
                .filter(item -> item.getStatus() != PostStatus.DELETED)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        PostVersion current = post.getLatestVersion();
        if (current == null) {
            throw new AppException(ErrorCode.POST_NOT_FOUND);
        }

        List<PostImageRequest> images = request.getImages();
        List<PostDocumentRequest> documents = normalizeDocumentRequests(request.getDocuments());
        String content = StringUtils.hasText(request.getContent()) ? request.getContent().trim() : null;
        if (content != null && content.length() > 10000) {
            throw new AppException(ErrorCode.POST_CONTENT_TOO_LONG);
        }
        if (request.getVisibility() == PostVisibility.FOLLOWERS) {
            throw new AppException(ErrorCode.POST_VISIBILITY_UNSUPPORTED);
        }
        boolean hasImages = images == null ? !current.getImages().isEmpty() : !images.isEmpty();
        boolean hasDocuments = documents == null ? !current.getDocuments().isEmpty() : !documents.isEmpty();
        if (!StringUtils.hasText(content) && !hasImages && !hasDocuments) {
            throw new AppException(ErrorCode.POST_EMPTY);
        }
        if (images != null) {
            validateOrders(images.stream().map(PostImageRequest::getDisplayOrder).toList());
            validateImageRequests(images);
        }
        if (documents != null) {
            validateOrders(documents.stream().map(PostDocumentRequest::getDisplayOrder).toList());
        }

        List<PostImageUpload> uploadedImages = images == null ? List.of() : resolveUploadedImages(images, author);
        Map<String, PostVersionImage> existingImages = images == null
                ? Map.of() : resolveExistingImages(images, current);
        Map<String, Document> availableDocuments = documents == null
                ? Map.of() : resolveDocuments(documents, author);
        List<PostVersionImage> currentImages = new ArrayList<>(current.getImages());
        List<PostVersionDocument> currentDocuments = new ArrayList<>(current.getDocuments());
        Set<String> previousDocumentVersions = currentDocuments.stream()
                .map(link -> link.getDocument().getId() + ":" +
                        (link.getDocumentVersion() == null ? "" : link.getDocumentVersion().getId()))
                .collect(Collectors.toSet());
        PostVersionStatus previousStatus = current.getStatus();

        boolean createNewVersion = post.getPublishedVersion() != null
                && post.getPublishedVersion().getId().equals(current.getId())
                && current.getStatus() == PostVersionStatus.APPROVED;
        PostVersion version = createNewVersion
                ? PostVersion.builder()
                        .post(post)
                        .versionNumber(nextVersionNumber(post))
                        .content(current.getContent())
                        .status(PostVersionStatus.DRAFT)
                        .build()
                : current;
        version.setContent(content);
        version.setStatus(PostVersionStatus.DRAFT);
        version.setRejectionReason(null);
        version.setReviewedBy(null);
        version.setReviewedAt(null);
        version.setReviewSubmittedAt(null);
        post.setVisibility(request.getVisibility());

        PostVersion saved = postVersionRepository.saveAndFlush(version);
        if (createNewVersion) {
            post.setLatestVersion(saved);
        }

        if (images != null) {
            saved.getImages().clear();
            postVersionRepository.flush();
            for (int index = 0; index < images.size(); index++) {
                PostImageRequest imageRequest = images.get(index);
                String imageUrl = StringUtils.hasText(imageRequest.getExistingImageId())
                        ? PostImageUrls.normalize(existingImages.get(imageRequest.getExistingImageId()).getImageUrl())
                        : PostImageUrls.forUpload(uploadedImages.stream()
                                .filter(upload -> upload.getId().equals(imageRequest.getUploadReference()))
                                .findFirst()
                                .orElseThrow(() -> new AppException(ErrorCode.POST_IMAGE_UPLOAD_INVALID)).getId());
                PostVersionImage link = imageRepository.save(PostVersionImage.builder()
                        .postVersion(saved)
                        .imageUrl(imageUrl)
                        .displayOrder(imageRequest.getDisplayOrder())
                        .build());
                saved.getImages().add(link);
                if (StringUtils.hasText(imageRequest.getUploadReference())) {
                    uploadedImages.stream()
                            .filter(upload -> upload.getId().equals(imageRequest.getUploadReference()))
                            .findFirst()
                            .ifPresent(upload -> upload.setStatus(PostImageUploadStatus.CONSUMED));
                }
            }
        } else if (createNewVersion) {
            for (PostVersionImage image : currentImages) {
                PostVersionImage link = imageRepository.save(PostVersionImage.builder()
                        .postVersion(saved)
                        .imageUrl(PostImageUrls.normalize(image.getImageUrl()))
                        .displayOrder(image.getDisplayOrder())
                        .build());
                saved.getImages().add(link);
            }
        }

        if (documents != null) {
            saved.getDocuments().clear();
            postVersionRepository.flush();
            for (PostDocumentRequest item : documents) {
                PostVersionDocument link = documentLinkRepository.save(PostVersionDocument.builder()
                        .postVersion(saved)
                        .document(availableDocuments.get(item.getDocumentId()))
                        .documentVersion(availableDocuments.get(item.getDocumentId()).getLatestVersion())
                        .documentSnapshotHash(PostAttachmentSnapshot.fingerprint(
                                availableDocuments.get(item.getDocumentId()).getLatestVersion()))
                        .displayOrder(item.getDisplayOrder())
                        .build());
                saved.getDocuments().add(link);
            }
        } else if (createNewVersion) {
            for (PostVersionDocument link : currentDocuments) {
                PostVersionDocument copiedLink = documentLinkRepository.save(PostVersionDocument.builder()
                        .postVersion(saved)
                        .document(link.getDocument())
                        .documentVersion(link.getDocument().getLatestVersion())
                        .documentSnapshotHash(PostAttachmentSnapshot.fingerprint(
                                link.getDocument().getLatestVersion()))
                        .displayOrder(link.getDisplayOrder())
                        .build());
                saved.getDocuments().add(copiedLink);
            }
        }

        if (request.getVisibility() == PostVisibility.PRIVATE) {
            saved.setStatus(PostVersionStatus.APPROVED);
            saved.setRejectionReason(null);
            saved.setReviewSubmittedAt(null);
            post.setPublishedVersion(null);
            post.setPublishedAt(null);
            post.setStatus(PostStatus.UNPUBLISHED);
        } else {
            boolean hasDifferentPublishedVersion = post.getPublishedVersion() != null
                    && !post.getPublishedVersion().getId().equals(saved.getId());
            if (!hasDifferentPublishedVersion) {
                post.setStatus(PostStatus.UNPUBLISHED);
            }
        }
        postRepository.save(post);
        activityEventRepository.save(PostActivityEvent.builder().post(post).postVersion(saved)
                .actor(author).eventType("UPDATED").summary("Cập nhật nội dung bài viết")
                .previousStatus(previousStatus.name()).newStatus(saved.getStatus().name()).build());
        Set<String> updatedDocumentVersions = saved.getDocuments().stream()
                .map(link -> link.getDocument().getId() + ":" +
                        (link.getDocumentVersion() == null ? "" : link.getDocumentVersion().getId()))
                .collect(Collectors.toSet());
        if (!previousDocumentVersions.equals(updatedDocumentVersions)) {
            Set<String> added = new HashSet<>(updatedDocumentVersions);
            added.removeAll(previousDocumentVersions);
            Set<String> removed = new HashSet<>(previousDocumentVersions);
            removed.removeAll(updatedDocumentVersions);
            activityEventRepository.save(PostActivityEvent.builder().post(post).postVersion(saved)
                    .actor(author).eventType("ATTACHMENTS_CHANGED")
                    .summary("Thay đổi tài liệu đính kèm: thêm " + added.size()
                            + ", gỡ hoặc thay phiên bản " + removed.size())
                    .previousStatus(previousStatus.name()).newStatus(saved.getStatus().name()).build());
        }
        return toCreatePostResponse(post, saved);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.hasUserRight('POST_EDIT_OWN')")
    public CreatePostResponse submitMineForReview(String postId) {
        User author = currentUser();
        Post post = postRepository.findDetailedById(postId)
                .filter(item -> item.getAuthor().getId().equals(author.getId()))
                .filter(item -> item.getStatus() != PostStatus.DELETED)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        PostVersion version = post.getLatestVersion();
        if (version == null) throw new AppException(ErrorCode.POST_NOT_FOUND);
        if (post.getVisibility() == PostVisibility.PRIVATE) {
            version.setStatus(PostVersionStatus.APPROVED);
            version.setRejectionReason(null);
            version.setReviewSubmittedAt(null);
            post.setPublishedVersion(null);
            post.setPublishedAt(null);
            post.setStatus(PostStatus.UNPUBLISHED);
            postVersionRepository.save(version);
            postRepository.save(post);
            return toCreatePostResponse(post, version);
        }
        if (version.getStatus() == PostVersionStatus.APPROVED
                && post.getPublishedVersion() != null
                && post.getPublishedVersion().getId().equals(version.getId())) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        if (version.getStatus() == PostVersionStatus.PENDING) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        if (!StringUtils.hasText(version.getContent())
                && version.getImages().isEmpty() && version.getDocuments().isEmpty()) {
            throw new AppException(ErrorCode.POST_EMPTY);
        }
        PostVersionStatus previousStatus = version.getStatus();
        version.setStatus(PostVersionStatus.PENDING);
        version.setRejectionReason(null);
        version.setReviewedBy(null);
        version.setReviewedAt(null);
        version.setReviewSubmittedAt(LocalDateTime.now());
        if (post.getPublishedVersion() == null
                || post.getPublishedVersion().getId().equals(version.getId())) {
            post.setStatus(PostStatus.UNPUBLISHED);
        }
        postVersionRepository.save(version);
        postRepository.save(post);
        activityEventRepository.save(PostActivityEvent.builder().post(post).postVersion(version)
                .actor(author).eventType("SUBMITTED").summary("Gửi bài viết để kiểm duyệt")
                .previousStatus(previousStatus.name()).newStatus(PostVersionStatus.PENDING.name()).build());
        notificationService.notifyPostPendingReview(post);
        return toCreatePostResponse(post, version);
    }

    @Transactional
    @org.springframework.security.access.prepost.PreAuthorize("@adminAuthorization.hasUserRight('POST_DELETE_OWN')")
    public void deleteMine(String postId) {
        User author = currentUser();
        Post post = postRepository.findDetailedById(postId)
                .filter(item -> item.getAuthor().getId().equals(author.getId()))
                .filter(item -> item.getStatus() != PostStatus.DELETED)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        String previousStatus = post.getStatus() == null ? null : post.getStatus().name();
        post.setStatus(PostStatus.DELETED);
        post.setPublishedVersion(null);
        post.setPublishedAt(null);
        postRepository.save(post);
        activityEventRepository.save(PostActivityEvent.builder()
                .post(post)
                .postVersion(post.getLatestVersion())
                .actor(author)
                .eventType("DELETED")
                .summary("Tác giả xóa bài viết")
                .previousStatus(previousStatus)
                .newStatus(PostStatus.DELETED.name())
                .build());
    }

    @Transactional
    public PostImageUploadResponse uploadImage(MultipartFile file) throws IOException {
        User owner = currentUser();
        if (file == null || file.isEmpty()) throw new AppException(ErrorCode.POST_IMAGE_INVALID);
        if (file.getSize() > MAX_IMAGE_SIZE) throw new AppException(ErrorCode.POST_IMAGE_TOO_LARGE);
        String contentType = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
        if (!Set.of("image/jpeg", "image/png", "image/webp").contains(contentType)) {
            throw new AppException(ErrorCode.POST_IMAGE_INVALID);
        }
        try (var input = file.getInputStream()) {
            var image = ImageIO.read(input);
            if (image == null || image.getWidth() <= 0 || image.getHeight() <= 0) {
                throw new AppException(ErrorCode.POST_IMAGE_INVALID);
            }
        } catch (IOException exception) {
            throw new AppException(ErrorCode.POST_IMAGE_INVALID);
        }
        String objectKey = storageService.uploadPostImage(file);
        try {
            String originalName = StringUtils.hasText(file.getOriginalFilename()) ? file.getOriginalFilename() : "image";
            PostImageUpload upload = imageUploadRepository.save(PostImageUpload.builder()
                    .owner(owner)
                    .objectKey(objectKey)
                    .originalName(originalName)
                    .contentType(contentType)
                    .expiresAt(LocalDateTime.now().plusHours(2))
                    .build());
            return PostImageUploadResponse.from(upload);
        } catch (RuntimeException exception) {
            try {
                storageService.delete(objectKey);
            } catch (RuntimeException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw exception;
        }
    }

    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> previewImage(String uploadReference) {
        PostImageUpload upload = imageUploadRepository.findById(uploadReference)
                .orElseThrow(() -> new AppException(ErrorCode.POST_IMAGE_UPLOAD_INVALID));
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        User viewer = optionalCurrentUser(authentication);
        boolean moderator = viewer != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> Set.of(
                        "ROLE_ADMIN",
                        "POST_APPROVE",
                        "POST_REJECT",
                        "APPROVE_POST",
                        "POST_HIDE",
                        "REPORT_VIEW",
                        "REPORT_REVIEW",
                        "REPORT_RESOLVE").contains(authority.getAuthority()));
        boolean owner = viewer != null && upload.getOwner().getId().equals(viewer.getId());
        if (!owner && !moderator && !isImageVisibleInFeed(upload, viewer)) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        var bytes = storageService.getPostImageBytes(upload.getObjectKey());
        MediaType type = MediaType.parseMediaType(upload.getContentType() == null ? "application/octet-stream" : upload.getContentType());
        return ResponseEntity.ok().contentType(type).body(bytes.asByteArray());
    }

    private boolean isImageVisibleInFeed(PostImageUpload upload, User viewer) {
        if (upload.getStatus() != PostImageUploadStatus.CONSUMED) return false;
        String url = PostImageUrls.forUpload(upload.getId());
        // Older posts store different API prefixes. Match the full normalized path before granting access.
        return imageRepository.findPublishedImageCandidates(upload.getOwner().getId(), upload.getId()).stream()
                .filter(image -> url.equals(PostImageUrls.normalize(image.getImageUrl())))
                .anyMatch(image -> postInteractionService.isPostVisibleToViewer(image.getPostVersion().getPost(), viewer));
    }

    private List<PostImageUpload> resolveUploadedImages(List<PostImageRequest> requests, User author) {
        return requests.stream()
                .filter(item -> StringUtils.hasText(item.getUploadReference()))
                .map(item -> imageUploadRepository
                .findByIdAndOwnerIdAndStatus(item.getUploadReference(), author.getId(), PostImageUploadStatus.READY)
                .filter(upload -> upload.getExpiresAt().isAfter(LocalDateTime.now()))
                .orElseThrow(() -> new AppException(ErrorCode.POST_IMAGE_UPLOAD_INVALID))).toList();
    }

    private Map<String, PostVersionImage> resolveExistingImages(List<PostImageRequest> requests, PostVersion current) {
        Map<String, PostVersionImage> available = current.getImages().stream()
                .collect(Collectors.toMap(PostVersionImage::getId, Function.identity()));
        Set<String> requestedIds = requests.stream()
                .map(PostImageRequest::getExistingImageId)
                .filter(StringUtils::hasText)
                .collect(Collectors.toSet());
        if (available.size() < requestedIds.size() || !available.keySet().containsAll(requestedIds)) {
            throw new AppException(ErrorCode.POST_IMAGE_UPLOAD_INVALID);
        }
        return requestedIds.stream().collect(Collectors.toMap(id -> id, available::get));
    }

    private void validateNewImageRequests(List<PostImageRequest> requests) {
        for (PostImageRequest request : requests) {
            if (!StringUtils.hasText(request.getUploadReference()) || StringUtils.hasText(request.getExistingImageId())) {
                throw new AppException(ErrorCode.POST_IMAGE_UPLOAD_INVALID);
            }
        }
    }

    private void validateImageRequests(List<PostImageRequest> requests) {
        for (PostImageRequest request : requests) {
            boolean hasUpload = StringUtils.hasText(request.getUploadReference());
            boolean hasExisting = StringUtils.hasText(request.getExistingImageId());
            if (hasUpload == hasExisting) {
                throw new AppException(ErrorCode.POST_IMAGE_UPLOAD_INVALID);
            }
        }
    }

    private Map<String, Document> resolveDocuments(List<PostDocumentRequest> requests, User author) {
        Set<String> documentIds = requests.stream().map(PostDocumentRequest::getDocumentId).collect(Collectors.toSet());
        if (documentIds.size() != requests.size()) {
            throw new AppException(ErrorCode.POST_DOCUMENT_DUPLICATE);
        }
        Map<String, Document> documents = documentRepository.findAllById(documentIds).stream()
                .collect(Collectors.toMap(Document::getId, Function.identity()));
        if (documents.size() != documentIds.size()) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_FOUND);
        }
        documents.values().forEach(document -> validateDocument(document, author));
        return documents;
    }

    private List<PostDocumentRequest> normalizeDocumentRequests(List<PostDocumentRequest> requests) {
        if (requests == null || requests.isEmpty()) return requests;
        Set<String> seen = new HashSet<>();
        List<PostDocumentRequest> normalized = new ArrayList<>();
        for (PostDocumentRequest request : requests) {
            if (seen.add(request.getDocumentId())) {
                normalized.add(PostDocumentRequest.builder()
                        .documentId(request.getDocumentId())
                        .displayOrder(normalized.size())
                        .build());
            }
        }
        return normalized;
    }

    private int nextVersionNumber(Post post) {
        return postVersionRepository.findAllByPostIdOrderByVersionNumberDesc(post.getId()).stream()
                .map(PostVersion::getVersionNumber)
                .filter(java.util.Objects::nonNull)
                .findFirst().orElse(0) + 1;
    }

    private CreatePostResponse toCreatePostResponse(Post post, PostVersion version) {
        return CreatePostResponse.builder()
                .postId(post.getId())
                .postVersionId(version.getId())
                .versionNumber(version.getVersionNumber())
                .postStatus(post.getStatus())
                .versionStatus(version.getStatus())
                .visibility(post.getVisibility())
                .imageCount(version.getImages().size())
                .documentCount(version.getDocuments().size())
                .createdAt(post.getCreatedAt())
                .reviewSubmittedAt(version.getReviewSubmittedAt())
                .build();
    }

    private void validateOrders(List<Integer> orders) {
        if (orders.stream().anyMatch(order -> order == null || order < 0)
                || orders.size() != new HashSet<>(orders).size()) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
    }

    private void validateDocument(Document document, User author) {
        if (document.getStatus() == DocumentStatus.DELETED || document.getLatestVersion() == null) {
            throw new AppException(ErrorCode.POST_DOCUMENT_NOT_ATTACHABLE);
        }
        boolean owner = document.getUploader().getId().equals(author.getId());
        boolean published = document.getStatus() == DocumentStatus.PUBLISHED && document.getPublishedVersion() != null;
        if (!owner && !published) throw new AppException(ErrorCode.POST_DOCUMENT_NOT_ATTACHABLE);
        DocumentVersion version = document.getLatestVersion();
        if (version.getScanStatus() == ScanStatus.INFECTED || version.getScanStatus() == ScanStatus.FAILED) {
            throw new AppException(ErrorCode.DOCUMENT_NOT_CLEAN);
        }
    }

    private User currentUser() {
        User user = optionalCurrentUser(SecurityContextHolder.getContext().getAuthentication());
        if (user == null) throw new AppException(ErrorCode.UNAUTHENTICATED);
        return user;
    }

    private User optionalCurrentUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            return null;
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }
}
