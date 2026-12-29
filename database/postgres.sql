-- Consolidated development migration for PartTimeJobs.
-- Production should use separate auth_db, market_db, chat_db, and payment_db databases.

CREATE SCHEMA IF NOT EXISTS auth_service;
CREATE SCHEMA IF NOT EXISTS market_service;
CREATE SCHEMA IF NOT EXISTS chat_service;
CREATE SCHEMA IF NOT EXISTS payment_service;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE auth_service.user (
    id TEXT PRIMARY KEY,
    display_name VARCHAR(100) NOT NULL,
    email VARCHAR(320) NOT NULL,
    password_hash TEXT NOT NULL,
    phone VARCHAR(30),
    avatar_url TEXT,
    bio VARCHAR(300) NOT NULL DEFAULT '',
    headline VARCHAR(150),
    location VARCHAR(150),
    education VARCHAR(200),
    institution VARCHAR(200),
    experience VARCHAR(500),
    skills TEXT[] NOT NULL DEFAULT '{}',
    profile_complete BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'LOCKED', 'DELETED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX auth_users_email_unique_idx
    ON auth_service.user (lower(email));
CREATE INDEX auth_users_skills_gin_idx
    ON auth_service.user USING GIN (skills);
CREATE INDEX auth_users_display_name_trgm_idx
    ON auth_service.user USING GIN (lower(display_name) gin_trgm_ops);

CREATE TABLE market_service.jobs (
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
    status TEXT NOT NULL
        CHECK (status IN ('DRAFT', 'OPEN', 'FILLED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'EXPIRED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    CHECK (request_deadline < expires_at),
    CHECK (work_mode <> 'ON_SITE' OR (location IS NOT NULL AND length(trim(location)) > 0))
);

CREATE INDEX market_jobs_open_created_idx
    ON market_service.jobs (created_at DESC, id DESC) WHERE status = 'OPEN';
CREATE INDEX market_jobs_recruiter_status_idx
    ON market_service.jobs (recruiter_id, status, created_at DESC);
CREATE INDEX market_jobs_skills_gin_idx
    ON market_service.jobs USING GIN (skills);
CREATE INDEX market_jobs_title_trgm_idx
    ON market_service.jobs USING GIN (title gin_trgm_ops);
CREATE INDEX market_jobs_description_trgm_idx
    ON market_service.jobs USING GIN (description gin_trgm_ops);

CREATE TABLE market_service.job_requests (
    request_id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL REFERENCES market_service.jobs(id),
    worker_id TEXT NOT NULL,
    worker_display_name TEXT NOT NULL,
    worker_avatar_url TEXT,
    worker_bio TEXT NOT NULL DEFAULT '',
    worker_skills TEXT[] NOT NULL DEFAULT '{}',
    status TEXT NOT NULL
        CHECK (status IN ('PENDING', 'WITHDRAWN', 'REJECTED', 'SELECTED_PENDING_PAYMENT', 'ACCEPTED')),
    message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX market_one_active_request_per_worker
    ON market_service.job_requests (job_id, worker_id)
    WHERE status IN ('PENDING', 'SELECTED_PENDING_PAYMENT', 'ACCEPTED');
CREATE INDEX market_requests_job_status_idx
    ON market_service.job_requests (job_id, status, created_at DESC, request_id DESC);

CREATE TABLE market_service.selections (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL REFERENCES market_service.jobs(id),
    request_id TEXT NOT NULL REFERENCES market_service.job_requests(request_id),
    worker_id TEXT NOT NULL,
    recruiter_id TEXT NOT NULL,
    status TEXT NOT NULL
        CHECK (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL CHECK (currency = 'INR'),
    payment_expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX market_one_active_selection_per_job
    ON market_service.selections (job_id)
    WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED');
CREATE UNIQUE INDEX market_one_active_selection_per_request
    ON market_service.selections (request_id)
    WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED');

CREATE TABLE market_service.assignments (
    id TEXT PRIMARY KEY,
    selection_id TEXT NOT NULL UNIQUE REFERENCES market_service.selections(id),
    job_id TEXT NOT NULL REFERENCES market_service.jobs(id),
    worker_id TEXT NOT NULL,
    recruiter_id TEXT NOT NULL,
    status TEXT NOT NULL
        CHECK (status IN ('CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    confirmed_at TIMESTAMPTZ NOT NULL,
    worker_completed_at TIMESTAMPTZ,
    recruiter_completed_at TIMESTAMPTZ,
    chat_id TEXT,
    completed_at TIMESTAMPTZ,
    submission_summary TEXT,
    submission_message TEXT,
    proof_photo_url TEXT,
    submitted_at TIMESTAMPTZ,
    submission_status TEXT NOT NULL DEFAULT 'NONE'
        CHECK (submission_status IN ('NONE', 'PENDING_REVIEW', 'CHANGES_REQUESTED', 'APPROVED')),
    review_feedback TEXT,
    reviewed_at TIMESTAMPTZ,
    active_report_id TEXT,
    last_report_id TEXT,
    has_been_reported BOOLEAN NOT NULL DEFAULT FALSE,
    report_outcome TEXT
        CHECK (report_outcome IS NULL OR report_outcome IN ('FULL_WORKER_PAY', 'HALF_WORKER_PAY', 'NO_WORKER_PAY')),
    report_resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX market_assignments_worker_status_idx
    ON market_service.assignments (worker_id, status, created_at DESC);
CREATE INDEX market_assignments_recruiter_status_idx
    ON market_service.assignments (recruiter_id, status, created_at DESC);

CREATE TABLE market_service.assignment_ratings (
    id TEXT PRIMARY KEY,
    assignment_id TEXT NOT NULL REFERENCES market_service.assignments(id) ON DELETE CASCADE,
    rater_id TEXT NOT NULL,
    ratee_id TEXT NOT NULL,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (rater_id <> ratee_id),
    UNIQUE (assignment_id, rater_id)
);

CREATE INDEX assignment_ratings_ratee_idx
    ON market_service.assignment_ratings (ratee_id, created_at DESC);

CREATE TABLE market_service.processed_payment_events (
    event_id TEXT PRIMARY KEY,
    payment_id TEXT NOT NULL,
    selection_id TEXT NOT NULL REFERENCES market_service.selections(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE market_service.outbox_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ
);

CREATE INDEX market_outbox_unpublished_idx
    ON market_service.outbox_events (created_at)
    WHERE published_at IS NULL;

CREATE TABLE chat_service.chat (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    user_one_id TEXT NOT NULL,
    user_two_id TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (user_one_id <> user_two_id)
);

CREATE UNIQUE INDEX chat_job_users_unique_idx
    ON chat_service.chat (
        job_id,
        LEAST(user_one_id, user_two_id),
        GREATEST(user_one_id, user_two_id)
    );

CREATE TABLE chat_service.message (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chat_service.chat(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL,
    text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 5000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX chat_messages_history_idx
    ON chat_service.message (chat_id, created_at DESC, id DESC);

CREATE TABLE chat_service.chat_read (
    chat_id TEXT NOT NULL REFERENCES chat_service.chat(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    last_read_message_id TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE payment_service.payment (
    id TEXT PRIMARY KEY,
    selection_id TEXT NOT NULL,
    job_id TEXT NOT NULL,
    request_id TEXT NOT NULL,
    payer_id TEXT NOT NULL,
    payee_id TEXT NOT NULL,
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL CHECK (currency = 'INR'),
    status TEXT NOT NULL
        CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUND_PENDING', 'REFUNDED', 'EXPIRED')),
    provider TEXT NOT NULL,
    provider_reference TEXT,
    checkout_url TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX payment_selection_unique_idx
    ON payment_service.payment (selection_id);
CREATE UNIQUE INDEX payment_provider_reference_unique_idx
    ON payment_service.payment (provider_reference)
    WHERE provider_reference IS NOT NULL;

CREATE TABLE payment_service.payment_transaction (
    id TEXT PRIMARY KEY,
    payment_id TEXT NOT NULL REFERENCES payment_service.payment(id),
    job_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('JOB_PAYMENT', 'REFUND', 'ADJUSTMENT')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL CHECK (currency = 'INR'),
    status TEXT NOT NULL
        CHECK (status IN ('SUCCEEDED', 'FAILED', 'PENDING', 'REFUND_PENDING')),
    provider_event_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX payment_provider_event_unique_idx
    ON payment_service.payment_transaction (provider_event_id);
CREATE INDEX payment_transactions_payment_created_idx
    ON payment_service.payment_transaction (payment_id, created_at DESC);

CREATE TABLE payment_service.payment_webhook_event (
    id TEXT PRIMARY KEY,
    provider_event_id TEXT NOT NULL,
    payment_id TEXT,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX payment_webhook_provider_event_unique_idx
    ON payment_service.payment_webhook_event (provider_event_id);
