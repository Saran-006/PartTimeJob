CREATE TABLE IF NOT EXISTS user_notifications (
    id TEXT PRIMARY KEY,
    recipient_id TEXT NOT NULL,
    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'NEW_APPLICATION',
            'APPLICATION_WITHDRAWN',
            'SELECTION_PENDING_PAYMENT',
            'SELECTION_CONFIRMED',
            'SELECTION_EXPIRED',
            'APPLICATION_NOT_SELECTED'
        )
    ),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    job_id TEXT NOT NULL,
    request_id TEXT,
    selection_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS user_notifications_recipient_created_idx
    ON user_notifications (recipient_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS user_notifications_unread_idx
    ON user_notifications (recipient_id)
    WHERE read_at IS NULL;
