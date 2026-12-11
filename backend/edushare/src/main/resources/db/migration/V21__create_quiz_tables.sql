CREATE TABLE quiz_image_uploads (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    owner_id VARCHAR(255) NOT NULL,
    object_key VARCHAR(1000) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(100) NULL,
    expires_at DATETIME(6) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'READY',
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_quiz_image_upload_owner FOREIGN KEY (owner_id) REFERENCES users(id),
    INDEX idx_quiz_image_upload_owner_status (owner_id, status),
    INDEX idx_quiz_image_upload_expires (expires_at)
);

CREATE TABLE quizzes (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    creator_id VARCHAR(255) NOT NULL,
    subject_id VARCHAR(255) NOT NULL,
    source_document_id VARCHAR(255) NULL,
    title VARCHAR(200) NOT NULL,
    description VARCHAR(2000) NULL,
    difficulty VARCHAR(20) NOT NULL DEFAULT 'INTERMEDIATE',
    visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC',
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    time_limit_seconds INT NULL,
    shuffle_questions BOOLEAN NOT NULL DEFAULT FALSE,
    shuffle_options BOOLEAN NOT NULL DEFAULT FALSE,
    question_count INT NOT NULL DEFAULT 0,
    attempt_count BIGINT NOT NULL DEFAULT 0,
    published_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    lock_version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_quiz_creator FOREIGN KEY (creator_id) REFERENCES users(id),
    CONSTRAINT fk_quiz_subject FOREIGN KEY (subject_id) REFERENCES subjects(id),
    CONSTRAINT fk_quiz_source_document FOREIGN KEY (source_document_id) REFERENCES documents(id),
    CONSTRAINT ck_quiz_question_count CHECK (question_count >= 0),
    CONSTRAINT ck_quiz_attempt_count CHECK (attempt_count >= 0),
    INDEX idx_quiz_status_visibility_published (status, visibility, published_at),
    INDEX idx_quiz_subject_status (subject_id, status, visibility),
    INDEX idx_quiz_document_status (source_document_id, status, visibility),
    INDEX idx_quiz_creator_status_updated (creator_id, status, updated_at)
);

CREATE TABLE quiz_questions (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    quiz_id VARCHAR(255) NOT NULL,
    order_index INT NOT NULL,
    question_type VARCHAR(30) NOT NULL,
    content TEXT NOT NULL,
    explanation TEXT NULL,
    image_upload_id VARCHAR(255) NULL,
    image_alt VARCHAR(255) NULL,
    points INT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_quiz_question_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
    CONSTRAINT fk_quiz_question_image FOREIGN KEY (image_upload_id) REFERENCES quiz_image_uploads(id),
    CONSTRAINT ck_quiz_question_order CHECK (order_index >= 0),
    CONSTRAINT ck_quiz_question_points CHECK (points >= 1),
    INDEX idx_quiz_question_quiz_order (quiz_id, order_index),
    INDEX idx_quiz_question_image (image_upload_id)
);

CREATE TABLE quiz_options (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    question_id VARCHAR(255) NOT NULL,
    order_index INT NOT NULL,
    content VARCHAR(1000) NOT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_quiz_option_question FOREIGN KEY (question_id) REFERENCES quiz_questions(id) ON DELETE CASCADE,
    CONSTRAINT ck_quiz_option_order CHECK (order_index >= 0),
    INDEX idx_quiz_option_question_order (question_id, order_index)
);

CREATE TABLE quiz_attempts (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    quiz_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    mode VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS',
    retry_wrong_of_attempt_id VARCHAR(255) NULL,
    question_order_json LONGTEXT NOT NULL,
    time_limit_seconds INT NULL,
    total_questions INT NOT NULL,
    correct_count INT NOT NULL DEFAULT 0,
    score INT NOT NULL DEFAULT 0,
    max_score INT NOT NULL DEFAULT 0,
    duration_seconds INT NULL,
    started_at DATETIME(6) NOT NULL,
    submitted_at DATETIME(6) NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_quiz_attempt_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id),
    CONSTRAINT fk_quiz_attempt_user FOREIGN KEY (user_id) REFERENCES users(id),
    INDEX idx_quiz_attempt_user_started (user_id, started_at),
    INDEX idx_quiz_attempt_user_quiz_started (user_id, quiz_id, started_at),
    INDEX idx_quiz_attempt_quiz_status (quiz_id, status)
);

CREATE TABLE quiz_attempt_answers (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    attempt_id VARCHAR(255) NOT NULL,
    question_id VARCHAR(255) NOT NULL,
    selected_option_ids_json TEXT NULL,
    flagged BOOLEAN NOT NULL DEFAULT FALSE,
    checked BOOLEAN NOT NULL DEFAULT FALSE,
    is_correct BOOLEAN NULL,
    points_earned INT NULL,
    question_content_snapshot TEXT NULL,
    question_type_snapshot VARCHAR(30) NULL,
    explanation_snapshot TEXT NULL,
    image_upload_id_snapshot VARCHAR(255) NULL,
    image_alt_snapshot VARCHAR(255) NULL,
    options_snapshot_json TEXT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_quiz_attempt_answer UNIQUE (attempt_id, question_id),
    CONSTRAINT fk_quiz_attempt_answer_attempt FOREIGN KEY (attempt_id) REFERENCES quiz_attempts(id) ON DELETE CASCADE,
    INDEX idx_quiz_attempt_answer_attempt (attempt_id)
);
