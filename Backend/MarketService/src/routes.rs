use std::collections::BTreeMap;

use axum::{
    Json,
    extract::{Path, State},
    http::HeaderMap,
    response::IntoResponse,
};
use chrono::{DateTime, Duration, SecondsFormat, Utc};
use serde::Serialize;
use serde_json::json;
use sqlx::{FromRow, PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::{
    auth::{self, UserIdentity},
    error::ApiError,
    extract::{ApiJson, ApiQuery},
    models::{
        ActiveJobRole, ActiveJobsQuery, ActiveJobsResponse, AssignmentDetail,
        AssignmentDetailResponse, AssignmentJobSummary, CloseJobRequest, CloseJobResponse,
        ClosedJob, CreateJobRequest, CreateJobRequestMessage, CreateJobResponse, CreatedJob,
        JobDetailResponse, JobHistoryItem, JobHistoryQuery, JobHistoryResponse, JobListQuery,
        JobListResponse, JobRequest, JobRequestResponse, JobRequestsQuery, JobRequestsResponse,
        JobRow, PatchJobRequest, PaymentSucceededEvent, PaymentSucceededResponse, RecruiterSummary,
        RecruitingJobSummary, RequestRow, RequestStatus, SelectWorkerRequest, Selection,
        SelectionResponse, SelectionRow, UpdateJobResponse, UpdatedJob, ViewerState, WorkMode,
        WorkerProfile, WorkingJobSummary, page_limit,
    },
    state::AppState,
};

#[derive(Serialize)]
pub struct HealthResponse {
    status: &'static str,
}

pub async fn health() -> impl IntoResponse {
    Json(HealthResponse { status: "ok" })
}

pub async fn list_jobs(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<JobListQuery>,
) -> Result<Json<JobListResponse>, ApiError> {
    if query.min_pay.is_some_and(|pay| pay < 0)
        || query.max_pay.is_some_and(|pay| pay < 0)
        || matches!((query.min_pay, query.max_pay), (Some(min), Some(max)) if min > max)
    {
        return Err(ApiError::bad_request(
            "Pay filters must be non-negative and min_pay cannot exceed max_pay.",
        ));
    }

    let cursor = parse_cursor(query.cursor.as_deref())?;
    let limit = page_limit(query.limit);
    let search = query.q.as_deref().map(str::trim).filter(|q| !q.is_empty());
    let work_mode = query.work_mode.map(WorkMode::as_db_value);

    let mut rows = sqlx::query_as::<_, JobRow>(
        "SELECT id, recruiter_id, recruiter_display_name, recruiter_avatar_url, \
         recruiter_bio, recruiter_skills, title, description, \
         requirements, skills, duration_value, duration_unit, pay_amount, currency, \
         work_mode, location, request_deadline, expires_at, slots, status, created_at, \
         updated_at, closed_at \
         FROM jobs \
         WHERE status = 'OPEN' AND request_deadline > NOW() AND expires_at > NOW() \
           AND ($1::TEXT IS NULL OR title ILIKE '%' || $1 || '%' OR description ILIKE '%' || $1 || '%') \
           AND ($2::TEXT IS NULL OR work_mode = $2) \
           AND ($3::BIGINT IS NULL OR pay_amount >= $3) \
           AND ($4::BIGINT IS NULL OR pay_amount <= $4) \
           AND ($5::TIMESTAMPTZ IS NULL OR (created_at, id) < ($5, $6)) \
         ORDER BY created_at DESC, id DESC LIMIT $7",
    )
    .bind(search)
    .bind(work_mode)
    .bind(query.min_pay)
    .bind(query.max_pay)
    .bind(cursor.as_ref().map(|(created_at, _)| *created_at))
    .bind(cursor.as_ref().map(|(_, id)| id.as_str()))
    .bind(limit + 1)
    .fetch_all(&state.pool)
    .await
    .map_err(database_error)?;

    let has_more = rows.len() as i64 > limit;
    rows.truncate(limit as usize);
    let next_cursor = if has_more {
        rows.last()
            .map(|job| format_cursor(job.created_at, &job.id))
    } else {
        None
    };

    Ok(Json(JobListResponse {
        items: rows.iter().map(JobRow::summary).collect(),
        next_cursor,
        has_more,
    }))
}

pub async fn create_job(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiJson(request): ApiJson<CreateJobRequest>,
) -> Result<Json<CreateJobResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    auth::require_role(&user, "RECRUITER")?;
    request.validate()?;

    let id = new_id("job");
    let job = sqlx::query_as::<_, CreatedJob>(
        "INSERT INTO jobs (id, recruiter_id, recruiter_display_name, recruiter_avatar_url, \
         recruiter_bio, recruiter_skills, title, description, requirements, skills, duration_value, \
         duration_unit, pay_amount, currency, work_mode, location, request_deadline, \
         expires_at, slots, status) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'INR', $14, $15, $16, $17, 1, 'OPEN') \
         RETURNING id, recruiter_id, title, status, pay_amount, currency, created_at",
    )
    .bind(id)
    .bind(&user.id)
    .bind(&user.display_name)
    .bind(&user.avatar_url)
    .bind(&user.bio)
    .bind(&user.skills)
    .bind(request.title.trim())
    .bind(request.description.trim())
    .bind(request.requirements.trim())
    .bind(&request.skills)
    .bind(request.duration.value)
    .bind(request.duration.unit.as_db_value())
    .bind(request.pay_amount)
    .bind(request.work_mode.as_db_value())
    .bind(normalize_location(request.location))
    .bind(request.request_deadline)
    .bind(request.expires_at)
    .fetch_one(&state.pool)
    .await
    .map_err(database_error)?;

    Ok(Json(CreateJobResponse { job }))
}

