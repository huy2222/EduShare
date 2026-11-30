ALTER TABLE profiles
    ADD COLUMN avatar_object_key VARCHAR(1024) NULL,
    ADD COLUMN avatar_content_type VARCHAR(100) NULL;
