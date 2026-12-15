package org.example.edushare.feature.notification.dto;

import org.example.edushare.feature.notification.entity.Notification;
import org.example.edushare.feature.notification.entity.NotificationType;

import java.time.LocalDateTime;

public record NotificationResponse(
        String id,
        NotificationType type,
        String title,
        String message,
        String documentId,
        String postId,
        String actorId,
        String targetType,
        String targetId,
        boolean read,
        LocalDateTime createdAt) {

    public static NotificationResponse from(Notification notification) {
        // Compatibility aliases for older API consumers; storage uses only the canonical target.
        return new NotificationResponse(
                notification.getId(),
                notification.getType(),
                notification.getTitle(),
                notification.getMessage(),
                "DOCUMENT".equals(notification.getTargetType()) ? notification.getTargetId() : null,
                "POST".equals(notification.getTargetType()) ? notification.getTargetId() : null,
                notification.getActorId(),
                notification.getTargetType(),
                notification.getTargetId(),
                notification.isRead(),
                notification.getCreatedAt());
    }
}
