ALTER TABLE nextools ADD COLUMN use_count BIGINT NOT NULL DEFAULT 0;
CREATE INDEX idx_nextools_use_count ON nextools (use_count);
