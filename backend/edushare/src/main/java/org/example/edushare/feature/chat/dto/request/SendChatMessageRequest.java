package org.example.edushare.feature.chat.dto.request;

import jakarta.validation.constraints.Size;

public record SendChatMessageRequest(
        @Size(max = 2000, message = "Tin nhắn tối đa 2.000 ký tự.")
        String content,
        String sharedDocumentId,
        String sharedQuizId
) {
}
