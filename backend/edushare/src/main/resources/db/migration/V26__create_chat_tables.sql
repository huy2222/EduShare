CREATE TABLE conversations (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    pair_key VARCHAR(520) NOT NULL,
    last_message_id VARCHAR(255) NULL,
    last_message_preview VARCHAR(500) NULL,
    last_message_sender_id VARCHAR(255) NULL,
    last_message_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_conversations_pair_key UNIQUE (pair_key)
);

CREATE INDEX idx_conversations_last_message_at ON conversations(last_message_at);

CREATE TABLE conversation_participants (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    conversation_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    request_status VARCHAR(20) NOT NULL DEFAULT 'ACCEPTED',
    unread_count INT NOT NULL DEFAULT 0,
    last_read_message_id VARCHAR(255) NULL,
    last_read_at DATETIME(6) NULL,
    cleared_before DATETIME(6) NULL,
    hidden_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_conversation_participants_pair UNIQUE (conversation_id, user_id),
    CONSTRAINT fk_conv_part_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id),
    CONSTRAINT fk_conv_part_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX idx_conv_part_user_status_hidden ON conversation_participants(user_id, request_status, hidden_at);

CREATE TABLE chat_messages (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    conversation_id VARCHAR(255) NOT NULL,
    sender_id VARCHAR(255) NOT NULL,
    message_type VARCHAR(30) NOT NULL,
    content VARCHAR(2000) NULL,
    attachment_object_key VARCHAR(500) NULL,
    attachment_content_type VARCHAR(100) NULL,
    attachment_file_name VARCHAR(255) NULL,
    shared_document_id VARCHAR(255) NULL,
    shared_quiz_id VARCHAR(255) NULL,
    recalled_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_chat_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id),
    CONSTRAINT fk_chat_messages_sender FOREIGN KEY (sender_id) REFERENCES users(id),
    CONSTRAINT fk_chat_messages_document FOREIGN KEY (shared_document_id) REFERENCES documents(id),
    CONSTRAINT fk_chat_messages_quiz FOREIGN KEY (shared_quiz_id) REFERENCES quizzes(id)
);

CREATE INDEX idx_chat_messages_conv_created ON chat_messages(conversation_id, created_at);
