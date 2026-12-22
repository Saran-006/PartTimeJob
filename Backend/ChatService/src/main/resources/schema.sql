CREATE SCHEMA IF NOT EXISTS chat_service;

CREATE TABLE IF NOT EXISTS chat_service.chat (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    user_one_id TEXT NOT NULL,
    user_two_id TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (user_one_id <> user_two_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS chat_job_users_unique_idx
    ON chat_service.chat (
        job_id,
        LEAST(user_one_id, user_two_id),
        GREATEST(user_one_id, user_two_id)
    );

CREATE TABLE IF NOT EXISTS chat_service.message (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chat_service.chat(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL,
    text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 5000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS chat_messages_history_idx
    ON chat_service.message (chat_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS chat_service.chat_read (
    chat_id TEXT NOT NULL REFERENCES chat_service.chat(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    last_read_message_id TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE IF NOT EXISTS chat_service.report (
    id TEXT PRIMARY KEY,
    assignment_id VARCHAR(255) NOT NULL,
    selection_id VARCHAR(255) NOT NULL,
    reporter_id VARCHAR(255) NOT NULL,
    worker_id VARCHAR(255) NOT NULL,
    recruiter_id VARCHAR(255) NOT NULL,
    type VARCHAR(64) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(32) NOT NULL,
    evidence_snapshot TEXT NOT NULL,
    decision_outcome VARCHAR(40),
    decision_reason TEXT,
    payment_id VARCHAR(255),
    worker_payout_amount NUMERIC(18, 2),
    refund_amount NUMERIC(18, 2),
    settlement_status VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS report_assignment_idx ON chat_service.report (assignment_id);
CREATE INDEX IF NOT EXISTS report_reporter_idx ON chat_service.report (reporter_id, created_at);
CREATE INDEX IF NOT EXISTS report_status_idx ON chat_service.report (status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS report_one_active_per_assignment_idx
    ON chat_service.report (assignment_id) WHERE status <> 'RESOLVED';

CREATE TABLE IF NOT EXISTS chat_service.report_message (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES chat_service.report(id) ON DELETE CASCADE,
    sender_id VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS report_message_history_idx
    ON chat_service.report_message (report_id, created_at);

CREATE TABLE IF NOT EXISTS chat_service.report_event (
    id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES chat_service.report(id) ON DELETE CASCADE,
    actor_id VARCHAR(255) NOT NULL,
    event VARCHAR(64) NOT NULL,
    details TEXT,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS report_event_history_idx
    ON chat_service.report_event (report_id, created_at);
