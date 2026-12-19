-- Run on both copies at the same cutover point with writes stopped.
-- These are exact totals, independent of information_schema row estimates.
-- A missing B28 table must stop the comparison.
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;
SELECT 'ai_moderation_document_results' AS table_name, COUNT(*) AS row_count FROM `ai_moderation_document_results`
UNION ALL
SELECT 'ai_moderation_reports', COUNT(*) FROM `ai_moderation_reports`
UNION ALL
SELECT 'chat_message_deletions', COUNT(*) FROM `chat_message_deletions`
UNION ALL
SELECT 'chat_messages', COUNT(*) FROM `chat_messages`
UNION ALL
SELECT 'content_reports', COUNT(*) FROM `content_reports`
UNION ALL
SELECT 'conversation_participants', COUNT(*) FROM `conversation_participants`
UNION ALL
SELECT 'conversations', COUNT(*) FROM `conversations`
UNION ALL
SELECT 'document_discussion_comments', COUNT(*) FROM `document_discussion_comments`
UNION ALL
SELECT 'document_discussion_likes', COUNT(*) FROM `document_discussion_likes`
UNION ALL
SELECT 'document_interactions', COUNT(*) FROM `document_interactions`
UNION ALL
SELECT 'document_moderations', COUNT(*) FROM `document_moderations`
UNION ALL
SELECT 'document_versions', COUNT(*) FROM `document_versions`
UNION ALL
SELECT 'documents', COUNT(*) FROM `documents`
UNION ALL
SELECT 'email_verifications', COUNT(*) FROM `email_verifications`
UNION ALL
SELECT 'faculties', COUNT(*) FROM `faculties`
UNION ALL
SELECT 'friendships', COUNT(*) FROM `friendships`
UNION ALL
SELECT 'invalidated_tokens', COUNT(*) FROM `invalidated_tokens`
UNION ALL
SELECT 'major_subjects', COUNT(*) FROM `major_subjects`
UNION ALL
SELECT 'majors', COUNT(*) FROM `majors`
UNION ALL
SELECT 'notifications', COUNT(*) FROM `notifications`
UNION ALL
SELECT 'permission', COUNT(*) FROM `permission`
UNION ALL
SELECT 'post_activity_events', COUNT(*) FROM `post_activity_events`
UNION ALL
SELECT 'post_comment_likes', COUNT(*) FROM `post_comment_likes`
UNION ALL
SELECT 'post_comments', COUNT(*) FROM `post_comments`
UNION ALL
SELECT 'post_image_uploads', COUNT(*) FROM `post_image_uploads`
UNION ALL
SELECT 'post_moderations', COUNT(*) FROM `post_moderations`
UNION ALL
SELECT 'post_reactions', COUNT(*) FROM `post_reactions`
UNION ALL
SELECT 'post_review_decisions', COUNT(*) FROM `post_review_decisions`
UNION ALL
SELECT 'post_review_events', COUNT(*) FROM `post_review_events`
UNION ALL
SELECT 'post_saves', COUNT(*) FROM `post_saves`
UNION ALL
SELECT 'post_version_documents', COUNT(*) FROM `post_version_documents`
UNION ALL
SELECT 'post_version_images', COUNT(*) FROM `post_version_images`
UNION ALL
SELECT 'post_versions', COUNT(*) FROM `post_versions`
UNION ALL
SELECT 'posts', COUNT(*) FROM `posts`
UNION ALL
SELECT 'profiles', COUNT(*) FROM `profiles`
UNION ALL
SELECT 'quiz_attempt_answers', COUNT(*) FROM `quiz_attempt_answers`
UNION ALL
SELECT 'quiz_attempts', COUNT(*) FROM `quiz_attempts`
UNION ALL
SELECT 'quiz_image_uploads', COUNT(*) FROM `quiz_image_uploads`
UNION ALL
SELECT 'quiz_options', COUNT(*) FROM `quiz_options`
UNION ALL
SELECT 'quiz_questions', COUNT(*) FROM `quiz_questions`
UNION ALL
SELECT 'quizzes', COUNT(*) FROM `quizzes`
UNION ALL
SELECT 'refresh_tokens', COUNT(*) FROM `refresh_tokens`
UNION ALL
SELECT 'role', COUNT(*) FROM `role`
UNION ALL
SELECT 'role_permissions', COUNT(*) FROM `role_permissions`
UNION ALL
SELECT 'subject_follows', COUNT(*) FROM `subject_follows`
UNION ALL
SELECT 'subjects', COUNT(*) FROM `subjects`
UNION ALL
SELECT 'user_auth_providers', COUNT(*) FROM `user_auth_providers`
UNION ALL
SELECT 'user_blocks', COUNT(*) FROM `user_blocks`
UNION ALL
SELECT 'users', COUNT(*) FROM `users`
UNION ALL
SELECT 'users_roles', COUNT(*) FROM `users_roles`
ORDER BY table_name;
ROLLBACK;
