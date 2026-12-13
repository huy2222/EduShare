package org.example.edushare.feature.chat.dto.response;

import org.example.edushare.feature.chat.entity.ConversationRequestStatus;

import java.time.LocalDateTime;

public record ConversationItemResponse(
        String id,
        ChatPeerResponse peer,
        ConversationRequestStatus requestStatus,
        ConversationRequestStatus peerRequestStatus,
        int unreadCount,
        String lastMessagePreview,
        String lastMessageSenderId,
        LocalDateTime lastMessageAt,
        LocalDateTime peerLastReadAt,
        boolean canSend,
        String cannotSendReason,
        boolean blockedByMe,
        boolean blockedByPeer
) {
}
