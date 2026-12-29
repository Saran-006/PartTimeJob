WITH duplicate_active_assignments AS (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY worker_id
               ORDER BY confirmed_at DESC, id DESC
           ) AS assignment_rank
    FROM assignments
    WHERE status IN ('CONFIRMED', 'IN_PROGRESS')
)
UPDATE assignments
SET status = 'CANCELLED'
WHERE id IN (
    SELECT id
    FROM duplicate_active_assignments
    WHERE assignment_rank > 1
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_assignment_per_worker
    ON assignments (worker_id)
    WHERE status IN ('CONFIRMED', 'IN_PROGRESS');
