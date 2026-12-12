package org.example.edushare.feature.notification.entity;

public enum NotificationType {
    DOCUMENT_PENDING_REVIEW,
    DOCUMENT_SCAN_COMPLETED,
    DOCUMENT_APPROVED,
    DOCUMENT_REJECTED,
    DOCUMENT_REJECTED_VIRUS,
    // Keep existing database values readable for older notifications.
    FRIEND_REQUEST_ACCEPTED,
    FRIEND_REQUEST_RECEIVED,
    POST_COMMENTED,
    POST_COMMENT_REPLIED,
    POST_LIKED,
    POST_APPROVED,
    POST_REJECTED
}
