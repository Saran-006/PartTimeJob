ALTER TABLE assignments
    ADD COLUMN IF NOT EXISTS worker_completed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS recruiter_completed_at TIMESTAMPTZ;

UPDATE assignments
SET worker_completed_at = COALESCE(worker_completed_at, completed_at, confirmed_at),
    recruiter_completed_at = COALESCE(recruiter_completed_at, completed_at, confirmed_at)
WHERE status = 'COMPLETED';

CREATE TABLE IF NOT EXISTS assignment_ratings (
    id TEXT PRIMARY KEY,
    assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    rater_id TEXT NOT NULL,
    ratee_id TEXT NOT NULL,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (rater_id <> ratee_id),
    UNIQUE (assignment_id, rater_id)
);

CREATE INDEX IF NOT EXISTS assignment_ratings_ratee_idx
    ON assignment_ratings (ratee_id, created_at DESC);
