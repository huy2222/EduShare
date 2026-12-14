package org.example.edushare.feature.social.service;

import lombok.RequiredArgsConstructor;
import org.example.edushare.common.exception.AppException;
import org.example.edushare.common.exception.ErrorCode;
import org.example.edushare.feature.notification.service.NotificationService;
import org.example.edushare.feature.social.dto.response.FriendSummaryResponse;
import org.example.edushare.feature.social.dto.response.SocialPageResponse;
import org.example.edushare.feature.social.dto.response.SocialUserCardResponse;
import org.example.edushare.feature.social.entity.Friendship;
import org.example.edushare.feature.social.entity.FriendshipStatus;
import org.example.edushare.feature.social.entity.RelationshipStatus;
import org.example.edushare.feature.social.entity.UserBlock;
import org.example.edushare.feature.social.repository.FriendshipRepository;
import org.example.edushare.feature.social.repository.UserBlockRepository;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.entity.UserStatus;
import org.example.edushare.feature.user.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class FriendshipService {

    private final FriendshipRepository friendshipRepository;
    private final UserBlockRepository userBlockRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Transactional
    public SocialUserCardResponse sendRequest(String targetUserId) {
        User viewer = requireCurrentUser();
        User target = findActiveUser(targetUserId);
        if (viewer.getId().equals(target.getId())) {
            throw new AppException(ErrorCode.FRIEND_REQUEST_SELF);
        }
        if (isBlockedBetween(viewer.getId(), target.getId())) {
            throw new AppException(ErrorCode.USER_BLOCKED);
        }

        String pairKey = Friendship.buildPairKey(viewer.getId(), target.getId());
        Optional<Friendship> existingOpt = friendshipRepository.findByPairKey(pairKey);
        if (existingOpt.isPresent()) {
            Friendship existing = existingOpt.get();
            if (existing.getStatus() == FriendshipStatus.ACCEPTED) {
                throw new AppException(ErrorCode.FRIEND_ALREADY_EXISTS);
            }
            if (existing.getRequester().getId().equals(viewer.getId())) {
                throw new AppException(ErrorCode.FRIEND_REQUEST_ALREADY_EXISTS);
            }
            existing.setStatus(FriendshipStatus.ACCEPTED);
            existing.setAcceptedAt(LocalDateTime.now());
            friendshipRepository.save(existing);
            notificationService.notifyFriendAccepted(target, viewer);
            long mutual = countMutualFriends(viewer.getId(), target.getId());
            return SocialUserCardResponse.from(target, RelationshipStatus.FRIENDS, mutual, existing.getAcceptedAt());
        }

        Friendship saved = friendshipRepository.save(Friendship.builder()
                .requester(viewer)
                .addressee(target)
                .pairKey(pairKey)
                .status(FriendshipStatus.PENDING)
                .build());
        notificationService.notifyFriendRequest(target, viewer);
        long mutual = countMutualFriends(viewer.getId(), target.getId());
        return SocialUserCardResponse.from(target, RelationshipStatus.PENDING_SENT, mutual, saved.getCreatedAt());
    }

    @Transactional
    public SocialUserCardResponse acceptRequest(String requesterUserId) {
        User viewer = requireCurrentUser();
        User requester = findActiveUser(requesterUserId);
        if (isBlockedBetween(viewer.getId(), requester.getId())) {
            throw new AppException(ErrorCode.USER_BLOCKED);
        }
        Friendship friendship = friendshipRepository.findByPairKey(Friendship.buildPairKey(viewer.getId(), requester.getId()))
                .filter(f -> f.getStatus() == FriendshipStatus.PENDING && f.getAddressee().getId().equals(viewer.getId()))
                .orElseThrow(() -> new AppException(ErrorCode.FRIEND_REQUEST_NOT_FOUND));

        friendship.setStatus(FriendshipStatus.ACCEPTED);
        friendship.setAcceptedAt(LocalDateTime.now());
        friendshipRepository.save(friendship);
        notificationService.notifyFriendAccepted(requester, viewer);
        long mutual = countMutualFriends(viewer.getId(), requester.getId());
        return SocialUserCardResponse.from(requester, RelationshipStatus.FRIENDS, mutual, friendship.getAcceptedAt());
    }

    @Transactional
    public void rejectRequest(String requesterUserId) {
        User viewer = requireCurrentUser();
        Friendship friendship = friendshipRepository.findByPairKey(Friendship.buildPairKey(viewer.getId(), requesterUserId))
                .filter(f -> f.getStatus() == FriendshipStatus.PENDING && f.getAddressee().getId().equals(viewer.getId()))
                .orElseThrow(() -> new AppException(ErrorCode.FRIEND_REQUEST_NOT_FOUND));
        friendshipRepository.delete(friendship);
    }

    @Transactional
    public void cancelRequest(String targetUserId) {
        User viewer = requireCurrentUser();
        Friendship friendship = friendshipRepository.findByPairKey(Friendship.buildPairKey(viewer.getId(), targetUserId))
                .filter(f -> f.getStatus() == FriendshipStatus.PENDING && f.getRequester().getId().equals(viewer.getId()))
                .orElseThrow(() -> new AppException(ErrorCode.FRIEND_REQUEST_NOT_FOUND));
        friendshipRepository.delete(friendship);
    }

    @Transactional
    public void unfriend(String friendUserId) {
        User viewer = requireCurrentUser();
        Friendship friendship = friendshipRepository.findByPairKey(Friendship.buildPairKey(viewer.getId(), friendUserId))
                .filter(f -> f.getStatus() == FriendshipStatus.ACCEPTED)
                .orElseThrow(() -> new AppException(ErrorCode.FRIEND_REQUEST_NOT_FOUND));
        friendshipRepository.delete(friendship);
    }

    @Transactional
    public void blockUser(String targetUserId) {
        User viewer = requireCurrentUser();
        if (viewer.getId().equals(targetUserId)) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        friendshipRepository.findByPairKey(Friendship.buildPairKey(viewer.getId(), target.getId()))
                .ifPresent(friendshipRepository::delete);
        if (!userBlockRepository.existsByBlockerIdAndBlockedId(viewer.getId(), target.getId())) {
            userBlockRepository.save(UserBlock.builder()
                    .blocker(viewer)
                    .blocked(target)
                    .build());
        }
    }

    @Transactional
    public void unblockUser(String targetUserId) {
        User viewer = requireCurrentUser();
        userBlockRepository.findByBlockerIdAndBlockedId(viewer.getId(), targetUserId)
                .ifPresent(userBlockRepository::delete);
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<SocialUserCardResponse> listFriends(String query, int page, int size) {
        User viewer = requireCurrentUser();
        String search = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        Page<Friendship> rows = friendshipRepository.findAcceptedFriendships(
                viewer.getId(), FriendshipStatus.ACCEPTED, search, pageRequest(page, size));
        List<User> friendUsers = rows.getContent().stream()
                .map(f -> f.getRequester().getId().equals(viewer.getId()) ? f.getAddressee() : f.getRequester())
                .toList();
        Map<String, Long> mutuals = countMutualFriendsBatch(viewer.getId(), friendUsers.stream().map(User::getId).toList());
        List<SocialUserCardResponse> items = new java.util.ArrayList<>(rows.getContent().size());
        for (int i = 0; i < rows.getContent().size(); i++) {
            Friendship f = rows.getContent().get(i);
            User friend = friendUsers.get(i);
            items.add(SocialUserCardResponse.from(
                    friend,
                    RelationshipStatus.FRIENDS,
                    mutuals.getOrDefault(friend.getId(), 0L),
                    f.getAcceptedAt() != null ? f.getAcceptedAt() : f.getCreatedAt()));
        }
        return SocialPageResponse.from(new PageImpl<>(items, rows.getPageable(), rows.getTotalElements()));
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<SocialUserCardResponse> listIncomingRequests(int page, int size) {
        User viewer = requireCurrentUser();
        Page<Friendship> rows = friendshipRepository.findIncomingRequests(
                viewer.getId(), FriendshipStatus.PENDING, pageRequest(page, size));
        List<String> requesterIds = rows.getContent().stream().map(f -> f.getRequester().getId()).toList();
        Map<String, Long> mutuals = countMutualFriendsBatch(viewer.getId(), requesterIds);
        return SocialPageResponse.from(rows.map(f -> SocialUserCardResponse.from(
                f.getRequester(),
                RelationshipStatus.PENDING_RECEIVED,
                mutuals.getOrDefault(f.getRequester().getId(), 0L),
                f.getCreatedAt())));
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<SocialUserCardResponse> listOutgoingRequests(int page, int size) {
        User viewer = requireCurrentUser();
        Page<Friendship> rows = friendshipRepository.findOutgoingRequests(
                viewer.getId(), FriendshipStatus.PENDING, pageRequest(page, size));
        List<String> addresseeIds = rows.getContent().stream().map(f -> f.getAddressee().getId()).toList();
        Map<String, Long> mutuals = countMutualFriendsBatch(viewer.getId(), addresseeIds);
        return SocialPageResponse.from(rows.map(f -> SocialUserCardResponse.from(
                f.getAddressee(),
                RelationshipStatus.PENDING_SENT,
                mutuals.getOrDefault(f.getAddressee().getId(), 0L),
                f.getCreatedAt())));
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<SocialUserCardResponse> listBlockedUsers(int page, int size) {
        User viewer = requireCurrentUser();
        Page<UserBlock> rows = userBlockRepository.findByBlockerIdOrderByCreatedAtDesc(
                viewer.getId(), pageRequest(page, size));
        return SocialPageResponse.from(rows.map(block -> SocialUserCardResponse.from(
                block.getBlocked(),
                RelationshipStatus.BLOCKED_BY_ME,
                0L,
                block.getCreatedAt())));
    }

    @Transactional(readOnly = true)
    public SocialPageResponse<SocialUserCardResponse> searchUsers(
            String query, String facultyId, String majorId, int page, int size) {
        User viewer = requireCurrentUser();
        Set<String> excludedIds = new HashSet<>(userBlockRepository.findAllBlockedIdsInvolving(viewer.getId()));
        excludedIds.add(viewer.getId());
        String search = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        Page<User> usersPage = userRepository.searchSocialUsers(
                UserStatus.ACTIVE,
                excludedIds,
                search,
                StringUtils.hasText(facultyId) ? facultyId.trim() : null,
                StringUtils.hasText(majorId) ? majorId.trim() : null,
                pageRequest(page, size));
        return SocialPageResponse.from(mapUsersWithRelationships(viewer.getId(), usersPage));
    }

    @Transactional(readOnly = true)
    public List<SocialUserCardResponse> suggestFriends(int limit) {
        User viewer = requireCurrentUser();
        int safeLimit = Math.min(Math.max(limit, 1), 24);
        Set<String> excluded = new HashSet<>(userBlockRepository.findAllBlockedIdsInvolving(viewer.getId()));
        excluded.add(viewer.getId());

        friendshipRepository.findAcceptedFriendships(viewer.getId(), FriendshipStatus.ACCEPTED, "", PageRequest.of(0, 500))
                .forEach(f -> {
                    excluded.add(f.getRequester().getId());
                    excluded.add(f.getAddressee().getId());
                });
        friendshipRepository.findIncomingRequests(viewer.getId(), FriendshipStatus.PENDING, PageRequest.of(0, 500))
                .forEach(f -> excluded.add(f.getRequester().getId()));
        friendshipRepository.findOutgoingRequests(viewer.getId(), FriendshipStatus.PENDING, PageRequest.of(0, 500))
                .forEach(f -> excluded.add(f.getAddressee().getId()));

        List<User> candidates = userRepository.searchSocialUsers(
                UserStatus.ACTIVE, excluded, "", null, null, PageRequest.of(0, 60)).getContent();
        if (candidates.isEmpty()) {
            return List.of();
        }
        Map<String, Long> mutuals = countMutualFriendsBatch(
                viewer.getId(), candidates.stream().map(User::getId).toList());
        Profile viewerProfile = viewer.getProfile();
        String viewerMajorId = viewerProfile != null && viewerProfile.getMajor() != null
                ? viewerProfile.getMajor().getId() : null;
        String viewerFacultyId = viewerProfile != null && viewerProfile.getMajor() != null
                && viewerProfile.getMajor().getFaculty() != null
                ? viewerProfile.getMajor().getFaculty().getId() : null;
        String viewerCohort = viewerProfile == null ? null : viewerProfile.getCohort();

        return candidates.stream()
                .sorted(Comparator
                        .<User>comparingLong(u -> -mutuals.getOrDefault(u.getId(), 0L))
                        .thenComparingInt(u -> -academicAffinityScore(u, viewerFacultyId, viewerMajorId, viewerCohort)))
                .limit(safeLimit)
                .map(u -> SocialUserCardResponse.from(
                        u,
                        RelationshipStatus.NONE,
                        mutuals.getOrDefault(u.getId(), 0L),
                        null))
                .toList();
    }

    @Transactional(readOnly = true)
    public FriendSummaryResponse getSummary() {
        User viewer = requireCurrentUser();
        return new FriendSummaryResponse(
                friendshipRepository.countAcceptedByUserId(viewer.getId(), FriendshipStatus.ACCEPTED),
                friendshipRepository.countByAddresseeIdAndStatus(viewer.getId(), FriendshipStatus.PENDING),
                friendshipRepository.countByRequesterIdAndStatus(viewer.getId(), FriendshipStatus.PENDING),
                userBlockRepository.countByBlockerId(viewer.getId())
        );
    }

    @Transactional(readOnly = true)
    public Page<SocialUserCardResponse> mapUsersWithRelationships(String viewerId, Page<User> usersPage) {
        if (usersPage.isEmpty()) {
            return usersPage.map(u -> SocialUserCardResponse.from(u, RelationshipStatus.NONE, 0L, null));
        }
        List<String> targetIds = usersPage.getContent().stream().map(User::getId).toList();
        Map<String, RelationshipStatus> relationships = viewerId == null
                ? Map.of()
                : resolveRelationshipsBatch(viewerId, targetIds);
        Map<String, Long> mutuals = viewerId == null
                ? Map.of()
                : countMutualFriendsBatch(viewerId, targetIds);
        return usersPage.map(u -> SocialUserCardResponse.from(
                u,
                viewerId == null ? RelationshipStatus.NONE : relationships.getOrDefault(u.getId(), RelationshipStatus.NONE),
                mutuals.getOrDefault(u.getId(), 0L),
                null));
    }

    @Transactional(readOnly = true)
    public RelationshipStatus resolveRelationship(String viewerId, String targetId) {
        if (viewerId == null) {
            return RelationshipStatus.NONE;
        }
        if (viewerId.equals(targetId)) {
            return RelationshipStatus.SELF;
        }
        if (userBlockRepository.existsByBlockerIdAndBlockedId(viewerId, targetId)) {
            return RelationshipStatus.BLOCKED_BY_ME;
        }
        if (userBlockRepository.existsByBlockerIdAndBlockedId(targetId, viewerId)) {
            return RelationshipStatus.BLOCKED_BY_THEM;
        }
        return friendshipRepository.findByPairKey(Friendship.buildPairKey(viewerId, targetId))
                .map(f -> {
                    if (f.getStatus() == FriendshipStatus.ACCEPTED) {
                        return RelationshipStatus.FRIENDS;
                    }
                    return f.getRequester().getId().equals(viewerId)
                            ? RelationshipStatus.PENDING_SENT
                            : RelationshipStatus.PENDING_RECEIVED;
                })
                .orElse(RelationshipStatus.NONE);
    }

    @Transactional(readOnly = true)
    public boolean areFriends(String userA, String userB) {
        if (userA == null || userB == null || userA.equals(userB)) {
            return false;
        }
        return friendshipRepository.findByPairKey(Friendship.buildPairKey(userA, userB))
                .map(f -> f.getStatus() == FriendshipStatus.ACCEPTED)
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public boolean isBlockedBetween(String userA, String userB) {
        if (userA == null || userB == null || userA.equals(userB)) {
            return false;
        }
        return userBlockRepository.existsByBlockerIdAndBlockedId(userA, userB)
                || userBlockRepository.existsByBlockerIdAndBlockedId(userB, userA);
    }

    @Transactional(readOnly = true)
    public Set<String> getBlockedUserIds(String viewerId) {
        if (viewerId == null) {
            return Set.of();
        }
        return new HashSet<>(userBlockRepository.findAllBlockedIdsInvolving(viewerId));
    }

    @Transactional(readOnly = true)
    public Set<String> getFriendIds(String viewerId) {
        if (viewerId == null) {
            return Set.of();
        }
        return new HashSet<>(friendshipRepository.findAcceptedFriendIds(viewerId, FriendshipStatus.ACCEPTED));
    }

    @Transactional(readOnly = true)
    public long countFriendsOf(String userId) {
        return friendshipRepository.countAcceptedByUserId(userId, FriendshipStatus.ACCEPTED);
    }

    @Transactional(readOnly = true)
    public long countMutualFriends(String viewerId, String targetId) {
        if (viewerId == null || targetId == null || viewerId.equals(targetId)) {
            return 0L;
        }
        return countMutualFriendsBatch(viewerId, List.of(targetId)).getOrDefault(targetId, 0L);
    }

    private Map<String, RelationshipStatus> resolveRelationshipsBatch(String viewerId, Collection<String> targetIds) {
        Map<String, RelationshipStatus> result = new HashMap<>();
        for (String id : targetIds) {
            if (viewerId.equals(id)) {
                result.put(id, RelationshipStatus.SELF);
            } else {
                result.put(id, RelationshipStatus.NONE);
            }
        }
        List<String> nonSelfIds = targetIds.stream().filter(id -> !viewerId.equals(id)).toList();
        if (nonSelfIds.isEmpty()) {
            return result;
        }
        friendshipRepository.findAllInvolvingPairWith(viewerId, nonSelfIds).forEach(f -> {
            String otherId = f.getRequester().getId().equals(viewerId)
                    ? f.getAddressee().getId()
                    : f.getRequester().getId();
            if (f.getStatus() == FriendshipStatus.ACCEPTED) {
                result.put(otherId, RelationshipStatus.FRIENDS);
            } else {
                result.put(otherId, f.getRequester().getId().equals(viewerId)
                        ? RelationshipStatus.PENDING_SENT
                        : RelationshipStatus.PENDING_RECEIVED);
            }
        });
        userBlockRepository.findByBlockerIdOrderByCreatedAtDesc(viewerId, PageRequest.of(0, 500))
                .forEach(b -> {
                    if (result.containsKey(b.getBlocked().getId())) {
                        result.put(b.getBlocked().getId(), RelationshipStatus.BLOCKED_BY_ME);
                    }
                });
        return result;
    }

    private Map<String, Long> countMutualFriendsBatch(String viewerId, Collection<String> candidateIds) {
        if (viewerId == null || candidateIds == null || candidateIds.isEmpty()) {
            return Map.of();
        }
        Set<String> nonSelf = new HashSet<>(candidateIds);
        nonSelf.remove(viewerId);
        if (nonSelf.isEmpty()) {
            return Map.of();
        }
        List<String> viewerFriendIds = friendshipRepository.findAcceptedFriendIds(viewerId, FriendshipStatus.ACCEPTED);
        if (viewerFriendIds.isEmpty()) {
            return Map.of();
        }
        Set<String> viewerFriendSet = new HashSet<>(viewerFriendIds);
        Map<String, Set<String>> mutualSets = new HashMap<>();
        friendshipRepository.findMutualEdges(FriendshipStatus.ACCEPTED, nonSelf, viewerFriendSet)
                .forEach(edge -> {
                    if (nonSelf.contains(edge.getRequesterId()) && viewerFriendSet.contains(edge.getAddresseeId())) {
                        mutualSets.computeIfAbsent(edge.getRequesterId(), ignored -> new HashSet<>())
                                .add(edge.getAddresseeId());
                    }
                    if (nonSelf.contains(edge.getAddresseeId()) && viewerFriendSet.contains(edge.getRequesterId())) {
                        mutualSets.computeIfAbsent(edge.getAddresseeId(), ignored -> new HashSet<>())
                                .add(edge.getRequesterId());
                    }
                });
        Map<String, Long> counts = new HashMap<>();
        mutualSets.forEach((id, friends) -> counts.put(id, (long) friends.size()));
        return counts;
    }

    private int academicAffinityScore(User candidate, String viewerFacultyId, String viewerMajorId, String viewerCohort) {
        Profile p = candidate.getProfile();
        if (p == null) {
            return 0;
        }
        int score = 0;
        if (viewerMajorId != null && p.getMajor() != null && viewerMajorId.equals(p.getMajor().getId())) {
            score += 4;
        } else if (viewerFacultyId != null && p.getMajor() != null && p.getMajor().getFaculty() != null
                && viewerFacultyId.equals(p.getMajor().getFaculty().getId())) {
            score += 2;
        }
        if (StringUtils.hasText(viewerCohort) && viewerCohort.equalsIgnoreCase(String.valueOf(p.getCohort()).trim())) {
            score += 1;
        }
        return score;
    }

    private User requireCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
    }

    private User findActiveUser(String userId) {
        User user = userRepository.findDetailedWithProfileById(userId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new AppException(ErrorCode.USER_NOT_EXISTED);
        }
        return user;
    }

    private PageRequest pageRequest(int page, int size) {
        return PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 50));
    }
}
