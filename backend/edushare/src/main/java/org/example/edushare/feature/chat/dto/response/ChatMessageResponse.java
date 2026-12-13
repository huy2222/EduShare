package org.example.edushare.feature.chat.dto.response;

import org.example.edushare.feature.chat.entity.ChatMessage;
import org.example.edushare.feature.chat.entity.ChatMessageType;
import org.example.edushare.feature.document.dto.response.PublishedDocumentResponse;
import org.example.edushare.feature.user.ProfileUrls;
import org.example.edushare.feature.user.entity.User;

import java.time.LocalDateTime;

public record ChatMessageResponse(
        String id,
        String conversationId,
        String senderId,
        String senderName,
        String senderAvatarUrl,
        ChatMessageType messageType,
        String content,
        String attachmentUrl,
        String attachmentFileName,
        SharedDocumentCard sharedDocument,
        SharedQuizCard sharedQuiz,
        boolean recalled,
        boolean mine,
        LocalDateTime createdAt
) {
    public static ChatMessageResponse from(ChatMessage message, String viewerId) {
        User sender = message.getSender();
        boolean recalled = message.isRecalled();
        String attachmentUrl = !recalled && message.getAttachmentObjectKey() != null
                ? "/api/v1/messages/" + message.getId() + "/attachment"
                : null;
        return new ChatMessageResponse(
                message.getId(),
                message.getConversation().getId(),
                sender == null ? null : sender.getId(),
                sender == null ? "Sinh viên EduShare" : PublishedDocumentResponse.displayName(sender),
                sender == null ? null : ProfileUrls.avatarUrl(sender),
                message.getMessageType(),
                recalled ? null : message.getContent(),
                attachmentUrl,
                recalled ? null : message.getAttachmentFileName(),
                recalled ? null : SharedDocumentCard.from(message.getSharedDocument()),
                recalled ? null : SharedQuizCard.from(message.getSharedQuiz()),
                recalled,
                viewerId != null && sender != null && viewerId.equals(sender.getId()),
                message.getCreatedAt()
        );
    }
}
