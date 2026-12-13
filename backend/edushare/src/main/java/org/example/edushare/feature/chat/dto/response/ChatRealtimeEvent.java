package org.example.edushare.feature.chat.dto.response;

import java.time.LocalDateTime;

public record ChatRealtimeEvent(
        String type,
        String conversationId,
        ChatMessageResponse message,
        String actorId,
        LocalDateTime lastReadAt
) {
}
