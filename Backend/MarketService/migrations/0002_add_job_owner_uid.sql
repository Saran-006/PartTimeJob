ALTER TABLE jobs ADD COLUMN IF NOT EXISTS uid TEXT NOT NULL DEFAULT '';

UPDATE jobs
SET uid = recruiter_id
WHERE uid IS NULL OR length(trim(uid)) = 0;

CREATE OR REPLACE FUNCTION set_job_owner_uid()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.uid IS NULL OR length(trim(NEW.uid)) = 0 THEN
        NEW.uid := NEW.recruiter_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS jobs_set_owner_uid ON jobs;
CREATE TRIGGER jobs_set_owner_uid
BEFORE INSERT ON jobs
FOR EACH ROW
EXECUTE FUNCTION set_job_owner_uid();

ALTER TABLE jobs ALTER COLUMN uid DROP DEFAULT;

CREATE INDEX IF NOT EXISTS jobs_owner_active_idx
    ON jobs (uid, status, created_at DESC);
