ALTER TABLE assignments
    ADD COLUMN IF NOT EXISTS active_report_id TEXT,
    ADD COLUMN IF NOT EXISTS last_report_id TEXT,
    ADD COLUMN IF NOT EXISTS has_been_reported BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS report_outcome TEXT,
    ADD COLUMN IF NOT EXISTS report_resolved_at TIMESTAMPTZ;

ALTER TABLE assignments
    DROP CONSTRAINT IF EXISTS assignments_report_outcome_check;

ALTER TABLE assignments
    ADD CONSTRAINT assignments_report_outcome_check
        CHECK (
            report_outcome IS NULL
            OR report_outcome IN ('FULL_WORKER_PAY', 'HALF_WORKER_PAY', 'NO_WORKER_PAY')
        );

CREATE INDEX IF NOT EXISTS assignments_active_report_idx
    ON assignments (active_report_id)
    WHERE active_report_id IS NOT NULL;
