package org.example.edushare.feature.post.service;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.post.dto.request.CreatePostCommentRequest;
import org.example.edushare.feature.post.dto.response.PostCommentPageResponse;
import org.example.edushare.feature.post.dto.response.PostCommentResponse;
import org.example.edushare.feature.post.entity.*;
import org.example.edushare.feature.post.repository.PostCommentRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class PostCommentService {
    private final PostRepository posts;
    private final PostCommentRepository comments;
    private final UserRepository users;

    @Transactional(readOnly = true)
    public PostCommentPageResponse publicComments(String postId, int page, int size) {
        Post post = posts.findById(postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        if (!isPublic(post)) throw new AppException(ErrorCode.POST_NOT_FOUND);
        return PostCommentPageResponse.from(comments.findAllByPostIdAndHiddenFalseAndDeletedAtIsNull(
                postId, pageRequest(page, size)));
    }

    @Transactional
    public PostCommentResponse create(String postId, @Valid CreatePostCommentRequest request) {
        User author = currentUser();
        Post post = posts.findForReviewUpdate(postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        if (!isPublic(post)) throw new AppException(ErrorCode.POST_NOT_FOUND);
        String content = request.content().trim();
        if (!StringUtils.hasText(content)) throw new AppException(ErrorCode.INVALID_REQUEST);
        PostComment comment = comments.save(PostComment.builder().post(post)
                .author(author).content(content).build());
        post.setCommentCount(post.getCommentCount() + 1);
        return PostCommentResponse.from(comment);
    }

    private boolean isPublic(Post post) {
        return post.getStatus() == PostStatus.PUBLISHED
                && post.getVisibility() == PostVisibility.PUBLIC
                && post.getPublishedVersion() != null
                && post.getPublishedVersion().getStatus() == PostVersionStatus.APPROVED;
    }

    private PageRequest pageRequest(int page, int size) {
        return PageRequest.of(Math.max(0, page), Math.min(50, Math.max(1, size)),
                Sort.by(Sort.Direction.DESC, "createdAt"));
    }

    private User currentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return users.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }
}
