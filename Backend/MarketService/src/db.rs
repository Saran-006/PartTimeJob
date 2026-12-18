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
        let expired_request_ids = sqlx::query_scalar::<_, String>(
            "UPDATE selections SET status = 'EXPIRED', updated_at = NOW() \
             WHERE job_id = $1 AND status = 'PENDING_PAYMENT' AND payment_expires_at <= NOW() \
             RETURNING request_id",
        )
        .bind(&job_id)
        .fetch_all(&mut *tx)
        .await?;
        if !expired_request_ids.is_empty() {
            sqlx::query(
                "UPDATE job_requests SET status = 'PENDING', updated_at = NOW() \
                 WHERE status = 'SELECTED_PENDING_PAYMENT' AND request_id = ANY($1)",
            )
            .bind(expired_request_ids)
            .execute(&mut *tx)
            .await?;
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
