ALTER TABLE post_version_documents
    ADD COLUMN document_version_id VARCHAR(255) NULL,
    ADD COLUMN document_version_lock_version BIGINT NULL,
    ADD COLUMN document_snapshot_hash VARCHAR(64) NULL;

UPDATE post_version_documents pvd
JOIN documents d ON d.id = pvd.document_id
JOIN document_versions dv ON dv.id = d.latest_version_id
SET pvd.document_version_id = d.latest_version_id,
    pvd.document_version_lock_version = dv.lock_version,
    pvd.document_snapshot_hash = SHA2(CONCAT_WS('|', dv.id, dv.title, dv.description,
        dv.subject_id, dv.document_type,
        CASE WHEN dv.file_url LIKE 'quarantine/%'
            THEN CONCAT('documents/', SUBSTRING(dv.file_url, 12)) ELSE dv.file_url END,
        dv.file_name, dv.file_size,
        dv.file_type, dv.semester, dv.academic_year), 256);

ALTER TABLE post_version_documents
    ADD CONSTRAINT fk_post_attachment_document_version
        FOREIGN KEY (document_version_id) REFERENCES document_versions(id);

CREATE TABLE post_review_decisions (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    post_version_id VARCHAR(255) NOT NULL,
    target_key VARCHAR(300) NOT NULL,
    document_version_id VARCHAR(255) NULL,
    post_version_lock_version BIGINT NOT NULL,
    decision VARCHAR(20) NOT NULL,
    reason VARCHAR(1000) NULL,
    reviewer_id VARCHAR(255) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    lock_version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_post_review_target UNIQUE (post_version_id, target_key),
    CONSTRAINT fk_post_review_decision_version FOREIGN KEY (post_version_id) REFERENCES post_versions(id),
    CONSTRAINT fk_post_review_decision_reviewer FOREIGN KEY (reviewer_id) REFERENCES users(id)
);

CREATE TABLE post_review_events (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    post_version_id VARCHAR(255) NOT NULL,
    target_key VARCHAR(300) NOT NULL,
    previous_decision VARCHAR(20) NULL,
    new_decision VARCHAR(20) NOT NULL,
    reason VARCHAR(1000) NULL,
    reviewer_id VARCHAR(255) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_post_review_event_version_time (post_version_id, created_at),
    CONSTRAINT fk_post_review_event_version FOREIGN KEY (post_version_id) REFERENCES post_versions(id),
    CONSTRAINT fk_post_review_event_reviewer FOREIGN KEY (reviewer_id) REFERENCES users(id)
);

CREATE TABLE post_activity_events (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    post_id VARCHAR(255) NOT NULL,
    post_version_id VARCHAR(255) NOT NULL,
    actor_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(40) NOT NULL,
    summary VARCHAR(1000) NULL,
    previous_status VARCHAR(30) NULL,
    new_status VARCHAR(30) NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_post_activity_post_time (post_id, created_at),
    CONSTRAINT fk_post_activity_post FOREIGN KEY (post_id) REFERENCES posts(id),
    CONSTRAINT fk_post_activity_version FOREIGN KEY (post_version_id) REFERENCES post_versions(id),
    CONSTRAINT fk_post_activity_actor FOREIGN KEY (actor_id) REFERENCES users(id)
);

ALTER TABLE notifications ADD COLUMN post_id VARCHAR(255) NULL;

ALTER TABLE ai_moderation_reports
    ADD COLUMN content_status VARCHAR(20) NULL,
    ADD COLUMN content_risk_level VARCHAR(20) NULL,
    ADD COLUMN content_summary TEXT NULL,
    ADD COLUMN content_checks_json TEXT NULL,
    ADD COLUMN content_findings_json TEXT NULL,
    ADD COLUMN content_recommendation TEXT NULL,
    ADD COLUMN content_model_used VARCHAR(100) NULL;

