package org.example.edushare.feature.document.dto.response;

import lombok.Builder;
import lombok.Value;
import org.example.edushare.feature.document.entity.DocumentModeration;

import java.time.LocalDateTime;
import java.util.UUID;

@Value
@Builder
public class MyDocumentHistoryResponse {
    UUID id;
    String action;
    String reason;
    String moderatorName;
    LocalDateTime createdAt;

    public static MyDocumentHistoryResponse from(DocumentModeration moderation) {
        var moderator = moderation.getModerator();
        var profile = moderator == null ? null : moderator.getProfile();
        return MyDocumentHistoryResponse.builder()
                .id(moderation.getId())
                .action(moderation.getAction() == null ? null : moderation.getAction().name())
                .reason(moderation.getReason())
                .moderatorName(profile == null || profile.getFullName() == null
                        ? (moderator == null ? "Hệ thống" : moderator.getEmail())
                        : profile.getFullName())
                .createdAt(moderation.getCreatedAt())
                .build();
    }
}
