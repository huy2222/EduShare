-- Select the EduShare schema in a fresh MySQL session before running.
-- Results contain metadata and counts only. Run during low traffic.
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;

SELECT VERSION() AS mysql_version,
       @@sql_mode AS sql_mode,
       @@character_set_database AS database_charset,
       @@collation_database AS database_collation,
       @@lower_case_table_names AS lower_case_table_names,
       @@time_zone AS session_time_zone;

SELECT 'base_tables' AS metric, COUNT(*) AS total
FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
UNION ALL
SELECT 'views', COUNT(*) FROM information_schema.views WHERE table_schema = DATABASE()
UNION ALL
SELECT 'triggers', COUNT(*) FROM information_schema.triggers WHERE trigger_schema = DATABASE()
UNION ALL
SELECT 'routines', COUNT(*) FROM information_schema.routines WHERE routine_schema = DATABASE()
UNION ALL
SELECT 'events', COUNT(*) FROM information_schema.events WHERE event_schema = DATABASE()
UNION ALL
SELECT 'flyway_history_tables', COUNT(*) FROM information_schema.tables
WHERE table_schema = DATABASE() AND LOWER(table_name) = 'flyway_schema_history'
UNION ALL
SELECT 'liquibase_history_tables', COUNT(*) FROM information_schema.tables
WHERE table_schema = DATABASE() AND LOWER(table_name) = 'databasechangelog';

-- Inspect any actor foreign key, even if a different constraint name was used.
SELECT k.constraint_name, k.referenced_table_name, k.referenced_column_name,
       r.update_rule, r.delete_rule
FROM information_schema.key_column_usage k
JOIN information_schema.referential_constraints r
  ON r.constraint_schema = k.constraint_schema
 AND r.table_name = k.table_name
 AND r.constraint_name = k.constraint_name
WHERE k.table_schema = DATABASE() AND k.table_name = 'notifications'
  AND k.column_name = 'actor_id' AND k.referenced_table_name IS NOT NULL;

-- Expected absent in a schema with the V28 layout. Presence needs investigation.
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND ((table_name = 'users' AND column_name = 'last_login_at')
    OR (table_name = 'posts' AND column_name = 'deleted_at')
    OR (table_name = 'post_version_documents' AND column_name = 'document_version_lock_version')
    OR (table_name = 'refresh_tokens' AND column_name IN ('device_name', 'ip_address', 'user_agent', 'last_used_at'))
    OR (table_name = 'ai_moderation_reports' AND column_name = 'scope_json')
    OR (table_name = 'notifications' AND column_name IN ('document_id', 'post_id')))
ORDER BY table_name, column_name;

-- V22 quiz and report links. A hidden quiz without metadata needs review.
SELECT 'quiz_total' AS metric, COUNT(*) AS total FROM quizzes
UNION ALL
SELECT 'quiz_hidden', COUNT(*) FROM quizzes WHERE status = 'HIDDEN'
UNION ALL
SELECT 'quiz_hidden_without_timestamp', COUNT(*) FROM quizzes
WHERE status = 'HIDDEN' AND hidden_at IS NULL
UNION ALL
SELECT 'quiz_hidden_actor_missing_user', COUNT(*)
FROM quizzes q LEFT JOIN users u ON u.id = q.hidden_by
WHERE q.hidden_by IS NOT NULL AND u.id IS NULL
UNION ALL
SELECT 'quiz_reports', COUNT(*) FROM content_reports WHERE target_type = 'QUIZ'
UNION ALL
SELECT 'quiz_reports_without_quiz', COUNT(*)
FROM content_reports cr LEFT JOIN quizzes q ON q.id = cr.quiz_id
WHERE cr.target_type = 'QUIZ' AND q.id IS NULL
UNION ALL
SELECT 'quiz_reports_target_id_mismatch', COUNT(*) FROM content_reports
WHERE target_type = 'QUIZ' AND quiz_id IS NOT NULL AND target_id <> quiz_id
UNION ALL
SELECT 'non_quiz_reports_with_quiz_id', COUNT(*) FROM content_reports
WHERE target_type <> 'QUIZ' AND quiz_id IS NOT NULL;

-- V22 post attachments. A snapshot can validly point to a previous version.
SELECT 'attachments_total' AS metric, COUNT(*) AS total FROM post_version_documents
UNION ALL
SELECT 'attachments_without_version', COUNT(*) FROM post_version_documents
WHERE document_version_id IS NULL
UNION ALL
SELECT 'attachments_without_hash', COUNT(*) FROM post_version_documents
WHERE NULLIF(TRIM(document_snapshot_hash), '') IS NULL
UNION ALL
SELECT 'attachments_non_hex_hash', COUNT(*) FROM post_version_documents
WHERE NULLIF(TRIM(document_snapshot_hash), '') IS NOT NULL
  AND NOT REGEXP_LIKE(document_snapshot_hash, '^[0-9a-fA-F]{64}$', 'c')
UNION ALL
SELECT 'attachments_version_missing_or_wrong_document', COUNT(*)
FROM post_version_documents pvd
LEFT JOIN document_versions dv ON dv.id = pvd.document_version_id
WHERE pvd.document_version_id IS NOT NULL
  AND (dv.id IS NULL OR dv.document_id <> pvd.document_id)
