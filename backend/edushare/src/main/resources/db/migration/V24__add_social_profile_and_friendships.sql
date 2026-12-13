ALTER TABLE profiles
    ADD COLUMN cover_object_key VARCHAR(1024) NULL,
    ADD COLUMN cover_content_type VARCHAR(100) NULL,
    ADD COLUMN cohort VARCHAR(50) NULL,
    ADD COLUMN show_email_public BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN show_phone_public BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN message_permission VARCHAR(20) NOT NULL DEFAULT 'EVERYONE';

CREATE TABLE friendships (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    requester_id VARCHAR(255) NOT NULL,
    addressee_id VARCHAR(255) NOT NULL,
    pair_key VARCHAR(512) NOT NULL,
    status VARCHAR(20) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    accepted_at DATETIME(6) NULL,
    CONSTRAINT uk_friendships_pair_key UNIQUE (pair_key),
    CONSTRAINT fk_friendships_requester FOREIGN KEY (requester_id) REFERENCES users(id),
    CONSTRAINT fk_friendships_addressee FOREIGN KEY (addressee_id) REFERENCES users(id)
);

CREATE INDEX idx_friendships_requester_status ON friendships(requester_id, status);
CREATE INDEX idx_friendships_addressee_status ON friendships(addressee_id, status);

CREATE TABLE user_blocks (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    blocker_id VARCHAR(255) NOT NULL,
    blocked_id VARCHAR(255) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_user_blocks_pair UNIQUE (blocker_id, blocked_id),
    CONSTRAINT fk_user_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users(id),
    CONSTRAINT fk_user_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users(id)
);

CREATE INDEX idx_user_blocks_blocker ON user_blocks(blocker_id);
CREATE INDEX idx_user_blocks_blocked ON user_blocks(blocked_id);

ALTER TABLE notifications
    ADD COLUMN actor_id VARCHAR(255) NULL,
    ADD COLUMN target_type VARCHAR(30) NULL,
    ADD COLUMN target_id VARCHAR(255) NULL,
    ADD CONSTRAINT fk_notification_actor FOREIGN KEY (actor_id) REFERENCES users(id);
