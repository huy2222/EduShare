ALTER TABLE post_version_images
    MODIFY id VARCHAR(255) NOT NULL;

ALTER TABLE post_version_documents
    MODIFY id VARCHAR(255) NOT NULL;

ALTER TABLE post_version_documents
    ADD COLUMN created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6);

CREATE TABLE post_image_uploads (
    id VARCHAR(255) NOT NULL,
    owner_id VARCHAR(255) NOT NULL,
    object_key VARCHAR(1000) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(100) NULL,
    expires_at DATETIME(6) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'READY',
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_post_image_upload_owner FOREIGN KEY (owner_id) REFERENCES users(id),
    INDEX idx_post_image_upload_owner_status (owner_id, status),
    INDEX idx_post_image_upload_expires (expires_at)
);
