use sqlx::PgPool;

pub async fn run_migrations(pool: &PgPool) -> Result<(), sqlx::migrate::MigrateError> {
    sqlx::migrate!("./migrations").run(pool).await
}

pub async fn expire_stale_records(pool: &PgPool) -> Result<(), sqlx::Error> {
    let mut tx = pool.begin().await?;

    let job_ids = sqlx::query_scalar::<_, String>(
        "SELECT id FROM jobs WHERE id IN ( \
           SELECT job_id FROM selections WHERE status = 'PENDING_PAYMENT' AND payment_expires_at <= NOW() \
           UNION SELECT id FROM jobs WHERE status = 'OPEN' AND expires_at <= NOW() \
         ) ORDER BY id FOR UPDATE",
    )
    .fetch_all(&mut *tx)
    .await?;

    for job_id in job_ids {
        let expired_selections = sqlx::query_as::<_, (String, String, String, String)>(
            "UPDATE selections SET status = 'EXPIRED', updated_at = NOW() \
             WHERE job_id = $1 AND status = 'PENDING_PAYMENT' AND payment_expires_at <= NOW() \
             RETURNING request_id, worker_id, recruiter_id, id",
        )
        .bind(&job_id)
        .fetch_all(&mut *tx)
        .await?;
        if !expired_selections.is_empty() {
            let expired_request_ids = expired_selections
                .iter()
                .map(|(request_id, _, _, _)| request_id.clone())
                .collect::<Vec<_>>();
            sqlx::query(
                "UPDATE job_requests SET status = 'PENDING', updated_at = NOW() \
                 WHERE status = 'SELECTED_PENDING_PAYMENT' AND request_id = ANY($1)",
            )
            .bind(expired_request_ids)
            .execute(&mut *tx)
            .await?;
            for (request_id, worker_id, recruiter_id, selection_id) in expired_selections {
                crate::notifications::create(
                    &mut tx,
                    &worker_id,
                    "SELECTION_EXPIRED",
                    "Selection payment window expired",
                    "The payment window expired. Check your applications for the latest status.",
                    &job_id,
                    Some(&request_id),
                    Some(&selection_id),
                )
                .await?;
                crate::notifications::create(
                    &mut tx,
                    &recruiter_id,
                    "SELECTION_EXPIRED",
                    "Selection payment window expired",
                    "The payment window expired. You can select an applicant again if the job is open.",
                    &job_id,
                    Some(&request_id),
                    Some(&selection_id),
                )
                .await?;
            }
        }
        sqlx::query(
            "UPDATE jobs SET status = 'EXPIRED', updated_at = NOW() \
             WHERE id = $1 AND status = 'OPEN' AND expires_at <= NOW()",
        )
        .bind(&job_id)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await
}
