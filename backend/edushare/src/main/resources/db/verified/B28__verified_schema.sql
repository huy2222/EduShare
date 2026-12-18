-- EduShare schema observed on Aiven MySQL 8.4.11.
-- Source schema-only SHA-256: 7d098aabd8cc4d11b899d095de67e6cd448c03fe9a17d37f70c1e791b97fed06
-- Fresh schema only. Existing databases use a separately approved Flyway baseline.
-- Create all tables first, then add foreign keys with checks enabled.

CREATE TABLE `ai_moderation_document_results` (
  `id` varchar(255) NOT NULL,
  `report_id` varchar(255) NOT NULL,
  `document_version_id` varchar(255) NOT NULL,
  `pdf_sha256` varchar(64) DEFAULT NULL,
  `pdf_pages` int DEFAULT NULL,
  `sent_to_provider` tinyint(1) NOT NULL DEFAULT '0',
  `status` varchar(20) NOT NULL,
  `risk_level` varchar(20) NOT NULL,
  `summary` text,
  `checks_json` text,
  `findings_json` text,
  `recommendation` text,
  `limitations` text,
  `model_used` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_ai_result_document_version` (`document_version_id`),
  KEY `idx_ai_result_report` (`report_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `ai_moderation_reports` (
  `id` varchar(255) NOT NULL,
  `target_type` varchar(20) NOT NULL,
  `post_version_id` varchar(255) DEFAULT NULL,
  `document_version_id` varchar(255) DEFAULT NULL,
  `snapshot_hash` varchar(64) NOT NULL,
  `dedupe_key` varchar(64) NOT NULL,
  `provider` varchar(40) NOT NULL,
  `model` varchar(100) NOT NULL,
  `prompt_version` varchar(40) NOT NULL,
  `status` varchar(20) NOT NULL,
  `risk_level` varchar(20) NOT NULL,
  `summary` text,
  `checks_json` text,
  `findings_json` text,
  `recommendation` text,
  `limitations` text,
  `error_message` varchar(500) DEFAULT NULL,
  `input_tokens` int DEFAULT NULL,
  `output_tokens` int DEFAULT NULL,
  `processing_millis` bigint DEFAULT NULL,
  `attempts` int NOT NULL DEFAULT '0',
  `next_attempt_at` datetime(6) DEFAULT NULL,
  `claimed_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `lock_version` bigint NOT NULL DEFAULT '0',
  `model_used` varchar(100) DEFAULT NULL,
  `content_status` varchar(20) DEFAULT NULL,
  `content_risk_level` varchar(20) DEFAULT NULL,
  `content_summary` text,
  `content_checks_json` text,
  `content_findings_json` text,
  `content_recommendation` text,
  `content_model_used` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ai_report_dedupe` (`dedupe_key`),
  KEY `idx_ai_report_post` (`post_version_id`,`created_at`),
  KEY `idx_ai_report_document` (`document_version_id`,`created_at`),
  KEY `idx_ai_report_queue` (`status`,`next_attempt_at`,`created_at`),
  CONSTRAINT `ck_ai_report_target` CHECK ((((`target_type` = _utf8mb4'POST') and (`post_version_id` is not null) and (`document_version_id` is null)) or ((`target_type` = _utf8mb4'DOCUMENT') and (`document_version_id` is not null) and (`post_version_id` is null))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `chat_message_deletions` (
  `id` varchar(255) NOT NULL,
  `deleted_at` datetime(6) NOT NULL,
  `message_id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_chat_msg_deletion_msg_user` (`message_id`,`user_id`),
  KEY `idx_chat_msg_deletion_user_msg` (`user_id`,`message_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `chat_messages` (
  `id` varchar(255) NOT NULL,
  `attachment_content_type` varchar(100) DEFAULT NULL,
  `attachment_file_name` varchar(255) DEFAULT NULL,
  `attachment_object_key` varchar(500) DEFAULT NULL,
  `content` varchar(2000) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `message_type` enum('DOCUMENT_SHARE','IMAGE','QUIZ_SHARE','TEXT') NOT NULL,
  `recalled_at` datetime(6) DEFAULT NULL,
  `conversation_id` varchar(255) NOT NULL,
  `sender_id` varchar(255) NOT NULL,
  `shared_document_id` varchar(255) DEFAULT NULL,
  `shared_quiz_id` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_chat_messages_conv_created` (`conversation_id`,`created_at`),
  KEY `fk_chat_messages_sender` (`sender_id`),
  KEY `fk_chat_messages_document` (`shared_document_id`),
  KEY `fk_chat_messages_quiz` (`shared_quiz_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `content_reports` (
  `id` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `description` varchar(1000) DEFAULT NULL,
  `lock_version` bigint NOT NULL,
  `reason` enum('COPYRIGHT_INFRINGEMENT','CORRUPTED_FILE','INAPPROPRIATE_CONTENT','INCORRECT_INFORMATION','OTHER','SPAM_OR_DUPLICATE','WRONG_CATEGORY') NOT NULL,
  `resolution_action` enum('DISMISS','HIDE_TARGET') DEFAULT NULL,
  `resolution_note` varchar(1000) DEFAULT NULL,
  `reviewed_at` datetime(6) DEFAULT NULL,
  `status` enum('DISMISSED','IN_REVIEW','PENDING','RESOLVED') NOT NULL,
  `target_id` varchar(255) NOT NULL,
  `target_type` enum('COMMENT','DOCUMENT','POST','POST_COMMENT','QUIZ') NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `comment_id` varchar(255) DEFAULT NULL,
  `document_id` varchar(255) DEFAULT NULL,
  `document_version_id` varchar(255) DEFAULT NULL,
  `post_id` varchar(255) DEFAULT NULL,
  `post_version_id` varchar(255) DEFAULT NULL,
  `reporter_id` varchar(255) NOT NULL,
  `reviewed_by` varchar(255) DEFAULT NULL,
  `quiz_id` varchar(255) DEFAULT NULL,
  `post_comment_id` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_content_report_status_created` (`status`,`created_at`),
  KEY `idx_content_report_target_status` (`target_type`,`target_id`,`status`),
  KEY `idx_content_report_reporter_target` (`reporter_id`,`target_type`,`target_id`,`status`),
  KEY `idx_content_report_reason` (`reason`),
  KEY `fk_content_report_comment` (`comment_id`),
  KEY `fk_content_report_document` (`document_id`),
  KEY `fk_content_report_document_version` (`document_version_id`),
  KEY `fk_content_report_post` (`post_id`),
  KEY `fk_content_report_post_version` (`post_version_id`),
  KEY `fk_content_report_reviewer` (`reviewed_by`),
  KEY `fk_content_report_quiz` (`quiz_id`),
  KEY `fk_content_report_post_comment` (`post_comment_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `conversation_participants` (
  `id` varchar(255) NOT NULL,
  `cleared_before` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `hidden_at` datetime(6) DEFAULT NULL,
  `last_read_at` datetime(6) DEFAULT NULL,
  `last_read_message_id` varchar(255) DEFAULT NULL,
  `request_status` enum('ACCEPTED','PENDING') NOT NULL,
  `unread_count` int NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `conversation_id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_conversation_participants_pair` (`conversation_id`,`user_id`),
  KEY `idx_conv_part_user_status_hidden` (`user_id`,`request_status`,`hidden_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `conversations` (
  `id` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `last_message_at` datetime(6) DEFAULT NULL,
  `last_message_id` varchar(255) DEFAULT NULL,
  `last_message_preview` varchar(500) DEFAULT NULL,
  `last_message_sender_id` varchar(255) DEFAULT NULL,
  `pair_key` varchar(520) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKbs0836hi58ednofv5xslcmul4` (`pair_key`),
  KEY `idx_conversations_last_message_at` (`last_message_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `document_discussion_comments` (
  `created_at` datetime(6) NOT NULL,
  `content` varchar(2000) NOT NULL,
  `document_id` varchar(255) NOT NULL,
  `id` varchar(255) NOT NULL,
  `parent_id` varchar(255) DEFAULT NULL,
  `user_id` varchar(255) NOT NULL,
  `hidden` bit(1) NOT NULL,
  `hidden_at` datetime(6) DEFAULT NULL,
  `hidden_reason` varchar(1000) DEFAULT NULL,
  `hidden_by` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_discussion_document` (`document_id`),
  KEY `idx_discussion_parent` (`parent_id`),
  KEY `fk_discussion_user` (`user_id`),
  KEY `idx_discussion_document_hidden` (`document_id`,`hidden`),
  KEY `fk_discussion_hidden_by` (`hidden_by`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `document_discussion_likes` (
  `comment_id` varchar(255) NOT NULL,
  `id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_discussion_like_comment_user` (`comment_id`,`user_id`),
  KEY `FKodsi2wi1owu9w7g76ls77u5yw` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `document_interactions` (
  `favorite` bit(1) NOT NULL,
  `rating` int DEFAULT NULL,
  `favorited_at` datetime(6) DEFAULT NULL,
  `document_id` varchar(255) NOT NULL,
  `id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKqhmcagkwlg75ul29o4qgltp13` (`document_id`,`user_id`),
  KEY `IDXakqx6k9jffrqjsc53339wsvku` (`user_id`,`favorited_at`),
  CONSTRAINT `document_interactions_chk_1` CHECK ((`rating` between 0 and 5))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `document_moderations` (
  `created_at` datetime(6) NOT NULL,
  `reason` varchar(1000) DEFAULT NULL,
  `document_id` varchar(255) NOT NULL,
  `id` varchar(255) NOT NULL,
  `moderator_id` varchar(255) NOT NULL,
  `version_id` varchar(255) DEFAULT NULL,
  `action` enum('APPROVED','HIDDEN','REJECTED','RESTORED') NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_document_moderation_document` (`document_id`),
  KEY `FK1au7skwx5v9qm6hphgg6aom0r` (`moderator_id`),
  KEY `FKjrltbdxec203s7dydgg6np4ju` (`version_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `document_versions` (
  `version_number` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `file_size` bigint NOT NULL,
  `lock_version` bigint NOT NULL,
  `review_submitted_at` datetime(6) DEFAULT NULL,
  `reviewed_at` datetime(6) DEFAULT NULL,
  `scan_completed_at` datetime(6) DEFAULT NULL,
  `updated_at` datetime(6) NOT NULL,
  `academic_year` varchar(20) DEFAULT NULL,
  `title` varchar(200) NOT NULL,
  `file_url` varchar(1000) NOT NULL,
  `preview_error` varchar(1000) DEFAULT NULL,
  `preview_file_url` varchar(1000) DEFAULT NULL,
  `rejection_reason` varchar(1000) DEFAULT NULL,
  `description` varchar(2000) DEFAULT NULL,
  `document_id` varchar(255) NOT NULL,
  `file_name` varchar(255) NOT NULL,
  `id` varchar(255) NOT NULL,
  `reviewed_by` varchar(255) DEFAULT NULL,
  `subject_id` varchar(255) NOT NULL,
  `document_type` enum('ASSIGNMENT','COURSE_OUTLINE','EXAM','LECTURE_NOTE','OTHER','PROJECT','REFERENCE','SOLUTION','SUMMARY','TEXTBOOK') NOT NULL,
  `file_type` enum('DOC','DOCX','PDF','PPT','PPTX','TXT','XLS','XLSX') NOT NULL,
  `preview_status` enum('AVAILABLE','CONVERTING','FAILED','NOT_REQUIRED','PENDING') NOT NULL,
  `scan_status` enum('CLEAN','FAILED','INFECTED','PENDING','SCANNING') NOT NULL,
  `semester` enum('FIRST','SECOND','SUMMER') DEFAULT NULL,
  `status` enum('APPROVED','DRAFT','PENDING','REJECTED') NOT NULL,
  `auto_moderation_pending` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_document_version_number` (`document_id`,`version_number`),
  KEY `idx_document_version_subject` (`subject_id`),
  KEY `idx_document_version_status_submitted` (`status`,`review_submitted_at`),
  KEY `idx_document_version_scan` (`scan_status`),
  KEY `FKd7y4ulalbl8v0j5adhg15cu4h` (`reviewed_by`),
  KEY `idx_document_version_auto_moderation` (`auto_moderation_pending`,`status`,`scan_status`),
  CONSTRAINT `document_versions_chk_1` CHECK ((`version_number` >= 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `documents` (
  `average_rating` double NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `download_count` bigint NOT NULL,
  `lock_version` bigint NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `view_count` bigint NOT NULL,
  `id` varchar(255) NOT NULL,
  `latest_version_id` varchar(255) DEFAULT NULL,
  `published_version_id` varchar(255) DEFAULT NULL,
  `uploader_id` varchar(255) NOT NULL,
  `status` enum('ARCHIVED','DELETED','HIDDEN','PUBLISHED','UNPUBLISHED') NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_document_uploader` (`uploader_id`),
  KEY `idx_document_status` (`status`),
  KEY `FKbqldyc8icw48vhklc0giubikg` (`latest_version_id`),
  KEY `FKiba5yy4ck6uqhw1dffxucj7ie` (`published_version_id`),
  CONSTRAINT `documents_chk_1` CHECK (((`download_count` >= 0) and (`view_count` >= 0) and (`average_rating` >= 0) and (`average_rating` <= 5)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `email_verifications` (
  `attempts` int NOT NULL,
  `resend_count` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `expires_at` datetime(6) NOT NULL,
  `last_sent_at` datetime(6) NOT NULL,
  `verified_at` datetime(6) DEFAULT NULL,
  `id` varchar(255) NOT NULL,
  `otp_hash` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `status` enum('BLOCKED','EXPIRED','PENDING','VERIFIED') NOT NULL,
  `type` enum('CHANGE_EMAIL','FORGOT_PASSWORD','REGISTER') NOT NULL,
  PRIMARY KEY (`id`),
  KEY `FKou1xuy3rdeao75p2x1v4v3xs` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `faculties` (
  `created_at` datetime(6) NOT NULL,
  `code` varchar(50) NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` varchar(1000) DEFAULT NULL,
  `id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK23poi0afw0ylj0svp5si160d7` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `friendships` (
  `id` varchar(255) NOT NULL,
  `accepted_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `pair_key` varchar(512) NOT NULL,
  `status` enum('ACCEPTED','PENDING') NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `addressee_id` varchar(255) NOT NULL,
  `requester_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_friendships_pair_key` (`pair_key`),
  KEY `idx_friendships_requester_status` (`requester_id`,`status`),
  KEY `idx_friendships_addressee_status` (`addressee_id`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `invalidated_tokens` (
  `expiry_time` datetime(6) NOT NULL,
  `revoked_at` datetime(6) NOT NULL,
  `id` varchar(36) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_invalidated_token_expiry` (`expiry_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `major_subjects` (
  `major_id` varchar(255) NOT NULL,
  `subject_id` varchar(255) NOT NULL,
  PRIMARY KEY (`major_id`,`subject_id`),
  KEY `FKj1li1yg6cfdt5iu400prvrrha` (`subject_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `majors` (
  `created_at` datetime(6) NOT NULL,
  `code` varchar(50) NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` varchar(1000) DEFAULT NULL,
  `faculty_id` varchar(255) NOT NULL,
  `id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK2y2r71qxp7j6qki8lj639of4y` (`code`),
  KEY `FKitqtm0b9li7x2h872rumqnqol` (`faculty_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `notifications` (
  `is_read` bit(1) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `title` varchar(200) NOT NULL,
  `message` varchar(1000) NOT NULL,
  `id` varchar(255) NOT NULL,
  `recipient_id` varchar(255) NOT NULL,
  `type` enum('DOCUMENT_APPROVED','DOCUMENT_PENDING_REVIEW','DOCUMENT_REJECTED','DOCUMENT_REJECTED_VIRUS','DOCUMENT_SCAN_COMPLETED','FRIEND_REQUEST_ACCEPTED','FRIEND_REQUEST_RECEIVED','POST_COMMENTED','POST_COMMENT_REPLIED','POST_LIKED','POST_APPROVED','POST_REJECTED') NOT NULL,
  `actor_id` varchar(255) DEFAULT NULL,
  `target_id` varchar(255) DEFAULT NULL,
  `target_type` varchar(30) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_notification_recipient_created` (`recipient_id`,`created_at`),
  KEY `idx_notification_recipient_read` (`recipient_id`,`is_read`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `permission` (
  `name` varchar(100) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK2ojme20jpga3r4r79tdso17gi` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_activity_events` (
  `id` varchar(255) NOT NULL,
  `post_id` varchar(255) NOT NULL,
  `post_version_id` varchar(255) NOT NULL,
  `actor_id` varchar(255) NOT NULL,
  `event_type` varchar(40) NOT NULL,
  `summary` varchar(1000) DEFAULT NULL,
  `previous_status` varchar(30) DEFAULT NULL,
  `new_status` varchar(30) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_post_activity_post_time` (`post_id`,`created_at`),
  KEY `fk_post_activity_version` (`post_version_id`),
  KEY `fk_post_activity_actor` (`actor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_comment_likes` (
  `id` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `comment_id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_comment_likes_pair` (`comment_id`,`user_id`),
  KEY `idx_post_comment_likes_comment` (`comment_id`),
  KEY `fk_post_comment_likes_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_comments` (
  `id` varchar(255) NOT NULL,
  `content` varchar(2000) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `deleted_at` datetime(6) DEFAULT NULL,
  `depth` int NOT NULL,
  `hidden` bit(1) NOT NULL,
  `hidden_at` datetime(6) DEFAULT NULL,
  `hidden_reason` varchar(1000) DEFAULT NULL,
  `updated_at` datetime(6) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `hidden_by` varchar(255) DEFAULT NULL,
  `parent_id` varchar(255) DEFAULT NULL,
  `post_id` varchar(255) NOT NULL,
  `lock_version` bigint NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `idx_post_comments_post_parent_created` (`post_id`,`parent_id`,`created_at`),
  KEY `idx_post_comments_parent` (`parent_id`),
  KEY `fk_post_comments_user` (`user_id`),
  KEY `fk_post_comments_hidden_by` (`hidden_by`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_image_uploads` (
  `id` varchar(255) NOT NULL,
  `owner_id` varchar(255) NOT NULL,
  `object_key` varchar(1000) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `content_type` varchar(100) DEFAULT NULL,
  `expires_at` datetime(6) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'READY',
  `created_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_post_image_upload_owner_status` (`owner_id`,`status`),
  KEY `idx_post_image_upload_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_moderations` (
  `id` varchar(255) NOT NULL,
  `post_id` varchar(255) NOT NULL,
  `version_id` varchar(255) DEFAULT NULL,
  `moderator_id` varchar(255) NOT NULL,
  `action` varchar(20) NOT NULL,
  `reason` varchar(1000) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_post_moderation_version` (`version_id`),
  KEY `fk_post_moderation_moderator` (`moderator_id`),
  KEY `idx_post_moderation_post` (`post_id`),
  KEY `idx_post_moderation_action_created` (`action`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_reactions` (
  `id` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `post_id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_reactions_post_user` (`post_id`,`user_id`),
  KEY `idx_post_reactions_post` (`post_id`),
  KEY `fk_post_reactions_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_review_decisions` (
  `id` varchar(255) NOT NULL,
  `post_version_id` varchar(255) NOT NULL,
  `target_key` varchar(300) NOT NULL,
  `document_version_id` varchar(255) DEFAULT NULL,
  `post_version_lock_version` bigint NOT NULL,
  `decision` varchar(20) NOT NULL,
  `reason` varchar(1000) DEFAULT NULL,
  `reviewer_id` varchar(255) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `lock_version` bigint NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_review_target` (`post_version_id`,`target_key`),
  KEY `fk_post_review_decision_reviewer` (`reviewer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_review_events` (
  `id` varchar(255) NOT NULL,
  `post_version_id` varchar(255) NOT NULL,
  `target_key` varchar(300) NOT NULL,
  `previous_decision` varchar(20) DEFAULT NULL,
  `new_decision` varchar(20) NOT NULL,
  `reason` varchar(1000) DEFAULT NULL,
  `reviewer_id` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_post_review_event_version_time` (`post_version_id`,`created_at`),
  KEY `fk_post_review_event_reviewer` (`reviewer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_saves` (
  `id` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `post_id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_saves_post_user` (`post_id`,`user_id`),
  KEY `idx_post_saves_user_created` (`user_id`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_version_documents` (
  `display_order` int NOT NULL,
  `id` varchar(255) NOT NULL,
  `document_id` varchar(255) NOT NULL,
  `post_version_id` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `document_version_id` varchar(255) DEFAULT NULL,
  `document_snapshot_hash` varchar(64) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_version_document` (`post_version_id`,`document_id`),
  UNIQUE KEY `uk_post_version_document_order` (`post_version_id`,`display_order`),
  KEY `idx_post_version_document_document` (`document_id`),
  KEY `fk_post_attachment_document_version` (`document_version_id`),
  CONSTRAINT `post_version_documents_chk_1` CHECK ((`display_order` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_version_images` (
  `display_order` int NOT NULL,
  `id` varchar(255) NOT NULL,
  `image_url` varchar(1024) NOT NULL,
  `post_version_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_version_image_order` (`post_version_id`,`display_order`),
  CONSTRAINT `post_version_images_chk_1` CHECK ((`display_order` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `post_versions` (
  `version_number` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `lock_version` bigint NOT NULL,
  `review_submitted_at` datetime(6) DEFAULT NULL,
  `reviewed_at` datetime(6) DEFAULT NULL,
  `updated_at` datetime(6) NOT NULL,
  `rejection_reason` varchar(1000) DEFAULT NULL,
  `id` varchar(255) NOT NULL,
  `post_id` varchar(255) NOT NULL,
  `reviewed_by` varchar(255) DEFAULT NULL,
  `content` text,
  `status` enum('APPROVED','CANCELLED','DRAFT','PENDING','REJECTED') NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_post_version_number` (`post_id`,`version_number`),
  KEY `idx_post_version_status_submitted` (`status`,`review_submitted_at`),
  KEY `FKpjvo24cq6flubx6bknkfdtpbi` (`reviewed_by`),
  CONSTRAINT `post_versions_chk_1` CHECK ((`version_number` >= 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `posts` (
  `comment_count` bigint NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `lock_version` bigint NOT NULL,
  `published_at` datetime(6) DEFAULT NULL,
  `reaction_count` bigint NOT NULL,
  `share_count` bigint NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `view_count` bigint NOT NULL,
  `author_id` varchar(255) NOT NULL,
  `id` varchar(255) NOT NULL,
  `latest_version_id` varchar(255) DEFAULT NULL,
  `published_version_id` varchar(255) DEFAULT NULL,
  `status` enum('ARCHIVED','DELETED','HIDDEN','PUBLISHED','UNPUBLISHED') NOT NULL,
  `visibility` enum('FOLLOWERS','FRIENDS','PRIVATE','PUBLIC') NOT NULL,
  `save_count` bigint NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `idx_post_author` (`author_id`),
  KEY `idx_post_status_published_at` (`status`,`published_at`),
  KEY `FKsysevjk36nsnwflttsmux8u2b` (`latest_version_id`),
  KEY `FKky2uyoj4tpbcjnqto8r84uwod` (`published_version_id`),
  CONSTRAINT `posts_chk_1` CHECK (((`reaction_count` >= 0) and (`comment_count` >= 0) and (`share_count` >= 0) and (`view_count` >= 0)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `profiles` (
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `full_name` varchar(100) NOT NULL,
  `github_url` varchar(500) DEFAULT NULL,
  `linkedin_url` varchar(500) DEFAULT NULL,
  `bio` varchar(1000) DEFAULT NULL,
  `id` varchar(255) NOT NULL,
  `major_id` varchar(255) DEFAULT NULL,
  `user_id` varchar(255) NOT NULL,
  `avatar_object_key` varchar(1024) DEFAULT NULL,
  `avatar_content_type` varchar(100) DEFAULT NULL,
  `cohort` varchar(50) DEFAULT NULL,
  `cover_content_type` varchar(100) DEFAULT NULL,
  `cover_object_key` varchar(1024) DEFAULT NULL,
  `message_permission` enum('EVERYONE','FRIENDS_ONLY') NOT NULL,
  `show_email_public` bit(1) NOT NULL,
  `show_phone_public` bit(1) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK4ixsj6aqve5pxrbw2u0oyk8bb` (`user_id`),
  KEY `FKtksdt1labkey3wjh4b49vmkcj` (`major_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `quiz_attempt_answers` (
  `id` varchar(255) NOT NULL,
  `checked` bit(1) NOT NULL,
  `explanation_snapshot` text,
  `flagged` bit(1) NOT NULL,
  `image_alt_snapshot` varchar(255) DEFAULT NULL,
  `image_upload_id_snapshot` varchar(255) DEFAULT NULL,
  `is_correct` bit(1) DEFAULT NULL,
  `options_snapshot_json` text,
  `points_earned` int DEFAULT NULL,
  `question_content_snapshot` text,
  `question_id` varchar(255) NOT NULL,
  `question_type_snapshot` enum('MULTIPLE_CHOICE','SINGLE_CHOICE','TRUE_FALSE') DEFAULT NULL,
  `selected_option_ids_json` text,
  `updated_at` datetime(6) NOT NULL,
  `attempt_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_quiz_attempt_answer` (`attempt_id`,`question_id`),
  KEY `idx_quiz_attempt_answer_attempt` (`attempt_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `quiz_attempts` (
  `id` varchar(255) NOT NULL,
  `correct_count` int NOT NULL,
  `duration_seconds` int DEFAULT NULL,
  `max_score` int NOT NULL,
  `mode` enum('EXAM','PRACTICE') NOT NULL,
  `question_order_json` longtext NOT NULL,
  `retry_wrong_of_attempt_id` varchar(255) DEFAULT NULL,
  `score` int NOT NULL,
  `started_at` datetime(6) NOT NULL,
  `status` enum('IN_PROGRESS','SUBMITTED') NOT NULL,
  `submitted_at` datetime(6) DEFAULT NULL,
  `time_limit_seconds` int DEFAULT NULL,
  `total_questions` int NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `quiz_id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_quiz_attempt_user_started` (`user_id`,`started_at`),
  KEY `idx_quiz_attempt_user_quiz_started` (`user_id`,`quiz_id`,`started_at`),
  KEY `idx_quiz_attempt_quiz_status` (`quiz_id`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `quiz_image_uploads` (
  `id` varchar(255) NOT NULL,
  `content_type` varchar(100) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL,
  `expires_at` datetime(6) NOT NULL,
  `object_key` varchar(1000) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `status` enum('CONSUMED','READY') NOT NULL,
  `owner_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_quiz_image_upload_owner_status` (`owner_id`,`status`),
  KEY `idx_quiz_image_upload_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `quiz_options` (
  `id` varchar(255) NOT NULL,
  `content` varchar(1000) NOT NULL,
  `is_correct` bit(1) NOT NULL,
  `order_index` int NOT NULL,
  `question_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_quiz_option_question_order` (`question_id`,`order_index`),
  CONSTRAINT `quiz_options_chk_1` CHECK ((`order_index` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `quiz_questions` (
  `id` varchar(255) NOT NULL,
  `content` text NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `explanation` text,
  `image_alt` varchar(255) DEFAULT NULL,
  `order_index` int NOT NULL,
  `points` int NOT NULL,
  `question_type` enum('MULTIPLE_CHOICE','SINGLE_CHOICE','TRUE_FALSE') NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `image_upload_id` varchar(255) DEFAULT NULL,
  `quiz_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_quiz_question_quiz_order` (`quiz_id`,`order_index`),
  KEY `idx_quiz_question_image` (`image_upload_id`),
  CONSTRAINT `quiz_questions_chk_1` CHECK (((`order_index` >= 0) and (`points` >= 1)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `quizzes` (
  `id` varchar(255) NOT NULL,
  `attempt_count` bigint NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `description` varchar(2000) DEFAULT NULL,
  `difficulty` enum('ADVANCED','BASIC','INTERMEDIATE') NOT NULL,
  `lock_version` bigint NOT NULL,
  `published_at` datetime(6) DEFAULT NULL,
  `question_count` int NOT NULL,
  `shuffle_options` bit(1) NOT NULL,
  `shuffle_questions` bit(1) NOT NULL,
  `status` enum('DELETED','DRAFT','HIDDEN','PUBLISHED') NOT NULL,
  `time_limit_seconds` int DEFAULT NULL,
  `title` varchar(200) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `visibility` enum('PRIVATE','PUBLIC') NOT NULL,
  `creator_id` varchar(255) NOT NULL,
  `source_document_id` varchar(255) DEFAULT NULL,
  `subject_id` varchar(255) NOT NULL,
  `hidden_at` datetime(6) DEFAULT NULL,
  `hidden_reason` varchar(1000) DEFAULT NULL,
  `hidden_by` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_quiz_status_visibility_published` (`status`,`visibility`,`published_at`),
  KEY `idx_quiz_subject_status` (`subject_id`,`status`,`visibility`),
  KEY `idx_quiz_document_status` (`source_document_id`,`status`,`visibility`),
  KEY `idx_quiz_creator_status_updated` (`creator_id`,`status`,`updated_at`),
  KEY `FK3pj3op16m0chd19s7jwhurtb1` (`hidden_by`),
  CONSTRAINT `quizzes_chk_1` CHECK (((`question_count` >= 0) and (`attempt_count` >= 0)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `refresh_tokens` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` varchar(255) NOT NULL,
  `token_hash` varchar(64) NOT NULL,
  `expires_at` datetime(6) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `revoked_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_refresh_token_hash` (`token_hash`),
  KEY `idx_refresh_token_user` (`user_id`),
  KEY `idx_refresh_token_expiry` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `role` (
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `display_name` varchar(100) DEFAULT NULL,
  `name` varchar(100) NOT NULL,
  `description` varchar(500) DEFAULT NULL,
  `id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK8sewwnpamngi6b1dwaa88askk` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `role_permissions` (
  `permissions_id` varchar(255) NOT NULL,
  `role_id` varchar(255) NOT NULL,
  PRIMARY KEY (`permissions_id`,`role_id`),
  KEY `FKlodb7xh4a2xjv39gc3lsop95n` (`role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `subject_follows` (
  `created_at` datetime(6) NOT NULL,
  `id` varchar(255) NOT NULL,
  `subject_id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKaqxk9fq0npskhs3fhpige5kr4` (`subject_id`,`user_id`),
  KEY `IDXhss60db15ii309poeg5wc41oq` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `subjects` (
  `active` bit(1) NOT NULL,
  `credits` int NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `code` varchar(50) NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` varchar(1000) DEFAULT NULL,
  `faculty_id` varchar(255) DEFAULT NULL,
  `id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKrg7x1lyii7kdyycw98d45vep5` (`code`),
  KEY `FKdc377fjh1u1iow4klqeod32fq` (`faculty_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_auth_providers` (
  `created_at` datetime(6) NOT NULL,
  `id` varchar(255) NOT NULL,
  `provider_id` varchar(255) DEFAULT NULL,
  `user_id` varchar(255) NOT NULL,
  `provider` enum('GOOGLE','LOCAL') NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_auth_provider` (`user_id`,`provider`),
  UNIQUE KEY `uk_auth_provider_identity` (`provider`,`provider_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_blocks` (
  `id` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `blocked_id` varchar(255) NOT NULL,
  `blocker_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_blocks_pair` (`blocker_id`,`blocked_id`),
  KEY `idx_user_blocks_blocker` (`blocker_id`),
  KEY `idx_user_blocks_blocked` (`blocked_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `users` (
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `email` varchar(320) NOT NULL,
  `id` varchar(255) NOT NULL,
  `password` varchar(255) DEFAULT NULL,
  `status` enum('ACTIVE','BANNED','INACTIVE','PENDING_VERIFICATION') NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK6dotkott2kjsp8vw4d0m25fb7` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `users_roles` (
  `roles_id` varchar(255) NOT NULL,
  `user_id` varchar(255) NOT NULL,
  PRIMARY KEY (`roles_id`,`user_id`),
  KEY `FK2o0jvgh89lemvvo17cbqvdxaa` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE `ai_moderation_document_results` ADD CONSTRAINT `fk_ai_result_document_version` FOREIGN KEY (`document_version_id`) REFERENCES `document_versions` (`id`);
ALTER TABLE `ai_moderation_document_results` ADD CONSTRAINT `fk_ai_result_report` FOREIGN KEY (`report_id`) REFERENCES `ai_moderation_reports` (`id`);
ALTER TABLE `ai_moderation_reports` ADD CONSTRAINT `fk_ai_report_document_version` FOREIGN KEY (`document_version_id`) REFERENCES `document_versions` (`id`);
ALTER TABLE `ai_moderation_reports` ADD CONSTRAINT `fk_ai_report_post_version` FOREIGN KEY (`post_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `chat_message_deletions` ADD CONSTRAINT `FK125m75t3ta1wnx3lx1o5bnmq7` FOREIGN KEY (`message_id`) REFERENCES `chat_messages` (`id`);
ALTER TABLE `chat_message_deletions` ADD CONSTRAINT `FK9rnuixht30q7clcmlsh3kpgkm` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `chat_messages` ADD CONSTRAINT `fk_chat_messages_conversation` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`);
ALTER TABLE `chat_messages` ADD CONSTRAINT `fk_chat_messages_document` FOREIGN KEY (`shared_document_id`) REFERENCES `documents` (`id`);
ALTER TABLE `chat_messages` ADD CONSTRAINT `fk_chat_messages_quiz` FOREIGN KEY (`shared_quiz_id`) REFERENCES `quizzes` (`id`);
ALTER TABLE `chat_messages` ADD CONSTRAINT `fk_chat_messages_sender` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_comment` FOREIGN KEY (`comment_id`) REFERENCES `document_discussion_comments` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_document` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_document_version` FOREIGN KEY (`document_version_id`) REFERENCES `document_versions` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_post_comment` FOREIGN KEY (`post_comment_id`) REFERENCES `post_comments` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_post_version` FOREIGN KEY (`post_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_quiz` FOREIGN KEY (`quiz_id`) REFERENCES `quizzes` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_reporter` FOREIGN KEY (`reporter_id`) REFERENCES `users` (`id`);
ALTER TABLE `content_reports` ADD CONSTRAINT `fk_content_report_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`);
ALTER TABLE `conversation_participants` ADD CONSTRAINT `fk_conv_part_conversation` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`);
ALTER TABLE `conversation_participants` ADD CONSTRAINT `fk_conv_part_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `document_discussion_comments` ADD CONSTRAINT `fk_discussion_document` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`);
ALTER TABLE `document_discussion_comments` ADD CONSTRAINT `fk_discussion_hidden_by` FOREIGN KEY (`hidden_by`) REFERENCES `users` (`id`);
ALTER TABLE `document_discussion_comments` ADD CONSTRAINT `fk_discussion_parent` FOREIGN KEY (`parent_id`) REFERENCES `document_discussion_comments` (`id`);
ALTER TABLE `document_discussion_comments` ADD CONSTRAINT `fk_discussion_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `document_discussion_likes` ADD CONSTRAINT `FKfo1n3uefk818nuabrp6vvc7l1` FOREIGN KEY (`comment_id`) REFERENCES `document_discussion_comments` (`id`);
ALTER TABLE `document_discussion_likes` ADD CONSTRAINT `FKodsi2wi1owu9w7g76ls77u5yw` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `document_interactions` ADD CONSTRAINT `FK7da2f4usy0udia1syp7vk1jib` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `document_interactions` ADD CONSTRAINT `FKi4lgie346e1d3t3xm6wsd7fm5` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`);
ALTER TABLE `document_moderations` ADD CONSTRAINT `FK1au7skwx5v9qm6hphgg6aom0r` FOREIGN KEY (`moderator_id`) REFERENCES `users` (`id`);
ALTER TABLE `document_moderations` ADD CONSTRAINT `FKjrltbdxec203s7dydgg6np4ju` FOREIGN KEY (`version_id`) REFERENCES `document_versions` (`id`);
ALTER TABLE `document_moderations` ADD CONSTRAINT `FKnf12by214e6s36c1q3tko8ofn` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`);
ALTER TABLE `document_versions` ADD CONSTRAINT `FKd7y4ulalbl8v0j5adhg15cu4h` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`);
ALTER TABLE `document_versions` ADD CONSTRAINT `FKh0weo48sq0bhmw7tggmonl1qd` FOREIGN KEY (`subject_id`) REFERENCES `subjects` (`id`);
ALTER TABLE `document_versions` ADD CONSTRAINT `FKi6p7dgv96b8s8ivf84hqo9pt` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`);
ALTER TABLE `documents` ADD CONSTRAINT `FKbqldyc8icw48vhklc0giubikg` FOREIGN KEY (`latest_version_id`) REFERENCES `document_versions` (`id`);
ALTER TABLE `documents` ADD CONSTRAINT `FKiba5yy4ck6uqhw1dffxucj7ie` FOREIGN KEY (`published_version_id`) REFERENCES `document_versions` (`id`);
ALTER TABLE `documents` ADD CONSTRAINT `FKpevi92qn6kuotawa7dy2gpu39` FOREIGN KEY (`uploader_id`) REFERENCES `users` (`id`);
ALTER TABLE `email_verifications` ADD CONSTRAINT `FKou1xuy3rdeao75p2x1v4v3xs` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `friendships` ADD CONSTRAINT `fk_friendships_addressee` FOREIGN KEY (`addressee_id`) REFERENCES `users` (`id`);
ALTER TABLE `friendships` ADD CONSTRAINT `fk_friendships_requester` FOREIGN KEY (`requester_id`) REFERENCES `users` (`id`);
ALTER TABLE `major_subjects` ADD CONSTRAINT `FKj1li1yg6cfdt5iu400prvrrha` FOREIGN KEY (`subject_id`) REFERENCES `subjects` (`id`);
ALTER TABLE `major_subjects` ADD CONSTRAINT `FKk7xpkl06t7p4g12wnbag0dff2` FOREIGN KEY (`major_id`) REFERENCES `majors` (`id`);
ALTER TABLE `majors` ADD CONSTRAINT `FKitqtm0b9li7x2h872rumqnqol` FOREIGN KEY (`faculty_id`) REFERENCES `faculties` (`id`);
ALTER TABLE `notifications` ADD CONSTRAINT `FKqqnsjxlwleyjbxlmm213jaj3f` FOREIGN KEY (`recipient_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_activity_events` ADD CONSTRAINT `fk_post_activity_actor` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_activity_events` ADD CONSTRAINT `fk_post_activity_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`);
ALTER TABLE `post_activity_events` ADD CONSTRAINT `fk_post_activity_version` FOREIGN KEY (`post_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `post_comment_likes` ADD CONSTRAINT `fk_post_comment_likes_comment` FOREIGN KEY (`comment_id`) REFERENCES `post_comments` (`id`);
ALTER TABLE `post_comment_likes` ADD CONSTRAINT `fk_post_comment_likes_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_comments` ADD CONSTRAINT `fk_post_comments_hidden_by` FOREIGN KEY (`hidden_by`) REFERENCES `users` (`id`);
ALTER TABLE `post_comments` ADD CONSTRAINT `fk_post_comments_parent` FOREIGN KEY (`parent_id`) REFERENCES `post_comments` (`id`);
ALTER TABLE `post_comments` ADD CONSTRAINT `fk_post_comments_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`);
ALTER TABLE `post_comments` ADD CONSTRAINT `fk_post_comments_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_image_uploads` ADD CONSTRAINT `fk_post_image_upload_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_moderations` ADD CONSTRAINT `fk_post_moderation_moderator` FOREIGN KEY (`moderator_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_moderations` ADD CONSTRAINT `fk_post_moderation_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`);
ALTER TABLE `post_moderations` ADD CONSTRAINT `fk_post_moderation_version` FOREIGN KEY (`version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `post_reactions` ADD CONSTRAINT `fk_post_reactions_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`);
ALTER TABLE `post_reactions` ADD CONSTRAINT `fk_post_reactions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_review_decisions` ADD CONSTRAINT `fk_post_review_decision_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_review_decisions` ADD CONSTRAINT `fk_post_review_decision_version` FOREIGN KEY (`post_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `post_review_events` ADD CONSTRAINT `fk_post_review_event_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_review_events` ADD CONSTRAINT `fk_post_review_event_version` FOREIGN KEY (`post_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `post_saves` ADD CONSTRAINT `fk_post_saves_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`);
ALTER TABLE `post_saves` ADD CONSTRAINT `fk_post_saves_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `post_version_documents` ADD CONSTRAINT `fk_post_attachment_document_version` FOREIGN KEY (`document_version_id`) REFERENCES `document_versions` (`id`);
ALTER TABLE `post_version_documents` ADD CONSTRAINT `FKf3ohsvbmmss2up8e5500ubvqs` FOREIGN KEY (`post_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `post_version_documents` ADD CONSTRAINT `FKj78a4orpe6nvswcrpely6virt` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`);
ALTER TABLE `post_version_images` ADD CONSTRAINT `FKv11h46v6r7ke2p7txnqboipr` FOREIGN KEY (`post_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `post_versions` ADD CONSTRAINT `FK6886p1jjrs7n4cohh91ba2qsm` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`);
ALTER TABLE `post_versions` ADD CONSTRAINT `FKpjvo24cq6flubx6bknkfdtpbi` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`);
ALTER TABLE `posts` ADD CONSTRAINT `FK6xvn0811tkyo3nfjk2xvqx6ns` FOREIGN KEY (`author_id`) REFERENCES `users` (`id`);
ALTER TABLE `posts` ADD CONSTRAINT `FKky2uyoj4tpbcjnqto8r84uwod` FOREIGN KEY (`published_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `posts` ADD CONSTRAINT `FKsysevjk36nsnwflttsmux8u2b` FOREIGN KEY (`latest_version_id`) REFERENCES `post_versions` (`id`);
ALTER TABLE `profiles` ADD CONSTRAINT `FK410q61iev7klncmpqfuo85ivh` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `profiles` ADD CONSTRAINT `FKtksdt1labkey3wjh4b49vmkcj` FOREIGN KEY (`major_id`) REFERENCES `majors` (`id`);
ALTER TABLE `quiz_attempt_answers` ADD CONSTRAINT `FKqo1br76p5c2piffjoaiqm5yuu` FOREIGN KEY (`attempt_id`) REFERENCES `quiz_attempts` (`id`);
ALTER TABLE `quiz_attempts` ADD CONSTRAINT `FKfwipvfipnnwsoacoyv5k7fbxc` FOREIGN KEY (`quiz_id`) REFERENCES `quizzes` (`id`);
ALTER TABLE `quiz_attempts` ADD CONSTRAINT `FKpj4a9hw0iv1mo1ut6rppg594u` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `quiz_image_uploads` ADD CONSTRAINT `FKdighrtub7oi0kekd4dnvmj56e` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`);
ALTER TABLE `quiz_options` ADD CONSTRAINT `FKhkuvmd7qk1lmtq3hy9htpinkr` FOREIGN KEY (`question_id`) REFERENCES `quiz_questions` (`id`);
ALTER TABLE `quiz_questions` ADD CONSTRAINT `FKanfmgf6ksbdnv7ojb0pfve54q` FOREIGN KEY (`quiz_id`) REFERENCES `quizzes` (`id`);
ALTER TABLE `quiz_questions` ADD CONSTRAINT `FKb7unynq3tj1ejpwevhnvf71tq` FOREIGN KEY (`image_upload_id`) REFERENCES `quiz_image_uploads` (`id`);
ALTER TABLE `quizzes` ADD CONSTRAINT `FK3pj3op16m0chd19s7jwhurtb1` FOREIGN KEY (`hidden_by`) REFERENCES `users` (`id`);
ALTER TABLE `quizzes` ADD CONSTRAINT `FK4wv8kdu6gpw1ija84cg41s4j7` FOREIGN KEY (`source_document_id`) REFERENCES `documents` (`id`);
ALTER TABLE `quizzes` ADD CONSTRAINT `FKcblaekfu02utjnygfc3eqsgxy` FOREIGN KEY (`subject_id`) REFERENCES `subjects` (`id`);
ALTER TABLE `quizzes` ADD CONSTRAINT `FKplhvx7t0bggerxe3oycaam5f2` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`);
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `fk_refresh_token_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;
ALTER TABLE `role_permissions` ADD CONSTRAINT `FKclluu29apreb6osx6ogt4qe16` FOREIGN KEY (`permissions_id`) REFERENCES `permission` (`id`);
ALTER TABLE `role_permissions` ADD CONSTRAINT `FKlodb7xh4a2xjv39gc3lsop95n` FOREIGN KEY (`role_id`) REFERENCES `role` (`id`);
ALTER TABLE `subject_follows` ADD CONSTRAINT `FKg5bf0g3ewybfb26jfenwxqcyg` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;
ALTER TABLE `subject_follows` ADD CONSTRAINT `FKkhdrk50e9c2g3ad7m64gldu2i` FOREIGN KEY (`subject_id`) REFERENCES `subjects` (`id`) ON DELETE CASCADE;
ALTER TABLE `subjects` ADD CONSTRAINT `FKdc377fjh1u1iow4klqeod32fq` FOREIGN KEY (`faculty_id`) REFERENCES `faculties` (`id`);
ALTER TABLE `user_auth_providers` ADD CONSTRAINT `FK36nn9pmlugyb6c34h3vakuai` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
ALTER TABLE `user_blocks` ADD CONSTRAINT `fk_user_blocks_blocked` FOREIGN KEY (`blocked_id`) REFERENCES `users` (`id`);
ALTER TABLE `user_blocks` ADD CONSTRAINT `fk_user_blocks_blocker` FOREIGN KEY (`blocker_id`) REFERENCES `users` (`id`);
ALTER TABLE `users_roles` ADD CONSTRAINT `FK15d410tj6juko0sq9k4km60xq` FOREIGN KEY (`roles_id`) REFERENCES `role` (`id`);
ALTER TABLE `users_roles` ADD CONSTRAINT `FK2o0jvgh89lemvvo17cbqvdxaa` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