UNION ALL
SELECT 'post_review_decisions', COUNT(*) FROM post_review_decisions
UNION ALL
SELECT 'post_review_events', COUNT(*) FROM post_review_events
UNION ALL
SELECT 'post_activity_events', COUNT(*) FROM post_activity_events
UNION ALL
SELECT 'post_activity_wrong_post_version', COUNT(*)
FROM post_activity_events e LEFT JOIN post_versions pv ON pv.id = e.post_version_id
WHERE pv.id IS NULL OR pv.post_id <> e.post_id;

SELECT 'ai_post_reports' AS metric, COUNT(*) AS total
FROM ai_moderation_reports WHERE target_type = 'POST'
UNION ALL
SELECT 'ai_post_reports_with_content_status', COUNT(*)
FROM ai_moderation_reports
WHERE target_type = 'POST' AND NULLIF(TRIM(content_status), '') IS NOT NULL
UNION ALL
SELECT 'ai_reports_with_invalid_content_json', COUNT(*)
FROM ai_moderation_reports
WHERE (NULLIF(TRIM(content_checks_json), '') IS NOT NULL AND JSON_VALID(content_checks_json) = 0)
   OR (NULLIF(TRIM(content_findings_json), '') IS NOT NULL AND JSON_VALID(content_findings_json) = 0);

-- V28 notifications and candidates for checking the optional actor FK.
WITH normalized AS (
    SELECT type, actor_id,
           NULLIF(TRIM(target_type), '') AS target_kind,
           NULLIF(TRIM(target_id), '') AS target_ref
    FROM notifications
)
SELECT 'notifications_total' AS metric, COUNT(*) AS total FROM normalized
UNION ALL
SELECT 'actor_null', COUNT(*) FROM normalized WHERE actor_id IS NULL
UNION ALL
SELECT 'actor_blank', COUNT(*) FROM normalized WHERE actor_id IS NOT NULL AND TRIM(actor_id) = ''
UNION ALL
SELECT 'actor_without_user', COUNT(*)
FROM normalized n LEFT JOIN users u ON u.id = n.actor_id
WHERE n.actor_id IS NOT NULL AND u.id IS NULL
UNION ALL
SELECT 'notifications_incomplete_target_pair', COUNT(*) FROM normalized
WHERE (target_kind IS NULL) <> (target_ref IS NULL)
UNION ALL
SELECT 'notifications_unknown_target_type', COUNT(*) FROM normalized
WHERE target_kind NOT IN ('DOCUMENT', 'POST', 'USER')
UNION ALL
SELECT 'notifications_document_target_missing', COUNT(*)
FROM normalized n LEFT JOIN documents d ON d.id = n.target_ref
WHERE n.target_kind = 'DOCUMENT' AND n.target_ref IS NOT NULL AND d.id IS NULL
UNION ALL
SELECT 'notifications_post_target_missing', COUNT(*)
FROM normalized n LEFT JOIN posts p ON p.id = n.target_ref
WHERE n.target_kind = 'POST' AND n.target_ref IS NOT NULL AND p.id IS NULL
UNION ALL
SELECT 'notifications_user_target_missing', COUNT(*)
FROM normalized n LEFT JOIN users u ON u.id = n.target_ref
WHERE n.target_kind = 'USER' AND n.target_ref IS NOT NULL AND u.id IS NULL
UNION ALL
SELECT 'friend_notifications_actor_target_mismatch', COUNT(*) FROM normalized
WHERE type IN ('FRIEND_REQUEST_RECEIVED', 'FRIEND_REQUEST_ACCEPTED')
  AND actor_id IS NOT NULL
  AND (NOT (target_kind <=> 'USER') OR NOT (target_ref <=> actor_id));

-- V28 detail results. The current shape cannot reconstruct the dropped JSON.
SELECT 'ai_detail_rows' AS metric, COUNT(*) AS total FROM ai_moderation_document_results
UNION ALL
SELECT 'ai_detail_duplicate_pairs', COUNT(*) FROM (
    SELECT 1 FROM ai_moderation_document_results
    GROUP BY report_id, document_version_id
    HAVING COUNT(*) > 1
) AS duplicates
UNION ALL
SELECT 'ai_detail_missing_report_or_version', COUNT(*)
FROM ai_moderation_document_results d
LEFT JOIN ai_moderation_reports r ON r.id = d.report_id
LEFT JOIN document_versions v ON v.id = d.document_version_id
WHERE r.id IS NULL OR v.id IS NULL
UNION ALL
SELECT 'ai_detail_invalid_values', COUNT(*)
FROM ai_moderation_document_results
WHERE sent_to_provider NOT IN (0, 1)
   OR status NOT IN ('PENDING', 'PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED', 'UNSUPPORTED', 'SKIPPED')
   OR risk_level NOT IN ('LOW', 'MEDIUM', 'HIGH', 'UNKNOWN');

-- Counts for verifying that both legacy profile columns survive the export.
SELECT 'profiles_total' AS metric, COUNT(*) AS total FROM profiles
UNION ALL
SELECT 'profiles_github_non_null', COUNT(github_url) FROM profiles
UNION ALL
SELECT 'profiles_linkedin_non_null', COUNT(linkedin_url) FROM profiles;

ROLLBACK;

-- If flyway_history_tables = 1, run this separately after reviewing visibility.
-- SELECT installed_rank, version, script, checksum, installed_on, success
-- FROM flyway_schema_history ORDER BY installed_rank;
