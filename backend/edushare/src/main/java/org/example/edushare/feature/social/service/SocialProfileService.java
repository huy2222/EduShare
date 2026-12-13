package org.example.edushare.feature.social.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.academic.repository.SubjectFollowRepository;
import org.example.edushare.feature.document.dto.response.PublishedDocumentResponse;
import org.example.edushare.feature.document.entity.DocumentStatus;
import org.example.edushare.feature.document.entity.ScanStatus;
import org.example.edushare.feature.document.repository.DocumentRepository;
import org.example.edushare.feature.post.dto.response.PostFeedPageResponse;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.service.PostInteractionService;
import org.example.edushare.feature.quiz.dto.response.QuizSummaryResponse;
import org.example.edushare.feature.quiz.entity.QuizStatus;
import org.example.edushare.feature.quiz.entity.QuizVisibility;
import org.example.edushare.feature.quiz.repository.QuizRepository;
import org.example.edushare.feature.social.dto.response.PublicProfileResponse;
import org.example.edushare.feature.social.dto.response.SocialPageResponse;
import org.example.edushare.feature.social.dto.response.SocialUserCardResponse;
import org.example.edushare.feature.social.entity.Friendship;
import org.example.edushare.feature.social.entity.FriendshipStatus;
import org.example.edushare.feature.social.entity.RelationshipStatus;
import org.example.edushare.feature.social.repository.FriendshipRepository;
import org.example.edushare.feature.user.ProfileUrls;
import org.example.edushare.feature.user.entity.MessagePermission;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.concurrent.TimeUnit;

@Service
@RequiredArgsConstructor
public class SocialProfileService {

    private final UserRepository userRepository;
    private final FriendshipRepository friendshipRepository;
    private final FriendshipService friendshipService;
    private final DocumentRepository documentRepository;
    private final QuizRepository quizRepository;
    private final PostRepository postRepository;
    private final PostInteractionService postInteractionService;
    private final SubjectFollowRepository subjectFollowRepository;
    private final R2StorageService storageService;

    @Transactional(readOnly = true)
    public PublicProfileResponse getPublicProfile(String userId) {
        User target = findActiveUser(userId);
        User viewer = optionalCurrentUser();
        String viewerId = viewer == null ? null : viewer.getId();
        RelationshipStatus relationship = friendshipService.resolveRelationship(viewerId, target.getId());

        if (relationship == RelationshipStatus.BLOCKED_BY_THEM) {
            throw new AppException(ErrorCode.USER_BLOCKED);
        }

        Profile profile = target.getProfile();
        String fullName = profile != null && StringUtils.hasText(profile.getFullName())
                ? profile.getFullName()
                : "Thành viên EduShare";
        MessagePermission msgPerm = profile == null || profile.getMessagePermission() == null
                ? MessagePermission.EVERYONE
                : profile.getMessagePermission();

        if (relationship == RelationshipStatus.BLOCKED_BY_ME) {
            return new PublicProfileResponse(
                    target.getId(),
                    fullName,
                    ProfileUrls.avatarUrl(target),
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    msgPerm,
                    false,
                    relationship,
                    target.getCreatedAt(),
                    new PublicProfileResponse.Stats(0, 0, 0, 0, 0),
                    List.of()
            );
        }

        boolean self = relationship == RelationshipStatus.SELF;
        boolean friendsOrSelf = self || relationship == RelationshipStatus.FRIENDS;
        List<PostVisibility> visibleVisibilities = friendsOrSelf
                ? List.of(PostVisibility.PUBLIC, PostVisibility.FRIENDS)
                : List.of(PostVisibility.PUBLIC);

        long postCount = postRepository.countPublishedFeedByAuthorAndVisibilities(
                target.getId(), PostStatus.PUBLISHED, PostVersionStatus.APPROVED, visibleVisibilities);
        long documentCount = documentRepository.countByUploaderIdAndStatusAndScanStatus(
                target.getId(), DocumentStatus.PUBLISHED, ScanStatus.CLEAN);
        long quizCount = quizRepository.countByCreatorIdAndStatusAndVisibility(
                target.getId(), QuizStatus.PUBLISHED, QuizVisibility.PUBLIC);
        long friendCount = friendshipService.countFriendsOf(target.getId());
        long mutualCount = viewerId == null || self ? 0 : friendshipService.countMutualFriends(viewerId, target.getId());

        var major = profile == null ? null : profile.getMajor();
        var faculty = major == null ? null : major.getFaculty();
        boolean canMessage = !self && viewer != null
                && (msgPerm == MessagePermission.EVERYONE || relationship == RelationshipStatus.FRIENDS);

        String visibleEmail = self || (profile != null && profile.isShowEmailPublic()) ? target.getEmail() : null;
        String visiblePhone = self || (profile != null && profile.isShowPhonePublic())
                ? (profile == null ? null : profile.getPhone())
                : null;

        List<PublicProfileResponse.FollowedSubjectItem> followedSubjects = subjectFollowRepository
                .findActiveSubjectsByUserId(target.getId())
                .stream()
                .map(s -> new PublicProfileResponse.FollowedSubjectItem(
                        s.getId(),
                        s.getCode(),
                        s.getName(),
                        s.getFaculty() == null ? null : s.getFaculty().getName()))
                .toList();

        return new PublicProfileResponse(
                target.getId(),
                fullName,
                ProfileUrls.avatarUrl(target),
                ProfileUrls.coverUrl(target),
                profile == null ? null : profile.getBio(),
                profile == null ? null : profile.getCohort(),
                faculty == null ? null : faculty.getId(),
                faculty == null ? null : faculty.getName(),
                major == null ? null : major.getId(),
                major == null ? null : major.getName(),
                visibleEmail,
                visiblePhone,
                msgPerm,
                canMessage,
                relationship,
                profile != null && profile.getCreatedAt() != null ? profile.getCreatedAt() : target.getCreatedAt(),
                new PublicProfileResponse.Stats(postCount, documentCount, quizCount, friendCount, mutualCount),
                followedSubjects
        );
    }

    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> getAvatar(String userId) {
        User user = findActiveUser(userId);
        Profile profile = user.getProfile();
        if (profile == null || !StringUtils.hasText(profile.getAvatarObjectKey())) {
            throw new AppException(ErrorCode.PROFILE_AVATAR_NOT_FOUND);
        }
        var bytes = storageService.getProfileAvatarBytes(profile.getAvatarObjectKey());
        return cachedImageResponse(bytes.asByteArray(), profile.getAvatarContentType());
    }

    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> getCover(String userId) {
        User user = findActiveUser(userId);
        Profile profile = user.getProfile();
        if (profile == null || !StringUtils.hasText(profile.getCoverObjectKey())) {
            throw new AppException(ErrorCode.PROFILE_COVER_NOT_FOUND);
        }
        var bytes = storageService.getProfileCoverBytes(profile.getCoverObjectKey());
        return cachedImageResponse(bytes.asByteArray(), profile.getCoverContentType());
    }

