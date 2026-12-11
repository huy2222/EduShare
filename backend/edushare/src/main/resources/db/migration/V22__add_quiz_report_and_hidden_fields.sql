ALTER TABLE quizzes
    ADD COLUMN hidden_at DATETIME(6) NULL,
    ADD COLUMN hidden_reason VARCHAR(1000) NULL,
    ADD COLUMN hidden_by VARCHAR(255) NULL,
    ADD CONSTRAINT fk_quiz_hidden_by FOREIGN KEY (hidden_by) REFERENCES users(id);

ALTER TABLE content_reports
    ADD COLUMN quiz_id VARCHAR(255) NULL,
    ADD CONSTRAINT fk_content_report_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id);

CREATE INDEX idx_content_report_quiz ON content_reports(quiz_id);
