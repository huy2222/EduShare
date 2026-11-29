package org.example.edushare.feature.post.service;

import javax.imageio.ImageIO;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.document.entity.Document;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.DocumentVersion;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.post.dto.request.CreatePostRequest;
import org.example.edushare.feature.post.dto.request.PostDocumentRequest;
import org.example.edushare.feature.post.dto.request.PostImageRequest;
import org.example.edushare.feature.post.dto.response.CreatePostResponse;
import org.example.edushare.feature.post.dto.response.PostImageUploadResponse;
import org.example.edushare.feature.post.dto.response.PostFeedPageResponse;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostImageUpload;
import org.example.edushare.feature.post.entity.PostImageUploadStatus;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionDocument;
import org.example.edushare.feature.post.entity.PostVersionImage;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostImageUploadRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionDocumentRepository;
import org.example.edushare.feature.post.repository.PostVersionImageRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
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
    private final PostVersionImageRepository imageRepository;
    private final PostVersionDocumentRepository documentLinkRepository;
    private final PostImageUploadRepository imageUploadRepository;
    private final DocumentRepository documentRepository;
    private final UserRepository userRepository;
    private final R2StorageService storageService;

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

    @Transactional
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
        LocalDateTime submittedAt = LocalDateTime.now();
        PostVersion version = postVersionRepository.saveAndFlush(PostVersion.builder()
                .post(post)
                .versionNumber(1)
                .content(content)
                .status(PostVersionStatus.PENDING)
                .reviewSubmittedAt(submittedAt)
                .build());

        for (int index = 0; index < images.size(); index++) {
            PostImageUpload upload = uploadedImages.get(index);
            imageRepository.save(PostVersionImage.builder()
                    .postVersion(version)
                    .imageUrl("/api/posts/images/" + upload.getId() + "/preview")
                    .displayOrder(images.get(index).getDisplayOrder())
                    .build());
            upload.setStatus(PostImageUploadStatus.CONSUMED);
        }
        for (PostDocumentRequest item : documents) {
            documentLinkRepository.save(PostVersionDocument.builder()
                    .postVersion(version)
                    .document(availableDocuments.get(item.getDocumentId()))
                    .displayOrder(item.getDisplayOrder())
                    .build());
        }
        post.setLatestVersion(version);
        postRepository.save(post);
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
        User owner = currentUser();
        boolean moderator = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_ADMIN")
                        || authority.getAuthority().equals("POST_APPROVE")
                        || authority.getAuthority().equals("APPROVE_POST"));
        if (!upload.getOwner().getId().equals(owner.getId()) && !moderator) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        var bytes = storageService.getPostImageBytes(upload.getObjectKey());
        MediaType type = MediaType.parseMediaType(upload.getContentType() == null ? "application/octet-stream" : upload.getContentType());
        return ResponseEntity.ok().contentType(type).body(bytes.asByteArray());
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
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }
}
