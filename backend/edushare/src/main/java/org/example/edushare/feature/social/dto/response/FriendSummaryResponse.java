package org.example.edushare.feature.social.dto.response;

public record FriendSummaryResponse(
        long friendCount,
        long incomingRequestCount,
        long outgoingRequestCount,
        long blockedCount
) {
}
