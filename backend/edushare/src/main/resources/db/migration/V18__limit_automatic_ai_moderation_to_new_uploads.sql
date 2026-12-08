ALTER TABLE document_versions
    ADD COLUMN auto_moderation_pending BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX idx_document_version_auto_moderation
    ON document_versions (auto_moderation_pending, status, scan_status);

-- Jobs discovered by the old broad polling rule should not consume tokens after deployment.
UPDATE ai_moderation_reports
   SET status = 'SKIPPED',
       limitations = 'Chính sách AI đã thay đổi; admin có thể phân tích lại',
       next_attempt_at = NULL,
       claimed_at = NULL
 WHERE status = 'PENDING';
