ALTER TABLE posts
    ADD COLUMN save_count BIGINT NOT NULL DEFAULT 0;

CREATE TABLE post_reactions (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    post_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_post_reactions_post_user UNIQUE (post_id, user_id),
    CONSTRAINT fk_post_reactions_post FOREIGN KEY (post_id) REFERENCES posts(id),
    CONSTRAINT fk_post_reactions_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_post_reactions_post ON post_reactions(post_id);

CREATE TABLE post_saves (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    post_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_post_saves_post_user UNIQUE (post_id, user_id),
    CONSTRAINT fk_post_saves_post FOREIGN KEY (post_id) REFERENCES posts(id),
    CONSTRAINT fk_post_saves_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_post_saves_user_created ON post_saves(user_id, created_at);

CREATE TABLE post_comments (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    post_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    parent_id VARCHAR(255) NULL,
    depth INT NOT NULL DEFAULT 0,
    content VARCHAR(2000) NOT NULL,
    hidden BOOLEAN NOT NULL DEFAULT FALSE,
    hidden_at DATETIME(6) NULL,
    hidden_reason VARCHAR(1000) NULL,
    hidden_by VARCHAR(255) NULL,
    deleted_at DATETIME(6) NULL,
    lock_version BIGINT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_post_comments_post FOREIGN KEY (post_id) REFERENCES posts(id),
    CONSTRAINT fk_post_comments_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_post_comments_parent FOREIGN KEY (parent_id) REFERENCES post_comments(id),
    CONSTRAINT fk_post_comments_hidden_by FOREIGN KEY (hidden_by) REFERENCES users(id)
);

CREATE INDEX idx_post_comments_post_parent_created ON post_comments(post_id, parent_id, created_at);
CREATE INDEX idx_post_comments_parent ON post_comments(parent_id);

CREATE TABLE post_comment_likes (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    comment_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_post_comment_likes_pair UNIQUE (comment_id, user_id),
    CONSTRAINT fk_post_comment_likes_comment FOREIGN KEY (comment_id) REFERENCES post_comments(id),
    CONSTRAINT fk_post_comment_likes_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_post_comment_likes_comment ON post_comment_likes(comment_id);

ALTER TABLE content_reports
    ADD COLUMN post_comment_id VARCHAR(255) NULL,
    ADD CONSTRAINT fk_content_report_post_comment FOREIGN KEY (post_comment_id) REFERENCES post_comments(id);
