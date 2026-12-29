CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS jobs_title_trgm_idx
    ON jobs USING GIN (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS jobs_description_trgm_idx
    ON jobs USING GIN (description gin_trgm_ops);