pub async fn get_job(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
) -> Result<Json<JobDetailResponse>, ApiError> {
    let job = find_job(&state.pool, &job_id).await?;
    let user = auth::optional_user(&headers, &state)?;
    let viewer = if let Some(user) = user {
        let is_owner = user.id == job.recruiter_id;
        let my_request_status = sqlx::query_scalar::<_, String>(
            "SELECT status FROM job_requests WHERE job_id = $1 AND worker_id = $2 \
             AND status NOT IN ('WITHDRAWN', 'REJECTED') ORDER BY created_at DESC LIMIT 1",
        )
        .bind(&job_id)
        .bind(&user.id)
        .fetch_optional(&state.pool)
        .await
        .map_err(database_error)?;
        let mut allowed_actions = Vec::new();
        if is_owner && job.status == "OPEN" {
            allowed_actions.extend([
                "EDIT".to_owned(),
                "CLOSE".to_owned(),
                "VIEW_REQUESTS".to_owned(),
            ]);
        } else if !is_owner
            && user.role.as_deref() == Some("WORKER")
            && job.status == "OPEN"
            && my_request_status.is_none()
        {
            allowed_actions.push("REQUEST".to_owned());
        }

        Some(ViewerState {
            is_owner,
            my_request_status,
            allowed_actions,
        })
    } else {
        None
    };

    Ok(Json(JobDetailResponse {
        job: job.detail(viewer),
    }))
}

pub async fn update_job(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
    ApiJson(patch): ApiJson<PatchJobRequest>,
) -> Result<Json<UpdateJobResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let job = find_job_for_update(&mut tx, &job_id).await?;
    ensure_owner(&user, &job.recruiter_id)?;
    if job.status != "OPEN" {
        return Err(ApiError::conflict("Only open jobs can be edited."));
    }
    let has_pending_selection = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM selections WHERE job_id = $1 AND status = 'PENDING_PAYMENT')",
    )
    .bind(&job_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(database_error)?;
    if has_pending_selection {
        return Err(ApiError::conflict(
            "This job cannot be edited while a worker selection is awaiting payment.",
        ));
    }
    if patch.title.is_none()
        && patch.description.is_none()
        && patch.requirements.is_none()
        && patch.skills.is_none()
        && patch.duration.is_none()
        && patch.pay_amount.is_none()
        && patch.work_mode.is_none()
        && patch.location.is_none()
        && patch.request_deadline.is_none()
        && patch.expires_at.is_none()
    {
        return Err(ApiError::bad_request(
            "Provide at least one job field to update.",
        ));
    }

    let updated = patch.apply_to(&job);
    updated.validate()?;
    let updated = sqlx::query_as::<_, UpdatedJob>(
        "UPDATE jobs SET title = $3, description = $4, requirements = $5, skills = $6, \
         duration_value = $7, duration_unit = $8, pay_amount = $9, work_mode = $10, \
         location = $11, request_deadline = $12, expires_at = $13, updated_at = NOW() \
         WHERE id = $1 AND recruiter_id = $2 AND status = 'OPEN' \
         RETURNING id, title, description, pay_amount, status, updated_at",
    )
    .bind(&job_id)
    .bind(&user.id)
    .bind(updated.title.trim())
    .bind(updated.description.trim())
    .bind(updated.requirements.trim())
    .bind(updated.skills)
    .bind(updated.duration.value)
    .bind(updated.duration.unit.as_db_value())
    .bind(updated.pay_amount)
    .bind(updated.work_mode.as_db_value())
    .bind(normalize_location(updated.location))
    .bind(updated.request_deadline)
    .bind(updated.expires_at)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(UpdateJobResponse { job: updated }))
}

