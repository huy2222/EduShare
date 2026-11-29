-- Backfill every legacy document as version 1.
INSERT INTO document_versions (
    id, document_id, version_number, title, description, subject_id, semester, academic_year,
    document_type, file_url, file_name, file_size, file_type, status, scan_status,
    scan_completed_at, review_submitted_at, preview_status, preview_file_url, preview_error,
    rejection_reason, reviewed_by, reviewed_at, created_at, updated_at, lock_version
)
SELECT MD5(CONCAT('document-version:', d.id)), d.id, 1, d.title, d.description, d.subject_id, d.semester, d.academic_year,
       d.document_type, d.file_url, d.file_name, d.file_size, d.file_type,
       CASE d.status
           WHEN 'APPROVED' THEN 'APPROVED'
           WHEN 'REJECTED' THEN 'REJECTED'
           WHEN 'DELETED' THEN 'HIDDEN'
           ELSE 'PENDING_REVIEW'
       END,
       d.scan_status, d.scan_completed_at, d.review_submitted_at, d.preview_status,
       d.preview_file_url, d.preview_error, NULL, NULL, NULL, d.created_at, d.updated_at, 0
FROM documents d
WHERE NOT EXISTS (SELECT 1 FROM document_versions v WHERE v.document_id = d.id);

UPDATE document_versions v
JOIN (
    SELECT m.document_id, MAX(m.created_at) AS latest_at
    FROM document_moderations m
    WHERE m.action IN ('APPROVED', 'REJECTED')
    GROUP BY m.document_id
) latest ON latest.document_id = v.document_id
JOIN document_moderations m
    ON m.document_id = latest.document_id AND m.created_at = latest.latest_at
SET v.rejection_reason = CASE WHEN m.action = 'REJECTED' THEN m.reason ELSE NULL END,
    v.reviewed_by = m.moderator_id,
    v.reviewed_at = m.created_at
WHERE v.version_number = 1;

UPDATE documents d
JOIN document_versions v ON v.document_id = d.id AND v.version_number = 1
SET d.latest_version_id = v.id,
    d.published_version_id = CASE
        WHEN d.status = 'APPROVED' AND d.scan_status = 'CLEAN' THEN v.id
        ELSE NULL
    END;

ALTER TABLE documents
    ADD CONSTRAINT fk_document_latest_version FOREIGN KEY (latest_version_id) REFERENCES document_versions(id),
    ADD CONSTRAINT fk_document_published_version FOREIGN KEY (published_version_id) REFERENCES document_versions(id);

ALTER TABLE document_moderations
    ADD COLUMN version_id VARCHAR(255) NULL;

UPDATE document_moderations m
JOIN document_versions v ON v.document_id = m.document_id AND v.version_number = 1
SET m.version_id = v.id
WHERE m.version_id IS NULL;

ALTER TABLE document_moderations
    ADD CONSTRAINT fk_document_moderation_version FOREIGN KEY (version_id) REFERENCES document_versions(id),
    ADD INDEX idx_document_moderation_version (version_id);
