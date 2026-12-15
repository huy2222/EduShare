-- MySQL 8.0.16+. Deploy the readers/writers that no longer use the legacy
-- columns before running this migration. Stop old application instances first.
-- Invalid or conflicting historical data must be resolved before columns drop.
CREATE TEMPORARY TABLE entity_cleanup_guard (
    check_name VARCHAR(100) NOT NULL PRIMARY KEY,
    issue_count BIGINT NOT NULL,
    CONSTRAINT ck_entity_cleanup_no_issues CHECK (issue_count = 0)
);

INSERT INTO entity_cleanup_guard
SELECT 'invalid_ai_scope_json', COUNT(*)
FROM ai_moderation_reports
WHERE scope_json IS NOT NULL AND JSON_VALID(scope_json) = 0;

INSERT INTO entity_cleanup_guard
SELECT 'ai_scope_must_be_array', COUNT(*)
FROM ai_moderation_reports
WHERE scope_json IS NOT NULL AND JSON_TYPE(CAST(scope_json AS JSON)) <> 'ARRAY';

INSERT INTO entity_cleanup_guard
SELECT 'unexpected_ai_scope_entry_fields', COUNT(*)
FROM ai_moderation_reports r
         JOIN JSON_TABLE(COALESCE(r.scope_json, '[]'), '$[*]' COLUMNS (
    entry_number FOR ORDINALITY
)) AS s ON TRUE
WHERE JSON_TYPE(JSON_EXTRACT(r.scope_json, CONCAT('$[', s.entry_number - 1, ']'))) <> 'OBJECT'
   OR JSON_LENGTH(JSON_EXTRACT(r.scope_json, CONCAT('$[', s.entry_number - 1, ']'))) <> 3;

CREATE TEMPORARY TABLE entity_cleanup_ai_scope (
    report_id VARCHAR(255) NOT NULL,
    document_version_id VARCHAR(255) NOT NULL,
    sent_to_provider TINYINT NOT NULL,
    status VARCHAR(20) NOT NULL,
    PRIMARY KEY (report_id, document_version_id)
);

INSERT INTO entity_cleanup_ai_scope
SELECT r.id, s.document_version_id, s.sent_to_provider, s.status
FROM ai_moderation_reports r
         JOIN JSON_TABLE(COALESCE(r.scope_json, '[]'), '$[*]' COLUMNS (
    document_version_id VARCHAR(255) PATH '$.documentVersionId' ERROR ON EMPTY ERROR ON ERROR,
    sent_to_provider TINYINT PATH '$.sentToProvider' ERROR ON EMPTY ERROR ON ERROR,
    status VARCHAR(20) PATH '$.status' ERROR ON EMPTY ERROR ON ERROR
)) AS s ON TRUE;

INSERT INTO entity_cleanup_guard
SELECT 'invalid_ai_scope_entry', COUNT(*)
FROM entity_cleanup_ai_scope
WHERE document_version_id = '' OR sent_to_provider NOT IN (0, 1)
   OR status NOT IN ('PENDING', 'PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED', 'UNSUPPORTED', 'SKIPPED');

INSERT INTO entity_cleanup_guard
SELECT 'ai_scope_document_version_missing', COUNT(*)
FROM entity_cleanup_ai_scope s
         LEFT JOIN document_versions v ON v.id = s.document_version_id
WHERE v.id IS NULL;

INSERT INTO entity_cleanup_guard
SELECT 'ai_scope_conflicts_with_document_result', COUNT(*)
FROM entity_cleanup_ai_scope s
         JOIN ai_moderation_document_results d
              ON d.report_id = s.report_id AND d.document_version_id = s.document_version_id
WHERE d.sent_to_provider <> s.sent_to_provider OR d.status <> s.status;

INSERT INTO entity_cleanup_guard
SELECT 'conflicting_notification_targets', COUNT(*)
FROM notifications
WHERE (document_id IS NOT NULL AND post_id IS NOT NULL)
   OR (document_id IS NOT NULL AND (
    (NULLIF(target_type, '') IS NOT NULL AND target_type <> 'DOCUMENT')
        OR (NULLIF(target_id, '') IS NOT NULL AND target_id <> document_id)))
   OR (post_id IS NOT NULL AND (
    (NULLIF(target_type, '') IS NOT NULL AND target_type <> 'POST')
        OR (NULLIF(target_id, '') IS NOT NULL AND target_id <> post_id)));

-- Existing detailed results are authoritative and must never be overwritten.
-- Scope-only history records no per-file analysis; preserve that limitation.
INSERT INTO ai_moderation_document_results (
    id, report_id, document_version_id, sent_to_provider, status, risk_level, limitations
)
SELECT UUID(), s.report_id, s.document_version_id, s.sent_to_provider, s.status, 'UNKNOWN',
       'Khôi phục từ phạm vi báo cáo AI cũ; không có kết quả phân tích riêng của tài liệu.'
FROM entity_cleanup_ai_scope s
WHERE NOT EXISTS (
    SELECT 1 FROM ai_moderation_document_results d
    WHERE d.report_id = s.report_id AND d.document_version_id = s.document_version_id
);

UPDATE notifications SET target_type = 'DOCUMENT', target_id = document_id
WHERE document_id IS NOT NULL;

UPDATE notifications SET target_type = 'POST', target_id = post_id
WHERE post_id IS NOT NULL;

UPDATE notifications SET target_type = 'USER', target_id = actor_id
WHERE type IN ('FRIEND_REQUEST_RECEIVED', 'FRIEND_REQUEST_ACCEPTED')
  AND actor_id IS NOT NULL AND NULLIF(target_id, '') IS NULL
  AND (NULLIF(target_type, '') IS NULL OR target_type = 'USER');

INSERT INTO entity_cleanup_guard
SELECT 'notification_target_pair_incomplete', COUNT(*)
FROM notifications
WHERE (NULLIF(target_type, '') IS NULL) <> (NULLIF(target_id, '') IS NULL);

INSERT INTO entity_cleanup_guard
SELECT 'ai_scope_backfill_incomplete', COUNT(*)
FROM entity_cleanup_ai_scope s
WHERE NOT EXISTS (
    SELECT 1 FROM ai_moderation_document_results d
    WHERE d.report_id = s.report_id AND d.document_version_id = s.document_version_id
      AND d.sent_to_provider = s.sent_to_provider AND d.status = s.status
);

-- All validations/backfills finish before the first destructive DDL statement.
-- last_login_at came from the baseline schema, not a versioned migration, so
-- databases without that optional legacy column must also be supported.
SET @entity_cleanup_user_login_ddl = (
    SELECT IF(COUNT(*) > 0, 'ALTER TABLE users DROP COLUMN last_login_at', 'DO 0')
    FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'last_login_at'
);
PREPARE entity_cleanup_user_login FROM @entity_cleanup_user_login_ddl;
EXECUTE entity_cleanup_user_login;
DEALLOCATE PREPARE entity_cleanup_user_login;

ALTER TABLE posts DROP COLUMN deleted_at;
ALTER TABLE post_version_documents DROP COLUMN document_version_lock_version;
ALTER TABLE refresh_tokens
DROP COLUMN device_name, DROP COLUMN ip_address,
    DROP COLUMN user_agent, DROP COLUMN last_used_at;
ALTER TABLE ai_moderation_reports DROP COLUMN scope_json;
ALTER TABLE notifications DROP COLUMN document_id, DROP COLUMN post_id;

DROP TEMPORARY TABLE entity_cleanup_ai_scope;
DROP TEMPORARY TABLE entity_cleanup_guard;