pub async fn close_job(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
    ApiJson(request): ApiJson<CloseJobRequest>,
) -> Result<Json<CloseJobResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let job = find_job_for_update(&mut tx, &job_id).await?;
    ensure_owner(&user, &job.recruiter_id)?;
    expire_pending_selection(&mut tx, &job_id).await?;
    if job.status != "OPEN" {
        return Err(ApiError::conflict("Only open jobs can be closed."));
    }
    let has_active_assignment = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM assignments WHERE job_id = $1 \
         AND status IN ('CONFIRMED', 'IN_PROGRESS'))",
    )
    .bind(&job_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(database_error)?;
    let has_pending_selection = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM selections WHERE job_id = $1 AND status = 'PENDING_PAYMENT')",
    )
    .bind(&job_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(database_error)?;
    if has_active_assignment || has_pending_selection {
        return Err(ApiError::conflict(
            "This job has a pending payment or active assignment and cannot be closed yet.",
        ));
    }

    let reason = request.reason.unwrap_or_default();
    if reason.chars().count() > 500 {
        return Err(ApiError::validation(BTreeMap::from([(
            "reason".to_owned(),
            "Reason must be 500 characters or fewer.".to_owned(),
        )])));
    }
    let closed = sqlx::query_as::<_, ClosedJob>(
        "UPDATE jobs SET status = 'CANCELLED', closed_at = NOW(), updated_at = NOW() \
         WHERE id = $1 AND recruiter_id = $2 AND status = 'OPEN' \
         RETURNING id, status, closed_at",
    )
    .bind(&job_id)
    .bind(&user.id)
    .fetch_one(&mut *tx)
    .await
    .map_err(database_error)?;
    sqlx::query(
        "INSERT INTO outbox_events (id, event_type, payload) VALUES ($1, 'job.cancelled', $2)",
    )
    .bind(new_id("evt"))
    .bind(json!({ "job_id": job_id, "reason": reason.trim() }))
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(CloseJobResponse { job: closed }))
}

pub async fn create_request(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
    ApiJson(request): ApiJson<CreateJobRequestMessage>,
) -> Result<Json<JobRequestResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    auth::require_role(&user, "WORKER")?;
    request.validate()?;

    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let job = find_job_for_update(&mut tx, &job_id).await?;
    if job.recruiter_id == user.id {
        return Err(ApiError::forbidden());
    }
    if job.status != "OPEN" || job.request_deadline <= Utc::now() || job.expires_at <= Utc::now() {
        return Err(ApiError::conflict(
            "This job is no longer accepting requests.",
        ));
    }

    let id = new_id("req");
    let created = sqlx::query_as::<_, CreatedRequest>(
        "INSERT INTO job_requests (request_id, job_id, worker_id, worker_display_name, \
         worker_avatar_url, worker_bio, worker_skills, status, message) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING', $8) \
         RETURNING request_id AS id, job_id, worker_id, status, message, created_at",
    )
    .bind(id)
    .bind(&job_id)
    .bind(&user.id)
    .bind(&user.display_name)
    .bind(&user.avatar_url)
    .bind(&user.bio)
    .bind(&user.skills)
    .bind(request.message.trim())
    .fetch_one(&mut *tx)
    .await
    .map_err(|error| {
        if is_unique_violation(&error) {
            ApiError::conflict("You already have an active request for this job.")
        } else {
            database_error(error)
        }
    })?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(JobRequestResponse {
        request: created.into(),
    }))
}

pub async fn list_requests(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
    ApiQuery(query): ApiQuery<JobRequestsQuery>,
) -> Result<Json<JobRequestsResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let job = find_job(&state.pool, &job_id).await?;
    ensure_owner(&user, &job.recruiter_id)?;

    let cursor = parse_cursor(query.cursor.as_deref())?;
    let limit = page_limit(query.limit);
    let status = query.status.unwrap_or(RequestStatus::Pending).as_db_value();
    let mut rows = sqlx::query_as::<_, RequestRow>(
        "SELECT request_id, job_id, worker_id, worker_display_name, worker_avatar_url, \
         worker_bio, worker_skills, status, message, created_at FROM job_requests \
         WHERE job_id = $1 AND status = $2 \
           AND ($3::TIMESTAMPTZ IS NULL OR (created_at, request_id) < ($3, $4)) \
         ORDER BY created_at DESC, request_id DESC LIMIT $5",
    )
    .bind(&job_id)
    .bind(status)
    .bind(cursor.as_ref().map(|(created_at, _)| *created_at))
    .bind(cursor.as_ref().map(|(_, id)| id.as_str()))
    .bind(limit + 1)
    .fetch_all(&state.pool)
    .await
    .map_err(database_error)?;

    let has_more = rows.len() as i64 > limit;
    rows.truncate(limit as usize);
    let next_cursor = if has_more {
        rows.last()
            .map(|request| format_cursor(request.created_at, &request.request_id))
    } else {
        None
    };
    Ok(Json(JobRequestsResponse {
        job_id,
        items: rows.iter().map(RequestRow::summary).collect(),
        next_cursor,
    }))
}

