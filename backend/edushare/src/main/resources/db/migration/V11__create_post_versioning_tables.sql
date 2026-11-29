CREATE TABLE posts (
    id VARCHAR(255) NOT NULL,
    author_id VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'UNPUBLISHED',
    visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC',
    reaction_count BIGINT NOT NULL DEFAULT 0,
    comment_count BIGINT NOT NULL DEFAULT 0,
    share_count BIGINT NOT NULL DEFAULT 0,
    view_count BIGINT NOT NULL DEFAULT 0,
    latest_version_id VARCHAR(255) NULL,
    published_version_id VARCHAR(255) NULL,
    published_at DATETIME(6) NULL,
    deleted_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    lock_version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    CONSTRAINT fk_post_author
        FOREIGN KEY (author_id) REFERENCES users(id),
    CONSTRAINT ck_post_reaction_count CHECK (reaction_count >= 0),
    CONSTRAINT ck_post_comment_count CHECK (comment_count >= 0),
    CONSTRAINT ck_post_share_count CHECK (share_count >= 0),
    CONSTRAINT ck_post_view_count CHECK (view_count >= 0),
    INDEX idx_post_author (author_id),
    INDEX idx_post_status_published_at (status, published_at)
);

CREATE TABLE post_versions (
    id VARCHAR(255) NOT NULL,
    post_id VARCHAR(255) NOT NULL,
    version_number INT NOT NULL,
    content TEXT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    rejection_reason VARCHAR(1000) NULL,
    reviewed_by VARCHAR(255) NULL,
    reviewed_at DATETIME(6) NULL,
    review_submitted_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    lock_version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    CONSTRAINT uk_post_version_number UNIQUE (post_id, version_number),
    CONSTRAINT fk_post_version_post
        FOREIGN KEY (post_id) REFERENCES posts(id),
    CONSTRAINT fk_post_version_reviewer
        FOREIGN KEY (reviewed_by) REFERENCES users(id),
    CONSTRAINT ck_post_version_number CHECK (version_number >= 1),
    INDEX idx_post_version_status_submitted (status, review_submitted_at)
);

ALTER TABLE posts
    ADD CONSTRAINT fk_post_latest_version
        FOREIGN KEY (latest_version_id) REFERENCES post_versions(id),
    ADD CONSTRAINT fk_post_published_version
        FOREIGN KEY (published_version_id) REFERENCES post_versions(id);

CREATE TABLE post_version_images (
    id BIGINT NOT NULL AUTO_INCREMENT,
    post_version_id VARCHAR(255) NOT NULL,
    image_url VARCHAR(1024) NOT NULL,
    display_order INT NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_post_version_image_order
        UNIQUE (post_version_id, display_order),
    CONSTRAINT fk_post_version_image_version
        FOREIGN KEY (post_version_id) REFERENCES post_versions(id),
    CONSTRAINT ck_post_version_image_order CHECK (display_order >= 0)
);

CREATE TABLE post_version_documents (
    id BIGINT NOT NULL AUTO_INCREMENT,
    post_version_id VARCHAR(255) NOT NULL,
    document_id VARCHAR(255) NOT NULL,
    display_order INT NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_post_version_document
        UNIQUE (post_version_id, document_id),
    CONSTRAINT uk_post_version_document_order
        UNIQUE (post_version_id, display_order),
    CONSTRAINT fk_post_version_document_version
        FOREIGN KEY (post_version_id) REFERENCES post_versions(id),
    CONSTRAINT fk_post_version_document_document
        FOREIGN KEY (document_id) REFERENCES documents(id),
    CONSTRAINT ck_post_version_document_order CHECK (display_order >= 0),
    INDEX idx_post_version_document_document (document_id)
);
