CREATE SCHEMA IF NOT EXISTS payment_service;

CREATE TABLE IF NOT EXISTS payment_service.payment (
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
    settlement_report_id TEXT,
    settlement_outcome TEXT
        CHECK (settlement_outcome IN ('FULL_WORKER_PAY', 'HALF_WORKER_PAY', 'NO_WORKER_PAY')),
    settlement_reason TEXT,
    worker_payout_amount BIGINT CHECK (worker_payout_amount >= 0),
    refund_amount BIGINT CHECK (refund_amount >= 0),
    settlement_status TEXT CHECK (settlement_status IN ('SETTLED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_selection_unique_idx
    ON payment_service.payment (selection_id);
CREATE UNIQUE INDEX IF NOT EXISTS payment_settlement_report_unique_idx
    ON payment_service.payment (settlement_report_id)
    WHERE settlement_report_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS payment_provider_reference_unique_idx
    ON payment_service.payment (provider_reference)
    WHERE provider_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS payment_service.payment_transaction (
    id TEXT PRIMARY KEY,
    payment_id TEXT NOT NULL REFERENCES payment_service.payment(id),
    job_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('JOB_PAYMENT', 'WORKER_PAYOUT', 'REFUND', 'ADJUSTMENT')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL CHECK (currency = 'INR'),
    status TEXT NOT NULL CHECK (status IN ('SUCCEEDED', 'FAILED', 'PENDING', 'REFUND_PENDING')),
    provider_event_id TEXT NOT NULL,
    report_id TEXT,
    settlement_outcome TEXT
        CHECK (settlement_outcome IN ('FULL_WORKER_PAY', 'HALF_WORKER_PAY', 'NO_WORKER_PAY')),
    settlement_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (report_id IS NULL AND settlement_outcome IS NULL AND settlement_reason IS NULL)
        OR (
            report_id IS NOT NULL
            AND settlement_outcome IS NOT NULL
            AND settlement_reason IS NOT NULL
            AND type IN ('WORKER_PAYOUT', 'REFUND')
        )
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_provider_event_unique_idx
    ON payment_service.payment_transaction (provider_event_id);
CREATE INDEX IF NOT EXISTS payment_transactions_payment_created_idx
    ON payment_service.payment_transaction (payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_service.payment_webhook_event (
    id TEXT PRIMARY KEY,
    provider_event_id TEXT NOT NULL,
    payment_id TEXT,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_webhook_provider_event_unique_idx
    ON payment_service.payment_webhook_event (provider_event_id);
