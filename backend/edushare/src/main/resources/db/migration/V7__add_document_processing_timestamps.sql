ALTER TABLE documents
    ADD COLUMN scan_completed_at DATETIME NULL,
    ADD COLUMN review_submitted_at DATETIME NULL;
