ALTER TABLE ai_moderation_reports
    ADD COLUMN model_used VARCHAR(100) NULL;

ALTER TABLE ai_moderation_document_results
    ADD COLUMN model_used VARCHAR(100) NULL;
