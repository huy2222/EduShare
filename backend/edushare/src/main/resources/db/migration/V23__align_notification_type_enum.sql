-- Keep all existing notification types and add post moderation results.
ALTER TABLE notifications
    MODIFY COLUMN type ENUM(
        'DOCUMENT_APPROVED',
        'DOCUMENT_PENDING_REVIEW',
        'DOCUMENT_REJECTED',
        'DOCUMENT_REJECTED_VIRUS',
        'DOCUMENT_SCAN_COMPLETED',
        'FRIEND_REQUEST_ACCEPTED',
        'FRIEND_REQUEST_RECEIVED',
        'POST_COMMENTED',
        'POST_COMMENT_REPLIED',
        'POST_LIKED',
        'POST_APPROVED',
        'POST_REJECTED'
    ) NOT NULL;
