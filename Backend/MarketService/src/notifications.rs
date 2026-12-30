use axum::{
    Json,
    extract::{Path, State},
    http::HeaderMap,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, Postgres, Transaction};
use uuid::Uuid;

use crate::{auth, error::ApiError, extract::ApiQuery, state::AppState};

#[derive(Deserialize)]
pub struct NotificationListQuery {
    limit: Option<i64>,
}

#[derive(Serialize)]
pub struct NotificationListResponse {
    items: Vec<Notification>,
    unread_count: i64,
}

#[derive(Serialize)]
pub struct MarkAllReadResponse {
    updated_count: u64,
}

#[derive(Serialize, FromRow)]
pub struct Notification {
    id: String,
    event_type: String,
    title: String,
    message: String,
    job_id: Option<String>,
    request_id: Option<String>,
    selection_id: Option<String>,
    created_at: DateTime<Utc>,
    read_at: Option<DateTime<Utc>>,
}

pub async fn list(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiQuery(query): ApiQuery<NotificationListQuery>,
) -> Result<Json<NotificationListResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let limit = query.limit.unwrap_or(50).clamp(1, 100);
    let items = sqlx::query_as::<_, Notification>(
        "SELECT id, event_type, title, message, job_id, request_id, selection_id, created_at, read_at \
         FROM user_notifications WHERE recipient_id = $1 \
         ORDER BY created_at DESC, id DESC LIMIT $2",
    )
    .bind(&user.id)
    .bind(limit)
    .fetch_all(&state.pool)
    .await
    .map_err(database_error)?;
    let unread_count = sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM user_notifications WHERE recipient_id = $1 AND read_at IS NULL",
    )
    .bind(&user.id)
    .fetch_one(&state.pool)
    .await
    .map_err(database_error)?;
    Ok(Json(NotificationListResponse {
        items,
        unread_count,
    }))
}

pub async fn mark_read(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(notification_id): Path<String>,
) -> Result<Json<Notification>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let notification = sqlx::query_as::<_, Notification>(
        "UPDATE user_notifications SET read_at = COALESCE(read_at, NOW()) \
         WHERE id = $1 AND recipient_id = $2 \
         RETURNING id, event_type, title, message, job_id, request_id, selection_id, created_at, read_at",
    )
    .bind(notification_id)
    .bind(&user.id)
    .fetch_optional(&state.pool)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;
    Ok(Json(notification))
}

pub async fn mark_all_read(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<MarkAllReadResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let result = sqlx::query(
        "UPDATE user_notifications SET read_at = NOW() \
         WHERE recipient_id = $1 AND read_at IS NULL",
    )
    .bind(&user.id)
    .execute(&state.pool)
    .await
    .map_err(database_error)?;
    Ok(Json(MarkAllReadResponse {
        updated_count: result.rows_affected(),
    }))
}

pub async fn create(
    tx: &mut Transaction<'_, Postgres>,
    recipient_id: &str,
    event_type: &str,
    title: &str,
    message: &str,
    job_id: &str,
    request_id: Option<&str>,
    selection_id: Option<&str>,
) -> Result<(), sqlx::Error> {
    let id = format!("ntf_{}", Uuid::new_v4().simple());
    sqlx::query(
        "INSERT INTO user_notifications \
         (id, recipient_id, event_type, title, message, job_id, request_id, selection_id) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    )
    .bind(id)
    .bind(recipient_id)
    .bind(event_type)
    .bind(title)
    .bind(message)
    .bind(job_id)
    .bind(request_id)
    .bind(selection_id)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

fn database_error(error: sqlx::Error) -> ApiError {
    tracing::error!(error = %error, "MarketService notification query failed");
    ApiError::internal()
}