pub async fn select_worker(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
    ApiJson(request): ApiJson<SelectWorkerRequest>,
) -> Result<Json<SelectionResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let job = find_job_for_update(&mut tx, &job_id).await?;
    ensure_owner(&user, &job.recruiter_id)?;
    if job.status != "OPEN" || job.request_deadline <= Utc::now() {
        return Err(ApiError::conflict("This job is not accepting selections."));
    }

    expire_pending_selection(&mut tx, &job_id).await?;
    let pending = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM selections WHERE job_id = $1 \
         AND status IN ('PENDING_PAYMENT', 'CONFIRMED'))",
    )
    .bind(&job_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(database_error)?;
    if pending {
        return Err(ApiError::conflict(
            "This job already has a pending or confirmed selection.",
        ));
    }

    let request_row = sqlx::query_as::<_, RequestRow>(
        "SELECT request_id, job_id, worker_id, worker_display_name, worker_avatar_url, \
         worker_bio, worker_skills, status, message, created_at FROM job_requests \
         WHERE request_id = $1 AND job_id = $2 FOR UPDATE",
    )
    .bind(&request.request_id)
    .bind(&job_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;
    if request_row.status != "PENDING" {
        return Err(ApiError::conflict("Only pending requests can be selected."));
    }

    let selection_id = new_id("sel");
    let selection = sqlx::query_as::<_, SelectionRow>(
        "INSERT INTO selections (id, job_id, request_id, worker_id, recruiter_id, status, \
         amount, currency, payment_expires_at) \
         VALUES ($1, $2, $3, $4, $5, 'PENDING_PAYMENT', $6, 'INR', NOW() + INTERVAL '15 minutes') \
         RETURNING id, job_id, request_id, worker_id, recruiter_id, status, amount, currency, payment_expires_at",
    )
    .bind(selection_id)
    .bind(&job_id)
    .bind(&request.request_id)
    .bind(&request_row.worker_id)
    .bind(&user.id)
    .bind(job.pay_amount)
    .fetch_one(&mut *tx)
    .await
    .map_err(|error| {
        if is_unique_violation(&error) {
            ApiError::conflict("A selection is already pending for this job or request.")
        } else {
            database_error(error)
        }
    })?;
    sqlx::query(
        "UPDATE job_requests SET status = 'SELECTED_PENDING_PAYMENT', updated_at = NOW() \
         WHERE request_id = $1",
    )
    .bind(&request.request_id)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(SelectionResponse {
        selection: Selection::from(selection),
    }))
}

pub async fn active_jobs(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiQuery(query): ApiQuery<ActiveJobsQuery>,
) -> Result<axum::response::Response, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let cursor = parse_cursor(query.cursor.as_deref())?;
    let limit = page_limit(query.limit);

    match query.role {
        ActiveJobRole::Working => {
            let mut rows = sqlx::query_as::<_, WorkingRow>(
                "SELECT a.id AS assignment_id, a.created_at, j.id AS job_id, j.title, \
                 j.recruiter_id, j.recruiter_display_name, a.status, j.pay_amount, \
                 j.currency, j.duration_value, j.duration_unit, j.expires_at \
                 FROM assignments a JOIN jobs j ON j.id = a.job_id \
                 WHERE a.worker_id = $1 AND a.status IN ('CONFIRMED', 'IN_PROGRESS') \
                   AND ($2::TIMESTAMPTZ IS NULL OR (a.created_at, a.id) < ($2, $3)) \
                 ORDER BY a.created_at DESC, a.id DESC LIMIT $4",
            )
            .bind(&user.id)
            .bind(cursor.as_ref().map(|(created_at, _)| *created_at))
            .bind(cursor.as_ref().map(|(_, id)| id.as_str()))
            .bind(limit + 1)
            .fetch_all(&state.pool)
            .await
            .map_err(database_error)?;
            let has_more = rows.len() as i64 > limit;
            rows.truncate(limit as usize);
            let next_cursor = if has_more {
                rows.last()
                    .map(|row| format_cursor(row.created_at, &row.assignment_id))
            } else {
                None
            };
            let items = rows
                .into_iter()
                .map(|row| WorkingJobSummary {
                    job_id: row.job_id,
                    title: row.title,
                    recruiter: RecruiterSummary {
                        id: row.recruiter_id,
                        display_name: row.recruiter_display_name,
                    },
                    status: row.status,
                    pay_amount: row.pay_amount,
                    currency: row.currency,
                    duration: crate::models::Duration {
                        value: row.duration_value,
                        unit: duration_unit(&row.duration_unit),
                    },
                    expires_at: row.expires_at,
                })
                .collect();
            Ok(Json(ActiveJobsResponse {
                role: ActiveJobRole::Working,
                items,
                next_cursor,
            })
            .into_response())
        }
        ActiveJobRole::Recruiting => {
            let mut rows = sqlx::query_as::<_, RecruitingRow>(
                "SELECT j.id AS job_id, j.title, j.status, \
                 (SELECT COUNT(*) FROM job_requests r WHERE r.job_id = j.id \
                   AND r.status IN ('PENDING', 'SELECTED_PENDING_PAYMENT')) AS request_count, \
                 j.pay_amount, j.currency, j.expires_at, j.created_at \
                 FROM jobs j WHERE j.recruiter_id = $1 \
                   AND j.status IN ('OPEN', 'FILLED', 'IN_PROGRESS') \
                   AND ($2::TIMESTAMPTZ IS NULL OR (j.created_at, j.id) < ($2, $3)) \
                 ORDER BY j.created_at DESC, j.id DESC LIMIT $4",
            )
            .bind(&user.id)
            .bind(cursor.as_ref().map(|(created_at, _)| *created_at))
            .bind(cursor.as_ref().map(|(_, id)| id.as_str()))
            .bind(limit + 1)
            .fetch_all(&state.pool)
            .await
            .map_err(database_error)?;
            let has_more = rows.len() as i64 > limit;
            rows.truncate(limit as usize);
            let next_cursor = if has_more {
                rows.last()
                    .map(|row| format_cursor(row.created_at, &row.job_id))
            } else {
                None
            };
            let items = rows
                .into_iter()
                .map(|row| RecruitingJobSummary {
                    job_id: row.job_id,
                    title: row.title,
                    status: row.status,
                    request_count: row.request_count,
                    pay_amount: row.pay_amount,
                    currency: row.currency,
                    expires_at: row.expires_at,
                })
                .collect();
            Ok(Json(ActiveJobsResponse {
                role: ActiveJobRole::Recruiting,
                items,
                next_cursor,
            })
            .into_response())
        }
    }
}

