package org.example.edushare.feature.post.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.admin.service.AdminAuthorization;
import org.example.edushare.feature.notification.service.NotificationService;
import org.example.edushare.feature.post.dto.request.PostCommentRequest;
import org.example.edushare.feature.post.dto.response.PostCommentResponse;
import org.example.edushare.feature.post.dto.response.PostFeedItemResponse;
import org.example.edushare.feature.post.dto.response.PostFeedPageResponse;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostComment;
import org.example.edushare.feature.post.entity.PostCommentLike;
import org.example.edushare.feature.post.entity.PostReaction;
import org.example.edushare.feature.post.entity.PostSave;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostCommentLikeRepository;
import org.example.edushare.feature.post.repository.PostCommentRepository;
import org.example.edushare.feature.post.repository.PostReactionRepository;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostSaveRepository;
import org.example.edushare.feature.report.entity.ReportStatus;
import org.example.edushare.feature.report.entity.ReportTargetType;
import org.example.edushare.feature.report.repository.ContentReportRepository;
import org.example.edushare.feature.social.dto.response.SocialPageResponse;
import org.example.edushare.feature.social.dto.response.SocialUserCardResponse;
import org.example.edushare.feature.social.service.FriendshipService;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class PostInteractionService {

    private static final int MAX_COMMENT_DEPTH = 8;
    private static final Sort COMMENTS_NEWEST = Sort.by(Sort.Direction.DESC, "createdAt", "id");
    private static final Sort COMMENTS_OLDEST = Sort.by(Sort.Direction.ASC, "createdAt", "id");

    public record PostToggleState(long count, boolean active) {}
    public record CommentLikeState(long likeCount, boolean liked) {}
    public record CommentDeleteResult(long deletedCount, long commentCount) {}
    public record CommentPage(List<PostCommentResponse> items, int page, int size,
                              long totalElements, int totalPages, boolean hasNext,
                              long totalVisibleComments) {
        static CommentPage from(Page<PostCommentResponse> page, long totalVisibleComments) {
            return new CommentPage(page.getContent(), page.getNumber(), page.getSize(),
                    page.getTotalElements(), page.getTotalPages(), page.hasNext(), totalVisibleComments);
        }
    }

    private final PostRepository postRepository;
    private final PostReactionRepository postReactionRepository;
    private final PostSaveRepository postSaveRepository;
    private final PostCommentRepository postCommentRepository;
    private final PostCommentLikeRepository postCommentLikeRepository;
    private final ContentReportRepository contentReportRepository;
    private final UserRepository userRepository;
    private final FriendshipService friendshipService;
    private final NotificationService notificationService;
    private final AdminAuthorization adminAuthorization;

    @Transactional(readOnly = true)
    public PostFeedPageResponse feed(String scope, int page, int size) {
        User viewer = optionalCurrentUser();
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 30),
                Sort.by(Sort.Direction.DESC, "publishedAt"));
        if ("friends".equalsIgnoreCase(scope)) {
            if (viewer == null) {
                throw new AppException(ErrorCode.UNAUTHENTICATED);
            }
            Set<String> friendIds = friendshipService.getFriendIds(viewer.getId());
            if (friendIds.isEmpty()) {
                return PostFeedPageResponse.ofItems(Page.empty(pageable), List.of());
            }
            Set<String> excludedIds = nonEmptyExcludedIds(viewer.getId());
            Page<Post> rows = postRepository.findFeedByAuthors(
                    PostStatus.PUBLISHED,
                    PostVersionStatus.APPROVED,
                    friendIds,
                    excludedIds,
                    List.of(PostVisibility.PUBLIC, PostVisibility.FRIENDS),
                    pageable);
            return enrichFeedPage(rows, viewer.getId());
        }

        if (viewer == null) {
            Page<Post> rows = postRepository.findPublishedFeed(
                    PostStatus.PUBLISHED, PostVersionStatus.APPROVED, PostVisibility.PUBLIC, pageable);
            return enrichFeedPage(rows, null);
        }

        Set<String> excludedIds = nonEmptyExcludedIds(viewer.getId());
        Set<String> friendAndSelfIds = new HashSet<>(friendshipService.getFriendIds(viewer.getId()));
        friendAndSelfIds.add(viewer.getId());
        Page<Post> rows = postRepository.findVisibleFeed(
                PostStatus.PUBLISHED,
                PostVersionStatus.APPROVED,
                PostVisibility.PUBLIC,
                PostVisibility.FRIENDS,
                friendAndSelfIds,
                excludedIds,
                pageable);
        return enrichFeedPage(rows, viewer.getId());
    }

    @Transactional(readOnly = true)
    public PostFeedPageResponse myFeed(int page, int size) {
        User viewer = requireCurrentUser();
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 30),
                Sort.by(Sort.Direction.DESC, "publishedAt"));
        Page<Post> rows = postRepository.findPublishedFeedByAuthorAndVisibilities(
                viewer.getId(),
                PostStatus.PUBLISHED,
                PostVersionStatus.APPROVED,
                List.of(PostVisibility.PUBLIC, PostVisibility.FRIENDS),
                pageable);
        return enrichFeedPage(rows, viewer.getId());
    }

    @Transactional(readOnly = true)
    public PostFeedPageResponse savedFeed(int page, int size) {
        User viewer = requireCurrentUser();
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 30));
        Set<String> friendAndSelfIds = new HashSet<>(friendshipService.getFriendIds(viewer.getId()));
        friendAndSelfIds.add(viewer.getId());
        Set<String> excludedIds = nonEmptyExcludedIds(viewer.getId());
        Page<PostSave> saves = postSaveRepository.findSavedVisiblePosts(
                viewer.getId(),
                PostStatus.PUBLISHED,
                PostVersionStatus.APPROVED,
                PostVisibility.PUBLIC,
                PostVisibility.FRIENDS,
                friendAndSelfIds,
                excludedIds,
                pageable);
        Page<Post> postPage = saves.map(PostSave::getPost);
        return enrichFeedPage(postPage, viewer.getId());
    }

    @Transactional(readOnly = true)
    public PostFeedPageResponse getUserPublishedPosts(
            String viewerIdOrNull, String authorId, boolean includeFriendsVisibility, int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 30));
        List<PostVisibility> visibilities = includeFriendsVisibility
                ? List.of(PostVisibility.PUBLIC, PostVisibility.FRIENDS)
                : List.of(PostVisibility.PUBLIC);
        Page<Post> rows = postRepository.findPublishedFeedByAuthorAndVisibilities(
                authorId, PostStatus.PUBLISHED, PostVersionStatus.APPROVED, visibilities, pageable);
        return enrichFeedPage(rows, viewerIdOrNull);
    }

    @Transactional(readOnly = true)
    public PostFeedItemResponse getPostDetail(String postId) {
        User viewer = optionalCurrentUser();
        Post post = findVisiblePost(postId, viewer);
        return enrichSingle(post, viewer == null ? null : viewer.getId());
    }

    @Transactional
    public PostToggleState likePost(String postId, boolean liked) {
        User viewer = requireCurrentUser();
        Post post = findVisiblePost(postId, viewer);
        var existing = postReactionRepository.findByPostIdAndUserId(postId, viewer.getId());
        if (liked && existing.isEmpty()) {
            postReactionRepository.saveAndFlush(new PostReaction(post, viewer));
            notificationService.notifyPostLiked(post.getAuthor(), viewer, postId);
        } else if (!liked && existing.isPresent()) {
            postReactionRepository.delete(existing.get());
            postReactionRepository.flush();
        }
        long count = postReactionRepository.countByPostId(postId);
        post.setReactionCount(count);
        postRepository.save(post);
        return new PostToggleState(count, liked);
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<SocialUserCardResponse> listLikes(String postId, int page, int size) {
        User viewer = optionalCurrentUser();
        findVisiblePost(postId, viewer);
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 50));
        Page<PostReaction> reactions = postReactionRepository.findByPostIdOrderByCreatedAtDesc(postId, pageable);
        Page<User> usersPage = new PageImpl<>(
                reactions.getContent().stream().map(PostReaction::getUser).toList(),
                reactions.getPageable(),
                reactions.getTotalElements());
        return SocialPageResponse.from(friendshipService.mapUsersWithRelationships(
                viewer == null ? null : viewer.getId(), usersPage));
    }

    @Transactional
    public PostToggleState savePost(String postId, boolean saved) {
        User viewer = requireCurrentUser();
        Post post = findVisiblePost(postId, viewer);
        var existing = postSaveRepository.findByPostIdAndUserId(postId, viewer.getId());
        if (saved && existing.isEmpty()) {
            postSaveRepository.saveAndFlush(new PostSave(post, viewer));
        } else if (!saved && existing.isPresent()) {
            postSaveRepository.delete(existing.get());
            postSaveRepository.flush();
        }
        long count = postSaveRepository.countByPostId(postId);
        post.setSaveCount(count);
        postRepository.save(post);
        return new PostToggleState(count, saved);
    }

    @Transactional
    public PostToggleState sharePost(String postId) {
        User viewer = requireCurrentUser();
        Post post = findVisiblePost(postId, viewer);
        long updated = (post.getShareCount() == null ? 0L : post.getShareCount()) + 1L;
        post.setShareCount(updated);
        postRepository.save(post);
        return new PostToggleState(updated, true);
    }

    @Transactional(readOnly = true)
    public CommentPage listComments(String postId, String parentId, int page, int size) {
        User viewer = optionalCurrentUser();
        Post post = findVisiblePost(postId, viewer);
        long totalVisibleComments = postCommentRepository.countReachableVisibleComments(postId);
        Pageable pageable = PageRequest.of(
                Math.max(page, 0),
                Math.min(Math.max(size, 1), 50),
                parentId == null ? COMMENTS_NEWEST : COMMENTS_OLDEST);
        Page<PostComment> rows = parentId == null
                ? postCommentRepository.findRootComments(postId, pageable)
                : postCommentRepository.findChildComments(postId, parentId, pageable);
        if (rows.isEmpty()) {
            return CommentPage.from(rows.map(c -> PostCommentResponse.from(c, 0, false, 0, false, false, false)),
                    totalVisibleComments);
        }

        List<String> ids = rows.getContent().stream().map(PostComment::getId).toList();
        String viewerId = viewer == null ? null : viewer.getId();
        Map<String, CommentLikeState> likes = new HashMap<>();
        postCommentLikeRepository.summarize(ids, viewerId).forEach(row ->
                likes.put(row.getCommentId(), new CommentLikeState(row.getTotal(), row.getViewerLikes() > 0)));
        Map<String, Long> replyCounts = new HashMap<>();
        postCommentRepository.countVisibleReplies(ids).forEach(row ->
                replyCounts.put(row.getParentId(), row.getTotal()));
        Set<String> reportedIds = viewerId == null
                ? Set.of()
                : contentReportRepository.findOpenReportedTargetIds(
                        viewerId, ReportTargetType.POST_COMMENT, ids, ReportStatus.OPEN_STATUSES);

        return CommentPage.from(rows.map(comment -> {
            CommentLikeState likeState = likes.getOrDefault(comment.getId(), new CommentLikeState(0L, false));
            boolean isOwner = viewerId != null && comment.getAuthor().getId().equals(viewerId);
            boolean canModerate = adminAuthorization.has("COMMENT_MODERATE");
            boolean canDelete = isOwner || (viewerId != null && post.getAuthor().getId().equals(viewerId)) || canModerate;
            return PostCommentResponse.from(
                    comment,
                    likeState.likeCount(),
                    likeState.liked(),
                    replyCounts.getOrDefault(comment.getId(), 0L),
                    isOwner,
                    canDelete,
                    reportedIds.contains(comment.getId()));
        }), totalVisibleComments);
    }

    @Transactional
    public PostCommentResponse addComment(String postId, PostCommentRequest request) {
        User viewer = requireCurrentUser();
        Post post = findVisiblePost(postId, viewer);
        PostComment parent = null;
        int depth = 0;
        if (request.parentId() != null && !request.parentId().isBlank()) {
            parent = postCommentRepository.findByIdAndPostIdAndHiddenFalseAndDeletedAtIsNull(
                            request.parentId().trim(), postId)
                    .orElseThrow(() -> new AppException(ErrorCode.POST_COMMENT_NOT_FOUND));
            if (parent.getDepth() >= MAX_COMMENT_DEPTH) {
                throw new AppException(ErrorCode.POST_COMMENT_DEPTH_EXCEEDED);
            }
            depth = parent.getDepth() + 1;
        }

        PostComment saved = postCommentRepository.saveAndFlush(PostComment.builder()
                .post(post)
                .author(viewer)
                .parent(parent)
                .depth(depth)
                .content(request.content().trim())
                .build());
        post.setCommentCount(postCommentRepository.countReachableVisibleComments(postId));
        postRepository.save(post);

        if (parent != null) {
            notificationService.notifyPostCommented(parent.getAuthor(), viewer, postId, true);
            if (!post.getAuthor().getId().equals(parent.getAuthor().getId())) {
                notificationService.notifyPostCommented(post.getAuthor(), viewer, postId, false);
            }
        } else {
            notificationService.notifyPostCommented(post.getAuthor(), viewer, postId, false);
        }
        return PostCommentResponse.from(saved, 0L, false, 0L, true, true, false);
    }

    @Transactional
    public PostCommentResponse updateComment(String postId, String commentId, PostCommentRequest request) {
        User viewer = requireCurrentUser();
        findVisiblePost(postId, viewer);
        PostComment comment = postCommentRepository.findByIdAndPostIdAndHiddenFalseAndDeletedAtIsNull(commentId, postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_COMMENT_NOT_FOUND));
        if (!comment.getAuthor().getId().equals(viewer.getId())) {
            throw new AppException(ErrorCode.POST_COMMENT_FORBIDDEN);
        }
        comment.editContent(request.content().trim());
        PostComment saved = postCommentRepository.saveAndFlush(comment);
        long likeCount = postCommentLikeRepository.countByCommentId(saved.getId());
        boolean liked = postCommentLikeRepository.findByCommentIdAndUserId(saved.getId(), viewer.getId()).isPresent();
        long replyCount = postCommentRepository.countVisibleReplies(List.of(saved.getId())).stream()
                .findFirst().map(PostCommentRepository.ReplyCount::getTotal).orElse(0L);
        return PostCommentResponse.from(saved, likeCount, liked, replyCount, true, true, false);
    }

    @Transactional
    public CommentDeleteResult deleteComment(String postId, String commentId) {
        User viewer = requireCurrentUser();
        Post post = findVisiblePost(postId, viewer);
        PostComment comment = postCommentRepository.findByIdAndPostIdAndHiddenFalseAndDeletedAtIsNull(commentId, postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_COMMENT_NOT_FOUND));
        boolean isCommentAuthor = comment.getAuthor().getId().equals(viewer.getId());
        boolean isPostAuthor = post.getAuthor().getId().equals(viewer.getId());
        boolean canModerate = adminAuthorization.has("COMMENT_MODERATE");
        if (!isCommentAuthor && !isPostAuthor && !canModerate) {
            throw new AppException(ErrorCode.POST_COMMENT_FORBIDDEN);
        }
        LocalDateTime now = LocalDateTime.now();
        List<PostComment> toDelete = new ArrayList<>();
        toDelete.add(comment);
        List<String> frontier = List.of(comment.getId());
        while (!frontier.isEmpty()) {
            List<PostComment> children = postCommentRepository.findAllByParentIdInAndDeletedAtIsNull(frontier);
            if (children.isEmpty()) {
                break;
            }
            toDelete.addAll(children);
            frontier = children.stream().map(PostComment::getId).toList();
        }
        for (PostComment item : toDelete) {
            item.setDeletedAt(now);
        }
        postCommentRepository.saveAllAndFlush(toDelete);
        long remaining = postCommentRepository.countReachableVisibleComments(postId);
        post.setCommentCount(remaining);
        postRepository.save(post);
        return new CommentDeleteResult(toDelete.size(), remaining);
    }

    @Transactional
    public CommentLikeState likeComment(String postId, String commentId, boolean liked) {
        User viewer = requireCurrentUser();
        findVisiblePost(postId, viewer);
        PostComment comment = postCommentRepository.findByIdAndPostIdAndHiddenFalseAndDeletedAtIsNull(commentId, postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_COMMENT_NOT_FOUND));
        var existing = postCommentLikeRepository.findByCommentIdAndUserId(commentId, viewer.getId());
        if (liked && existing.isEmpty()) {
            postCommentLikeRepository.saveAndFlush(new PostCommentLike(comment, viewer));
        } else if (!liked && existing.isPresent()) {
            postCommentLikeRepository.delete(existing.get());
            postCommentLikeRepository.flush();
        }
        return new CommentLikeState(postCommentLikeRepository.countByCommentId(commentId), liked);
    }

    public boolean isPostVisibleToViewer(Post post, User viewer) {
        if (post == null || post.getStatus() != PostStatus.PUBLISHED
                || post.getPublishedVersion() == null
                || post.getPublishedVersion().getStatus() != PostVersionStatus.APPROVED) {
            return false;
        }
        if (viewer != null && friendshipService.isBlockedBetween(viewer.getId(), post.getAuthor().getId())) {
            return false;
        }
        if (post.getVisibility() == PostVisibility.PUBLIC) {
            return true;
        }
        if (post.getVisibility() == PostVisibility.FRIENDS) {
            return viewer != null && (viewer.getId().equals(post.getAuthor().getId())
                    || friendshipService.areFriends(viewer.getId(), post.getAuthor().getId()));
        }
        return false;
    }

    private PostFeedPageResponse enrichFeedPage(Page<Post> rows, String viewerId) {
        if (rows.isEmpty()) {
            return PostFeedPageResponse.ofItems(rows, List.of());
        }
        List<String> postIds = rows.getContent().stream().map(Post::getId).toList();
        Set<String> likedIds = viewerId == null ? Set.of() : postReactionRepository.findLikedPostIds(viewerId, postIds);
        Set<String> savedIds = viewerId == null ? Set.of() : postSaveRepository.findSavedPostIds(viewerId, postIds);
        Set<String> reportedIds = viewerId == null ? Set.of()
                : contentReportRepository.findOpenReportedTargetIds(
                        viewerId, ReportTargetType.POST, postIds, ReportStatus.OPEN_STATUSES);
        Map<String, Long> commentCounts = postCommentRepository.countReachableVisibleCommentsByPostIds(postIds);

        List<PostFeedItemResponse> items = rows.getContent().stream()
                .map(post -> PostFeedItemResponse.from(
                        post,
                        likedIds.contains(post.getId()),
                        savedIds.contains(post.getId()),
                        reportedIds.contains(post.getId()),
                        commentCounts.getOrDefault(post.getId(), 0L)))
                .toList();
        return PostFeedPageResponse.ofItems(rows, items);
    }

    private PostFeedItemResponse enrichSingle(Post post, String viewerId) {
        boolean liked = viewerId != null && postReactionRepository.existsByPostIdAndUserId(post.getId(), viewerId);
        boolean saved = viewerId != null && postSaveRepository.existsByPostIdAndUserId(post.getId(), viewerId);
        boolean reported = viewerId != null && contentReportRepository
                .existsByReporterIdAndTargetTypeAndTargetIdAndStatusIn(
                        viewerId, ReportTargetType.POST, post.getId(), ReportStatus.OPEN_STATUSES);
        long visibleComments = postCommentRepository.countReachableVisibleComments(post.getId());
        return PostFeedItemResponse.from(post, liked, saved, reported, visibleComments);
    }

    private Post findVisiblePost(String postId, User viewer) {
        Post post = postRepository.findDetailedWithPublishedById(postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
        if (!isPostVisibleToViewer(post, viewer)) {
            throw new AppException(ErrorCode.POST_NOT_FOUND);
        }
        return post;
    }

    private Set<String> nonEmptyExcludedIds(String viewerId) {
        Set<String> ids = new HashSet<>(friendshipService.getBlockedUserIds(viewerId));
        if (ids.isEmpty()) {
            ids.add("__none__");
        }
        return ids;
    }

    private User optionalCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            return null;
        }
        return userRepository.findByEmail(authentication.getName()).orElse(null);
    }

    private User requireCurrentUser() {
        User user = optionalCurrentUser();
        if (user == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return user;
    }
}
