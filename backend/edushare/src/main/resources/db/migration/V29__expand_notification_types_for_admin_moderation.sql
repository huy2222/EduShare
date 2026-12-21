-- Expand notification types for admin moderation visibility changes, pending posts, and new reports.
ALTER TABLE notifications
    MODIFY COLUMN type ENUM(
        'DOCUMENT_APPROVED',
        'DOCUMENT_PENDING_REVIEW',
        'DOCUMENT_REJECTED',
        'DOCUMENT_REJECTED_VIRUS',
        'DOCUMENT_SCAN_COMPLETED',
        'DOCUMENT_HIDDEN',
        'DOCUMENT_RESTORED',
        'FRIEND_REQUEST_ACCEPTED',
        'FRIEND_REQUEST_RECEIVED',
        'POST_COMMENTED',
        'POST_COMMENT_REPLIED',
        'POST_LIKED',
        'POST_PENDING_REVIEW',
        'POST_APPROVED',
        'POST_REJECTED',
        'POST_HIDDEN',
        'POST_RESTORED',
        'QUIZ_HIDDEN',
        'QUIZ_RESTORED',
        'COMMENT_HIDDEN',
        'COMMENT_RESTORED',
        'REPORT_CREATED'
    ) NOT NULL;