pub async fn job_history(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiQuery(query): ApiQuery<JobHistoryQuery>,
) -> Result<Json<JobHistoryResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let role = query.role.as_deref().unwrap_or("ALL");
    if !matches!(role, "ALL" | "WORKER" | "RECRUITER") {
        return Err(ApiError::bad_request(
            "role must be ALL, WORKER, or RECRUITER.",
        ));
    }
    let cursor = parse_cursor(query.cursor.as_deref())?;
    let limit = page_limit(query.limit);
    let mut rows = sqlx::query_as::<_, HistoryRow>(
        "SELECT a.id AS assignment_id, a.created_at, a.job_id, j.title, \
         CASE WHEN a.worker_id = $1 THEN 'WORKER' ELSE 'RECRUITER' END AS role, \
         a.status, a.completed_at, j.pay_amount, j.currency \
         FROM assignments a JOIN jobs j ON j.id = a.job_id \
         WHERE (a.worker_id = $1 OR a.recruiter_id = $1) \
           AND a.status IN ('COMPLETED', 'CANCELLED') \
           AND ($2 = 'ALL' OR ($2 = 'WORKER' AND a.worker_id = $1) OR ($2 = 'RECRUITER' AND a.recruiter_id = $1)) \
           AND ($3::TEXT IS NULL OR a.status = $3) \
           AND ($4::TIMESTAMPTZ IS NULL OR (a.created_at, a.id) < ($4, $5)) \
         ORDER BY a.created_at DESC, a.id DESC LIMIT $6",
    )
    .bind(&user.id)
    .bind(role)
    .bind(query.status.as_deref())
    .bind(cursor.as_ref().map(|(created_at, _)| *created_at))
    .bind(cursor.as_ref().map(|(_, id)| id.as_str()))
    .bind(limit + 1)
    .fetch_all(&state.pool)
    .await
    .map_err(database_error)?;
    let has_more = rows.len() as i64 > limit;
    rows.truncate(limit as usize);
    let next_cursor = if has_more {
        rows.last()
            .map(|row| format_cursor(row.created_at, &row.assignment_id))
    } else {
        None
    };
    Ok(Json(JobHistoryResponse {
        items: rows.into_iter().map(Into::into).collect(),
        next_cursor,
    }))
}

