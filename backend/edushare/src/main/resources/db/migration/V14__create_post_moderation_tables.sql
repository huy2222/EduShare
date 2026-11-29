CREATE TABLE post_moderations (
    id VARCHAR(255) NOT NULL,
    post_id VARCHAR(255) NOT NULL,
    version_id VARCHAR(255) NULL,
    moderator_id VARCHAR(255) NOT NULL,
    action VARCHAR(20) NOT NULL,
    reason VARCHAR(1000) NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_post_moderation_post FOREIGN KEY (post_id) REFERENCES posts(id),
    CONSTRAINT fk_post_moderation_version FOREIGN KEY (version_id) REFERENCES post_versions(id),
    CONSTRAINT fk_post_moderation_moderator FOREIGN KEY (moderator_id) REFERENCES users(id),
    INDEX idx_post_moderation_post (post_id),
    INDEX idx_post_moderation_action_created (action, created_at)
);
