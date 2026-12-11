ALTER TABLE document_discussion_comments
    ADD COLUMN hidden BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN hidden_at DATETIME(6) NULL,
    ADD COLUMN hidden_reason VARCHAR(1000) NULL,
    ADD COLUMN hidden_by VARCHAR(255) NULL,
    ADD CONSTRAINT fk_discussion_hidden_by FOREIGN KEY (hidden_by) REFERENCES users(id);

CREATE INDEX idx_discussion_document_hidden ON document_discussion_comments(document_id, hidden);

CREATE TABLE content_reports (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    target_type VARCHAR(20) NOT NULL,
    target_id VARCHAR(255) NOT NULL,
    document_id VARCHAR(255) NULL,
    document_version_id VARCHAR(255) NULL,
    post_id VARCHAR(255) NULL,
    post_version_id VARCHAR(255) NULL,
    comment_id VARCHAR(255) NULL,
    reporter_id VARCHAR(255) NOT NULL,
    reason VARCHAR(40) NOT NULL,
    description VARCHAR(1000) NULL,
    status VARCHAR(20) NOT NULL,
    resolution_action VARCHAR(30) NULL,
    resolution_note VARCHAR(1000) NULL,
    reviewed_by VARCHAR(255) NULL,
    reviewed_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    lock_version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_content_report_document FOREIGN KEY (document_id) REFERENCES documents(id),
    CONSTRAINT fk_content_report_document_version FOREIGN KEY (document_version_id) REFERENCES document_versions(id),
    CONSTRAINT fk_content_report_post FOREIGN KEY (post_id) REFERENCES posts(id),
    CONSTRAINT fk_content_report_post_version FOREIGN KEY (post_version_id) REFERENCES post_versions(id),
    CONSTRAINT fk_content_report_comment FOREIGN KEY (comment_id) REFERENCES document_discussion_comments(id),
    CONSTRAINT fk_content_report_reporter FOREIGN KEY (reporter_id) REFERENCES users(id),
    CONSTRAINT fk_content_report_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

CREATE INDEX idx_content_report_status_created ON content_reports(status, created_at);
CREATE INDEX idx_content_report_target_status ON content_reports(target_type, target_id, status);
CREATE INDEX idx_content_report_reporter_target ON content_reports(reporter_id, target_type, target_id, status);
CREATE INDEX idx_content_report_reason ON content_reports(reason);