pub async fn assignment_detail(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(assignment_id): Path<String>,
) -> Result<Json<AssignmentDetailResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let row = sqlx::query_as::<_, AssignmentDetailRow>(
        "SELECT a.id, a.job_id, a.worker_id, a.recruiter_id, a.status, a.confirmed_at, \
         a.chat_id, j.title, j.pay_amount, j.currency, \
         CASE WHEN a.recruiter_id = $2 THEN r.worker_id ELSE j.recruiter_id END AS other_id, \
         CASE WHEN a.recruiter_id = $2 THEN r.worker_display_name ELSE j.recruiter_display_name END AS other_display_name, \
         CASE WHEN a.recruiter_id = $2 THEN r.worker_avatar_url ELSE j.recruiter_avatar_url END AS other_avatar_url, \
         CASE WHEN a.recruiter_id = $2 THEN r.worker_bio ELSE j.recruiter_bio END AS other_bio, \
         CASE WHEN a.recruiter_id = $2 THEN r.worker_skills ELSE ARRAY[]::TEXT[] END AS other_skills \
         FROM assignments a JOIN jobs j ON j.id = a.job_id \
         JOIN selections s ON s.id = a.selection_id \
         JOIN job_requests r ON r.request_id = s.request_id \
         WHERE a.id = $1 AND (a.worker_id = $2 OR a.recruiter_id = $2)",
    )
    .bind(&assignment_id)
    .bind(&user.id)
    .fetch_optional(&state.pool)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;

    Ok(Json(AssignmentDetailResponse {
        assignment: AssignmentDetail {
            id: row.id,
            job_id: row.job_id,
            worker_id: row.worker_id,
            recruiter_id: row.recruiter_id,
            status: row.status,
            confirmed_at: row.confirmed_at,
            chat_id: row.chat_id,
            job: AssignmentJobSummary {
                title: row.title,
                pay_amount: row.pay_amount,
                currency: row.currency,
            },
            other_participant: WorkerProfile {
                id: row.other_id,
                display_name: row.other_display_name,
                avatar_url: row.other_avatar_url,
                bio: row.other_bio,
                skills: row.other_skills,
            },
        },
    }))
}

