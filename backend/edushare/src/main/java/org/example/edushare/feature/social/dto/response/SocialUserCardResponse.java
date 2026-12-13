package org.example.edushare.feature.social.dto.response;

import org.example.edushare.feature.academic.entity.Major;
import org.example.edushare.feature.social.entity.RelationshipStatus;
import org.example.edushare.feature.user.ProfileUrls;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;

public record SocialUserCardResponse(
        String userId,
        String fullName,
        String avatarUrl,
        String facultyId,
        String facultyName,
        String majorId,
        String majorName,
        String cohort,
        RelationshipStatus relationshipStatus,
        long mutualFriendsCount,
        LocalDateTime requestedAt
) {
    public static SocialUserCardResponse from(
            User user,
            RelationshipStatus relationshipStatus,
            long mutualFriendsCount,
            LocalDateTime requestedAt
    ) {
        Profile profile = user.getProfile();
        Major major = profile == null ? null : profile.getMajor();
        String fullName = profile != null && StringUtils.hasText(profile.getFullName())
                ? profile.getFullName()
                : "Thành viên EduShare";
        return new SocialUserCardResponse(
                user.getId(),
                fullName,
                ProfileUrls.avatarUrl(user),
                major != null && major.getFaculty() != null ? major.getFaculty().getId() : null,
                major != null && major.getFaculty() != null ? major.getFaculty().getName() : null,
                major != null ? major.getId() : null,
                major != null ? major.getName() : null,
                profile == null ? null : profile.getCohort(),
                relationshipStatus,
                mutualFriendsCount,
                requestedAt
        );
    }
}
