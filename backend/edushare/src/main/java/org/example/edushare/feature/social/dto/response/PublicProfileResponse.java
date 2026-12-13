package org.example.edushare.feature.social.dto.response;

import org.example.edushare.feature.social.entity.RelationshipStatus;
import org.example.edushare.feature.user.entity.MessagePermission;

import java.time.LocalDateTime;
import java.util.List;

public record PublicProfileResponse(
        String userId,
        String fullName,
        String avatarUrl,
        String coverUrl,
        String bio,
        String cohort,
        String facultyId,
        String facultyName,
        String majorId,
        String majorName,
        String email,
        String phone,
        MessagePermission messagePermission,
        boolean canMessage,
        RelationshipStatus relationshipStatus,
        LocalDateTime joinedAt,
        Stats stats,
        List<FollowedSubjectItem> followedSubjects
) {
    public record Stats(
            long postCount,
            long documentCount,
            long quizCount,
            long friendCount,
            long mutualFriendCount
    ) {
    }

    public record FollowedSubjectItem(
            String id,
            String code,
            String name,
            String facultyName
    ) {
    }
}