pub async fn payment_succeeded(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiJson(event): ApiJson<PaymentSucceededEvent>,
) -> Result<Json<PaymentSucceededResponse>, ApiError> {
    auth::verify_payment_service(&headers, &state)?;
    if event.event_id.trim().is_empty()
        || event.payment_id.trim().is_empty()
        || event.selection_id.trim().is_empty()
        || event.amount <= 0
        || event.currency != "INR"
        || event.verified_at > Utc::now() + Duration::minutes(5)
    {
        return Err(ApiError::bad_request(
            "The payment event has invalid or inconsistent fields.",
        ));
    }

    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let target_job_id =
        sqlx::query_scalar::<_, String>("SELECT job_id FROM selections WHERE id = $1")
            .bind(&event.selection_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(database_error)?
            .ok_or_else(ApiError::not_found)?;
    let job = find_job_for_update(&mut tx, &target_job_id).await?;
    let selection = sqlx::query_as::<_, LockedSelection>(
        "SELECT id, job_id, request_id, worker_id, recruiter_id, status, amount, currency, \
         payment_expires_at FROM selections WHERE id = $1 FOR UPDATE",
    )
    .bind(&event.selection_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;
    if selection.amount != event.amount || selection.currency != event.currency {
        return Err(ApiError::conflict(
            "Payment amount or currency does not match the selection.",
        ));
    }

    let previous_payment = sqlx::query_scalar::<_, String>(
        "SELECT payment_id FROM processed_payment_events WHERE selection_id = $1 LIMIT 1",
    )
    .bind(&selection.id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?;
    if let Some(previous_payment) = previous_payment {
        if previous_payment != event.payment_id {
            return Err(ApiError::conflict(
                "A different payment has already confirmed this selection.",
            ));
        }
        let assignment_id = assignment_id_for_selection(&mut tx, &selection.id).await?;
        tx.commit().await.map_err(database_error)?;
        return Ok(Json(PaymentSucceededResponse {
            accepted: true,
            assignment_id,
            assignment_status: "CONFIRMED".to_owned(),
        }));
    }
    if selection.status != "PENDING_PAYMENT" {
        return Err(ApiError::conflict(
            "This selection is no longer awaiting payment.",
        ));
    }
    if event.verified_at > selection.payment_expires_at {
        return Err(ApiError::conflict(
            "The payment was verified after the selection expired.",
        ));
    }
    sqlx::query(
        "INSERT INTO processed_payment_events (event_id, payment_id, selection_id) VALUES ($1, $2, $3)",
    )
    .bind(&event.event_id)
    .bind(&event.payment_id)
    .bind(&selection.id)
    .execute(&mut *tx)
    .await
    .map_err(|error| {
        if is_unique_violation(&error) {
            ApiError::conflict("This payment event was already processed.")
        } else {
            database_error(error)
        }
    })?;

    if job.status != "OPEN" {
        return Err(ApiError::conflict(
            "The job is no longer available for assignment.",
        ));
    }
    let confirmed_at = Utc::now();
    let assignment_id = new_id("asgn");
    sqlx::query("UPDATE selections SET status = 'CONFIRMED', updated_at = NOW() WHERE id = $1")
        .bind(&selection.id)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    sqlx::query(
        "UPDATE job_requests SET status = 'ACCEPTED', updated_at = NOW() WHERE request_id = $1",
    )
    .bind(&selection.request_id)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    sqlx::query(
        "UPDATE job_requests SET status = 'REJECTED', updated_at = NOW() \
         WHERE job_id = $1 AND request_id <> $2 AND status = 'PENDING'",
    )
    .bind(&selection.job_id)
    .bind(&selection.request_id)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    sqlx::query("UPDATE jobs SET status = 'FILLED', updated_at = NOW() WHERE id = $1")
        .bind(&selection.job_id)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    sqlx::query(
        "INSERT INTO assignments (id, selection_id, job_id, worker_id, recruiter_id, status, confirmed_at) \
         VALUES ($1, $2, $3, $4, $5, 'CONFIRMED', $6)",
    )
    .bind(&assignment_id)
    .bind(&selection.id)
    .bind(&selection.job_id)
    .bind(&selection.worker_id)
    .bind(&selection.recruiter_id)
    .bind(confirmed_at)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    let outbox_payload = json!({
        "event_id": format!("evt_{assignment_id}"),
        "assignment_id": assignment_id,
        "job_id": selection.job_id,
        "recruiter_id": selection.recruiter_id,
        "worker_id": selection.worker_id,
        "job_expires_at": job.expires_at
    });
    sqlx::query(
        "INSERT INTO outbox_events (id, event_type, payload) VALUES ($1, 'assignment.confirmed', $2)",
    )
    .bind(new_id("evt"))
    .bind(outbox_payload)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(PaymentSucceededResponse {
        accepted: true,
        assignment_id,
        assignment_status: "CONFIRMED".to_owned(),
    }))
}

async fn find_job(pool: &PgPool, job_id: &str) -> Result<JobRow, ApiError> {
    sqlx::query_as::<_, JobRow>(
        "SELECT id, recruiter_id, recruiter_display_name, recruiter_avatar_url, recruiter_bio, \
         recruiter_skills, title, description, requirements, skills, \
         duration_value, duration_unit, pay_amount, currency, work_mode, location, \
         request_deadline, expires_at, slots, status, created_at, updated_at, closed_at \
         FROM jobs WHERE id = $1",
    )
    .bind(job_id)
    .fetch_optional(pool)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)
}

async fn find_job_for_update(
    tx: &mut Transaction<'_, Postgres>,
    job_id: &str,
) -> Result<JobRow, ApiError> {
    sqlx::query_as::<_, JobRow>(
        "SELECT id, recruiter_id, recruiter_display_name, recruiter_avatar_url, recruiter_bio, \
         recruiter_skills, title, description, requirements, skills, \
         duration_value, duration_unit, pay_amount, currency, work_mode, location, \
         request_deadline, expires_at, slots, status, created_at, updated_at, closed_at \
         FROM jobs WHERE id = $1 FOR UPDATE",
    )
    .bind(job_id)
    .fetch_optional(&mut **tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)
}

fn ensure_owner(user: &UserIdentity, recruiter_id: &str) -> Result<(), ApiError> {
    if user.id == recruiter_id {
        Ok(())
    } else {
        Err(ApiError::forbidden())
    }
}

fn normalize_location(location: Option<String>) -> Option<String> {
    location
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
}

fn new_id(prefix: &str) -> String {
    format!("{prefix}_{}", Uuid::new_v4().simple())
}

fn parse_cursor(cursor: Option<&str>) -> Result<Option<(DateTime<Utc>, String)>, ApiError> {
    let Some(cursor) = cursor else {
        return Ok(None);
    };
    let (timestamp, id) = cursor
        .split_once('|')
        .filter(|(_, id)| !id.is_empty())
        .ok_or_else(|| ApiError::bad_request("cursor is invalid."))?;
    let timestamp = DateTime::parse_from_rfc3339(timestamp)
        .map_err(|_| ApiError::bad_request("cursor is invalid."))?
        .with_timezone(&Utc);
    Ok(Some((timestamp, id.to_owned())))
}

fn format_cursor(timestamp: DateTime<Utc>, id: &str) -> String {
    format!(
        "{}|{id}",
        timestamp.to_rfc3339_opts(SecondsFormat::Nanos, true)
    )
}

fn duration_unit(unit: &str) -> crate::models::DurationUnit {
    match unit {
        "DAY" => crate::models::DurationUnit::Day,
        _ => crate::models::DurationUnit::Hour,
    }
}

async fn expire_pending_selection(
    tx: &mut Transaction<'_, Postgres>,
    job_id: &str,
) -> Result<(), ApiError> {
    let expired_request_ids = sqlx::query_scalar::<_, String>(
        "UPDATE selections SET status = 'EXPIRED', updated_at = NOW() \
         WHERE job_id = $1 AND status = 'PENDING_PAYMENT' AND payment_expires_at <= NOW() \
         RETURNING request_id",
    )
    .bind(job_id)
    .fetch_all(&mut **tx)
    .await
    .map_err(database_error)?;
    if !expired_request_ids.is_empty() {
        sqlx::query(
            "UPDATE job_requests SET status = 'PENDING', updated_at = NOW() \
             WHERE status = 'SELECTED_PENDING_PAYMENT' AND request_id = ANY($1)",
        )
        .bind(expired_request_ids)
        .execute(&mut **tx)
        .await
        .map_err(database_error)?;
    }
    Ok(())
}

async fn assignment_id_for_selection(
    tx: &mut Transaction<'_, Postgres>,
    selection_id: &str,
) -> Result<String, ApiError> {
    sqlx::query_scalar::<_, String>("SELECT id FROM assignments WHERE selection_id = $1")
        .bind(selection_id)
        .fetch_optional(&mut **tx)
        .await
        .map_err(database_error)?
        .ok_or_else(ApiError::internal)
}

fn is_unique_violation(error: &sqlx::Error) -> bool {
    error
        .as_database_error()
        .is_some_and(|database_error| database_error.code().as_deref() == Some("23505"))
}

fn database_error(error: sqlx::Error) -> ApiError {
    tracing::error!(error = %error, "MarketService database operation failed");
    ApiError::internal()
}

#[derive(FromRow)]
struct CreatedRequest {
    id: String,
    job_id: String,
    worker_id: String,
    status: String,
    message: String,
    created_at: DateTime<Utc>,
}

impl From<CreatedRequest> for JobRequest {
    fn from(row: CreatedRequest) -> Self {
        Self {
            id: row.id,
            job_id: row.job_id,
            worker_id: row.worker_id,
            status: row.status,
            message: row.message,
            created_at: row.created_at,
        }
    }
}

#[derive(FromRow)]
struct WorkingRow {
    assignment_id: String,
    created_at: DateTime<Utc>,
    job_id: String,
    title: String,
    recruiter_id: String,
    recruiter_display_name: String,
    status: String,
    pay_amount: i64,
    currency: String,
    duration_value: f64,
    duration_unit: String,
    expires_at: DateTime<Utc>,
}

#[derive(FromRow)]
struct RecruitingRow {
    job_id: String,
    title: String,
    status: String,
    request_count: i64,
    pay_amount: i64,
    currency: String,
    expires_at: DateTime<Utc>,
    created_at: DateTime<Utc>,
}

#[derive(FromRow)]
struct HistoryRow {
    assignment_id: String,
    created_at: DateTime<Utc>,
    job_id: String,
    title: String,
    role: String,
    status: String,
    completed_at: Option<DateTime<Utc>>,
    pay_amount: i64,
    currency: String,
}

impl From<HistoryRow> for JobHistoryItem {
    fn from(row: HistoryRow) -> Self {
        Self {
            assignment_id: row.assignment_id,
            job_id: row.job_id,
            title: row.title,
            role: row.role,
            status: row.status,
            completed_at: row.completed_at,
            pay_amount: row.pay_amount,
            currency: row.currency,
        }
    }
}

#[derive(FromRow)]
struct AssignmentDetailRow {
    id: String,
    job_id: String,
    worker_id: String,
    recruiter_id: String,
    status: String,
    confirmed_at: DateTime<Utc>,
    chat_id: Option<String>,
    title: String,
    pay_amount: i64,
    currency: String,
    other_id: String,
    other_display_name: String,
    other_avatar_url: Option<String>,
    other_bio: String,
    other_skills: Vec<String>,
}

#[derive(FromRow)]
struct LockedSelection {
    id: String,
    job_id: String,
    request_id: String,
    worker_id: String,
    recruiter_id: String,
    status: String,
    amount: i64,
    currency: String,
    payment_expires_at: DateTime<Utc>,
}

#[cfg(test)]
mod tests {
    use super::{format_cursor, parse_cursor};
    use chrono::{DateTime, Utc};

    #[test]
    fn pagination_cursor_round_trips_timestamp_and_id() {
        let timestamp = DateTime::parse_from_rfc3339("2026-12-14T08:55:00.123456789Z")
            .expect("timestamp is valid")
            .with_timezone(&Utc);
        let cursor = format_cursor(timestamp, "job_123");

        assert_eq!(
            parse_cursor(Some(&cursor)).expect("cursor parses"),
            Some((timestamp, "job_123".to_owned()))
        );
    }

    #[test]
    fn pagination_cursor_rejects_malformed_values() {
        assert!(parse_cursor(Some("not-a-cursor")).is_err());
        assert!(parse_cursor(Some("not-a-time|job_123")).is_err());
    }
}
