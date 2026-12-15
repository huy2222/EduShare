CREATE TABLE users (id VARCHAR(255) PRIMARY KEY, last_login_at DATETIME(6));
CREATE TABLE posts (id VARCHAR(255) PRIMARY KEY, deleted_at DATETIME(6));
CREATE TABLE post_versions (id VARCHAR(255) PRIMARY KEY);
CREATE TABLE document_versions (id VARCHAR(255) PRIMARY KEY);
CREATE TABLE post_version_documents (
    id VARCHAR(255) PRIMARY KEY, document_version_lock_version BIGINT
);
CREATE TABLE refresh_tokens (
    id BIGINT PRIMARY KEY, token_hash VARCHAR(64) NOT NULL,
    device_name VARCHAR(255), ip_address VARCHAR(45), user_agent TEXT, last_used_at DATETIME(6)
);
CREATE TABLE notifications (
    id VARCHAR(255) PRIMARY KEY, type VARCHAR(40) NOT NULL,
    document_id VARCHAR(255), post_id VARCHAR(255), actor_id VARCHAR(255),
    target_type VARCHAR(30), target_id VARCHAR(255)
);

INSERT INTO users VALUES ('u1', '2026-12-15 10:00:00');
INSERT INTO posts VALUES ('p1', NULL);
INSERT INTO post_versions VALUES ('pv1');
INSERT INTO document_versions VALUES ('dv1'), ('dv2');
INSERT INTO post_version_documents VALUES ('attachment1', 7);
INSERT INTO refresh_tokens VALUES (1, REPEAT('a', 64), 'Browser', '127.0.0.1', 'Browser agent', NOW());
