package org.example.edushare.feature.chat.dto.response;

import org.example.edushare.feature.document.dto.response.PublishedDocumentResponse;
import org.example.edushare.feature.social.entity.RelationshipStatus;
import org.example.edushare.feature.user.ProfileUrls;
import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;

public record ChatPeerResponse(
        String userId,
        String fullName,
        String avatarUrl,
        String facultyName,
        String majorName,
        RelationshipStatus relationshipStatus
) {
    public static ChatPeerResponse from(User peer, RelationshipStatus relationshipStatus) {
        Profile profile = peer.getProfile();
        String facultyName = profile != null && profile.getMajor() != null && profile.getMajor().getFaculty() != null
                ? profile.getMajor().getFaculty().getName()
                : null;
        String majorName = profile != null && profile.getMajor() != null
                ? profile.getMajor().getName()
                : null;
        return new ChatPeerResponse(
                peer.getId(),
                PublishedDocumentResponse.displayName(peer),
                ProfileUrls.avatarUrl(peer),
                facultyName,
                majorName,
                relationshipStatus
        );
    }
}
