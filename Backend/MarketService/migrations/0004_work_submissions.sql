ALTER TABLE assignments
    ADD COLUMN IF NOT EXISTS submission_summary TEXT,
    ADD COLUMN IF NOT EXISTS submission_message TEXT,
    ADD COLUMN IF NOT EXISTS proof_photo_url TEXT,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS submission_status TEXT NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS review_feedback TEXT,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

ALTER TABLE assignments
    DROP CONSTRAINT IF EXISTS assignments_submission_status_check;

ALTER TABLE assignments
    ADD CONSTRAINT assignments_submission_status_check
        CHECK (submission_status IN ('NONE', 'PENDING_REVIEW', 'CHANGES_REQUESTED', 'APPROVED'));
