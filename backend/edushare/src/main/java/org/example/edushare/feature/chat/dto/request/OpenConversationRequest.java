package org.example.edushare.feature.chat.dto.request;

import jakarta.validation.constraints.NotBlank;

public record OpenConversationRequest(
        @NotBlank(message = "Thiếu thông tin người nhận.")
        String targetUserId
) {
}
