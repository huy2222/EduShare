package org.example.edushare.feature.chat.dto.response;

public record ChatSummaryResponse(
        long unreadInboxCount,
        long pendingRequestCount
) {
}
