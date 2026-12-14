CREATE TABLE chat_message_deletions (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    message_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    deleted_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_chat_msg_deletion_msg_user UNIQUE (message_id, user_id),
    CONSTRAINT fk_chat_msg_del_message FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_msg_del_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_chat_msg_deletion_user_msg ON chat_message_deletions(user_id, message_id);