    @Transactional(readOnly = true)
    public PostFeedPageResponse getUserPosts(String userId, int page, int size) {
        User target = findActiveUser(userId);
        User viewer = optionalCurrentUser();
        String viewerId = viewer == null ? null : viewer.getId();
        ensureNotBlocked(viewerId, target.getId());
        boolean includeFriends = viewerId != null
                && (viewerId.equals(target.getId()) || friendshipService.areFriends(viewerId, target.getId()));
        return postInteractionService.getUserPublishedPosts(viewerId, target.getId(), includeFriends, page, size);
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<PublishedDocumentResponse> getUserDocuments(String userId, int page, int size) {
        User target = findActiveUser(userId);
        User viewer = optionalCurrentUser();
        ensureNotBlocked(viewer == null ? null : viewer.getId(), target.getId());
        Page<PublishedDocumentResponse> docs = documentRepository
                .findPublishedByUploaderId(
                        target.getId(),
                        DocumentStatus.PUBLISHED,
                        ScanStatus.CLEAN,
                        PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 24)))
                .map(PublishedDocumentResponse::from);
        return SocialPageResponse.from(docs);
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<QuizSummaryResponse> getUserQuizzes(String userId, int page, int size) {
        User target = findActiveUser(userId);
        User viewer = optionalCurrentUser();
        ensureNotBlocked(viewer == null ? null : viewer.getId(), target.getId());
        Page<QuizSummaryResponse> quizzes = quizRepository
                .findPublishedPublicByCreatorId(
                        target.getId(),
                        QuizStatus.PUBLISHED,
                        QuizVisibility.PUBLIC,
                        PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 24)))
                .map(QuizSummaryResponse::from);
        return SocialPageResponse.from(quizzes);
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<SocialUserCardResponse> getUserFriends(String userId, int page, int size) {
        User target = findActiveUser(userId);
        User viewer = optionalCurrentUser();
        String viewerId = viewer == null ? null : viewer.getId();
        ensureNotBlocked(viewerId, target.getId());

        Page<Friendship> rows = friendshipRepository.findAcceptedFriendships(
                target.getId(),
                FriendshipStatus.ACCEPTED,
                "",
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 24)));
        List<User> friendUsers = rows.getContent().stream()
                .map(f -> f.getRequester().getId().equals(target.getId()) ? f.getAddressee() : f.getRequester())
                .toList();
        Page<User> userPage = new PageImpl<>(friendUsers, rows.getPageable(), rows.getTotalElements());
        return SocialPageResponse.from(friendshipService.mapUsersWithRelationships(viewerId, userPage));
    }

    private void ensureNotBlocked(String viewerId, String targetId) {
        if (viewerId != null && friendshipService.isBlockedBetween(viewerId, targetId)) {
            throw new AppException(ErrorCode.USER_BLOCKED);
        }
    }

    private ResponseEntity<byte[]> cachedImageResponse(byte[] bytes, String contentTypeValue) {
        MediaType type = MediaType.parseMediaType(
                StringUtils.hasText(contentTypeValue) ? contentTypeValue : MediaType.APPLICATION_OCTET_STREAM_VALUE);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePublic())
                .contentType(type)
                .body(bytes);
    }

    private User findActiveUser(String userId) {
        User user = userRepository.findDetailedWithProfileById(userId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new AppException(ErrorCode.USER_NOT_EXISTED);
        }
        return user;
    }

    private User optionalCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            return null;
        }
        return userRepository.findByEmail(authentication.getName()).orElse(null);
    }
}
