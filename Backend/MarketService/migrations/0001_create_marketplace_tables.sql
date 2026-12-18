CREATE TABLE jobs (
    id TEXT PRIMARY KEY,
    recruiter_id TEXT NOT NULL,
    recruiter_display_name TEXT NOT NULL,
    recruiter_avatar_url TEXT,
    recruiter_bio TEXT NOT NULL DEFAULT '',
    recruiter_skills TEXT[] NOT NULL DEFAULT '{}',
    title VARCHAR(120) NOT NULL,
    description TEXT NOT NULL,
    requirements TEXT NOT NULL,
    skills TEXT[] NOT NULL DEFAULT '{}',
    duration_value DOUBLE PRECISION NOT NULL CHECK (duration_value > 0),
    duration_unit TEXT NOT NULL CHECK (duration_unit IN ('HOUR', 'DAY')),
    pay_amount BIGINT NOT NULL CHECK (pay_amount > 0),
    currency TEXT NOT NULL CHECK (currency = 'INR'),
    work_mode TEXT NOT NULL CHECK (work_mode IN ('REMOTE', 'ON_SITE')),
    location TEXT,
    request_deadline TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    slots INTEGER NOT NULL DEFAULT 1 CHECK (slots = 1),
    status TEXT NOT NULL CHECK (status IN ('DRAFT', 'OPEN', 'FILLED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'EXPIRED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    CHECK (request_deadline < expires_at),
    CHECK (work_mode <> 'ON_SITE' OR (location IS NOT NULL AND length(trim(location)) > 0))
);

CREATE INDEX jobs_open_created_idx ON jobs (created_at DESC, id DESC) WHERE status = 'OPEN';
CREATE INDEX jobs_recruiter_status_idx ON jobs (recruiter_id, status, created_at DESC);
CREATE INDEX jobs_skills_idx ON jobs USING GIN (skills);

CREATE TABLE job_requests (
    request_id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL REFERENCES jobs(id),
    worker_id TEXT NOT NULL,
    worker_display_name TEXT NOT NULL,
    worker_avatar_url TEXT,
    worker_bio TEXT NOT NULL DEFAULT '',
    worker_skills TEXT[] NOT NULL DEFAULT '{}',
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'WITHDRAWN', 'REJECTED', 'SELECTED_PENDING_PAYMENT', 'ACCEPTED')),
    message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX one_active_request_per_worker
    ON job_requests (job_id, worker_id)
    WHERE status IN ('PENDING', 'SELECTED_PENDING_PAYMENT', 'ACCEPTED');
CREATE INDEX job_requests_job_status_created_idx
    ON job_requests (job_id, status, created_at DESC, request_id DESC);
CREATE INDEX job_requests_worker_status_idx ON job_requests (worker_id, status);

CREATE TABLE selections (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL REFERENCES jobs(id),
    request_id TEXT NOT NULL REFERENCES job_requests(request_id),
    worker_id TEXT NOT NULL,
    recruiter_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL CHECK (currency = 'INR'),
    payment_expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX one_active_selection_per_job
    ON selections (job_id)
    WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED');
CREATE UNIQUE INDEX one_active_selection_per_request
    ON selections (request_id)
    WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED');

CREATE TABLE assignments (
    id TEXT PRIMARY KEY,
    selection_id TEXT NOT NULL UNIQUE REFERENCES selections(id),
    job_id TEXT NOT NULL REFERENCES jobs(id),
    worker_id TEXT NOT NULL,
    recruiter_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    confirmed_at TIMESTAMPTZ NOT NULL,
    chat_id TEXT,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX assignments_worker_status_idx ON assignments (worker_id, status, created_at DESC);
CREATE INDEX assignments_recruiter_status_idx ON assignments (recruiter_id, status, created_at DESC);

CREATE TABLE processed_payment_events (
    event_id TEXT PRIMARY KEY,
    payment_id TEXT NOT NULL,
    selection_id TEXT NOT NULL REFERENCES selections(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE outbox_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ
);

CREATE INDEX outbox_unpublished_idx ON outbox_events (created_at) WHERE published_at IS NULL;
