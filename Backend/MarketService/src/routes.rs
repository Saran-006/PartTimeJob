use std::collections::BTreeMap;

use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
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
        ActiveJobRole, ActiveJobsQuery, ActiveJobsResponse, ApplicationItem, ApplicationsResponse,
        AssignmentCompletionResponse, AssignmentDetail, AssignmentDetailResponse,
        AssignmentJobSummary, AssignmentReportContextResponse, AssignmentReportUpdateResponse,
        CloseJobRequest, CloseJobResponse, ClosedJob, CreateJobRequest, CreateJobRequestMessage,
        CreateJobResponse, CreatedJob, JobDetailResponse, JobHistoryItem, JobHistoryQuery,
        JobHistoryResponse, JobListQuery, JobListResponse, JobRequest, JobRequestResponse,
        JobRequestsQuery, JobRequestsResponse, JobRow, MyAssignment, MyAssignmentsResponse,
        OpenAssignmentReportRequest, PatchJobRequest, PaymentSucceededEvent,
        PaymentSucceededResponse, PendingSelectionResponse, RecruiterSummary, RecruitingJobSummary,
        ReportSettlementOutcome, RequestRow, RequestStatus, ResolveAssignmentReportRequest,
        ReviewWorkSubmissionRequest, SelectWorkerRequest, Selection, SelectionResponse,
        SelectionRow, SubmitAssignmentRatingRequest, SubmitWorkSubmissionRequest,
        UpdateJobResponse, UpdatedJob, UserRatingSummary, ViewerState, WithdrawApplicationResponse,
        WorkMode, WorkSubmission, WorkSubmissionDecision, WorkSubmissionResponse,
        WorkSubmissionReviewResponse, WorkSubmissionsResponse, WorkerProfile, WorkingJobSummary,
        page_limit,
    },
    state::AppState,
};

#[derive(Serialize)]
pub struct HealthResponse {
    status: &'static str,
}

pub async fn health(State(state): State<AppState>) -> impl IntoResponse {
    match sqlx::query("SELECT 1").execute(&state.pool).await {
        Ok(_) => (StatusCode::OK, Json(HealthResponse { status: "ok" })),
        Err(error) => {
            tracing::warn!(error = %error, "Database readiness check failed");
            (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(HealthResponse {
                    status: "unavailable",
                }),
            )
        }
    }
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
    request.validate()?;

    let id = new_id("job");
    let job = sqlx::query_as::<_, CreatedJob>(
        "INSERT INTO jobs (id, uid, recruiter_id, recruiter_display_name, recruiter_avatar_url, \
         recruiter_bio, recruiter_skills, title, description, requirements, skills, duration_value, \
         duration_unit, pay_amount, currency, work_mode, location, request_deadline, \
         expires_at, slots, status) \
         VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'INR', $14, $15, $16, $17, 1, 'OPEN') \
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
        } else if !is_owner && job.status == "OPEN" && my_request_status.is_none() {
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
    crate::notifications::create(
        &mut tx,
        &job.recruiter_id,
        "NEW_APPLICATION",
        "New application",
        &format!("{} applied for \"{}\".", user.display_name, job.title),
        &job_id,
        Some(&created.id),
        None,
    )
    .await
    .map_err(database_error)?;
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
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let job = find_job_for_update(&mut tx, &job_id).await?;
    ensure_owner(&user, &job.recruiter_id)?;
    expire_pending_selection(&mut tx, &job_id).await?;

    let cursor = parse_cursor(query.cursor.as_deref())?;
    let limit = page_limit(query.limit);
    let status = query.status.unwrap_or(RequestStatus::Pending).as_db_value();
    let mut rows = sqlx::query_as::<_, RequestRow>(
        "SELECT request_id, job_id, worker_id, worker_display_name, worker_avatar_url, \
         worker_bio, worker_skills, status, message, created_at FROM job_requests \
         WHERE job_id = $1 AND (($2 = 'PENDING' AND status IN ('PENDING', 'SELECTED_PENDING_PAYMENT')) \
           OR status = $2) \
           AND ($3::TIMESTAMPTZ IS NULL OR (created_at, request_id) < ($3, $4)) \
         ORDER BY created_at DESC, request_id DESC LIMIT $5",
    )
    .bind(&job_id)
    .bind(status)
    .bind(cursor.as_ref().map(|(created_at, _)| *created_at))
    .bind(cursor.as_ref().map(|(_, id)| id.as_str()))
    .bind(limit + 1)
    .fetch_all(&mut *tx)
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
    tx.commit().await.map_err(database_error)?;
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
    if job.expires_at <= Utc::now() + Duration::minutes(31) {
        return Err(ApiError::conflict(
            "This job does not have enough time remaining to complete payment.",
        ));
    }

    expire_pending_selection(&mut tx, &job_id).await?;
    let existing_selection = sqlx::query_as::<_, SelectionRow>(
        "SELECT id, job_id, request_id, worker_id, recruiter_id, status, amount, currency, \
         payment_expires_at FROM selections WHERE job_id = $1 AND request_id = $2 \
         AND status = 'PENDING_PAYMENT'",
    )
    .bind(&job_id)
    .bind(&request.request_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?;
    if let Some(selection) = existing_selection {
        tx.commit().await.map_err(database_error)?;
        return Ok(Json(SelectionResponse {
            selection: Selection::from(selection),
        }));
    }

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

    let already_working = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM assignments WHERE worker_id = $1 \
         AND status IN ('CONFIRMED', 'IN_PROGRESS'))",
    )
    .bind(&request_row.worker_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(database_error)?;
    if already_working {
        return Err(ApiError::conflict(
            "This applicant is already working on another active job.",
        ));
    }

    let selection_id = new_id("sel");
    let selection = sqlx::query_as::<_, SelectionRow>(
        "INSERT INTO selections (id, job_id, request_id, worker_id, recruiter_id, status, \
         amount, currency, payment_expires_at) \
         VALUES ($1, $2, $3, $4, $5, 'PENDING_PAYMENT', $6, 'INR', \
         LEAST(NOW() + INTERVAL '60 minutes', $7)) \
         RETURNING id, job_id, request_id, worker_id, recruiter_id, status, amount, currency, payment_expires_at",
    )
    .bind(selection_id)
    .bind(&job_id)
    .bind(&request.request_id)
    .bind(&request_row.worker_id)
    .bind(&user.id)
    .bind(job.pay_amount)
    .bind(job.expires_at)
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
    crate::notifications::create(
        &mut tx,
        &request_row.worker_id,
        "SELECTION_PENDING_PAYMENT",
        "You have been selected",
        &format!(
            "You were selected for \"{}\". The recruiter is completing payment.",
            job.title
        ),
        &job_id,
        Some(&request_row.request_id),
        Some(&selection.id),
    )
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(SelectionResponse {
        selection: Selection::from(selection),
    }))
}

pub async fn pending_selection(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
) -> Result<Json<PendingSelectionResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let job = find_job_for_update(&mut tx, &job_id).await?;
    ensure_owner(&user, &job.recruiter_id)?;
    expire_pending_selection(&mut tx, &job_id).await?;

    let selection = sqlx::query_as::<_, SelectionRow>(
        "SELECT id, job_id, request_id, worker_id, recruiter_id, status, amount, currency, \
         payment_expires_at FROM selections WHERE job_id = $1 AND status = 'PENDING_PAYMENT'",
    )
    .bind(&job_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .map(Selection::from);
    tx.commit().await.map_err(database_error)?;

    Ok(Json(PendingSelectionResponse { selection }))
}

pub async fn discard_pending_selection(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(job_id): Path<String>,
) -> Result<Json<PendingSelectionResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let job = find_job_for_update(&mut tx, &job_id).await?;
    ensure_owner(&user, &job.recruiter_id)?;
    expire_pending_selection(&mut tx, &job_id).await?;

    let selection = sqlx::query_as::<_, SelectionRow>(
        "SELECT id, job_id, request_id, worker_id, recruiter_id, status, amount, currency, \
         payment_expires_at FROM selections WHERE job_id = $1 AND status = 'PENDING_PAYMENT' \
         FOR UPDATE",
    )
    .bind(&job_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?;

    let Some(selection) = selection else {
        let confirmed = sqlx::query_scalar::<_, bool>(
            "SELECT EXISTS(SELECT 1 FROM selections WHERE job_id = $1 AND status = 'CONFIRMED')",
        )
        .bind(&job_id)
        .fetch_one(&mut *tx)
        .await
        .map_err(database_error)?;
        if confirmed {
            return Err(ApiError::conflict(
                "A confirmed selection cannot be discarded.",
            ));
        }
        tx.commit().await.map_err(database_error)?;
        return Ok(Json(PendingSelectionResponse { selection: None }));
    };

    if selection.payment_expires_at > Utc::now() + Duration::minutes(31) {
        return Err(ApiError::conflict(
            "This selection still has time to complete checkout.",
        ));
    }

    sqlx::query(
        "UPDATE selections SET status = 'CANCELLED', updated_at = NOW() \
         WHERE id = $1 AND status = 'PENDING_PAYMENT'",
    )
    .bind(&selection.id)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;

    let reset_request = sqlx::query(
        "UPDATE job_requests SET status = 'PENDING', updated_at = NOW() \
         WHERE request_id = $1 AND job_id = $2 AND status = 'SELECTED_PENDING_PAYMENT'",
    )
    .bind(&selection.request_id)
    .bind(&job_id)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    if reset_request.rows_affected() != 1 {
        return Err(ApiError::conflict(
            "The selected application is no longer waiting for payment.",
        ));
    }

    tx.commit().await.map_err(database_error)?;
    Ok(Json(PendingSelectionResponse { selection: None }))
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
                "SELECT a.id AS assignment_id, a.created_at, a.confirmed_at, j.id AS job_id, j.title, \
                j.recruiter_id, j.recruiter_display_name, a.status, j.pay_amount, \
                 j.currency, j.duration_value, j.duration_unit, j.expires_at, a.chat_id, \
                 a.active_report_id, \
                 a.submission_status, a.review_feedback, a.submitted_at \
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
                    assignment_id: row.assignment_id,
                    job_id: row.job_id,
                    chat_id: row.chat_id,
                    active_report_id: row.active_report_id,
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
                    start_time: row.confirmed_at,
                    expires_at: row.expires_at,
                    submission_status: row.submission_status,
                    review_feedback: row.review_feedback,
                    submitted_at: row.submitted_at,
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
                 FROM jobs j WHERE j.uid = $1 \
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
        "SELECT a.id AS assignment_id, a.created_at, a.confirmed_at AS start_time, \
         CASE WHEN a.worker_id = $1 THEN a.worker_id ELSE a.recruiter_id END AS uid, \
         a.job_id, j.title, \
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

pub async fn my_applications(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiQuery(query): ApiQuery<JobHistoryQuery>,
) -> Result<Json<ApplicationsResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let cursor = parse_cursor(query.cursor.as_deref())?;
    let limit = page_limit(query.limit);

    let mut rows = sqlx::query_as::<_, ApplicationRow>(
        "SELECT r.request_id, r.job_id, j.title, r.status, r.message, r.created_at, r.updated_at, \
         j.recruiter_id, j.recruiter_display_name, j.recruiter_avatar_url, j.pay_amount, j.currency \
         FROM job_requests r JOIN jobs j ON j.id = r.job_id \
         WHERE r.worker_id = $1 \
           AND ($2::TIMESTAMPTZ IS NULL OR (r.created_at, r.request_id) < ($2, $3)) \
         ORDER BY r.created_at DESC, r.request_id DESC LIMIT $4",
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
            .map(|row| format_cursor(row.created_at, &row.request_id))
    } else {
        None
    };

    Ok(Json(ApplicationsResponse {
        items: rows.into_iter().map(ApplicationItem::from).collect(),
        next_cursor,
    }))
}

pub async fn withdraw_application(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path((job_id, request_id)): Path<(String, String)>,
) -> Result<Json<WithdrawApplicationResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;

    let request_row = sqlx::query_as::<_, (String, String, String, String)>(
        "SELECT r.worker_id, r.status, j.recruiter_id, j.title \
         FROM job_requests r JOIN jobs j ON j.id = r.job_id \
         WHERE r.request_id = $1 AND r.job_id = $2 FOR UPDATE OF r",
    )
    .bind(&request_id)
    .bind(&job_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;
    let (worker_id, status, recruiter_id, job_title) = request_row;
    if worker_id != user.id {
        return Err(ApiError::forbidden());
    }
    if status != "PENDING" {
        return Err(ApiError::conflict(
            "A selection awaiting payment cannot be withdrawn.",
        ));
    }

    sqlx::query(
        "UPDATE job_requests SET status = 'WITHDRAWN', updated_at = NOW() \
         WHERE request_id = $1 AND job_id = $2",
    )
    .bind(&request_id)
    .bind(&job_id)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;

    crate::notifications::create(
        &mut tx,
        &recruiter_id,
        "APPLICATION_WITHDRAWN",
        "Application withdrawn",
        &format!("{} withdrew from \"{}\".", user.display_name, job_title),
        &job_id,
        Some(&request_id),
        None,
    )
    .await
    .map_err(database_error)?;

    sqlx::query(
        "UPDATE selections SET status = 'CANCELLED', updated_at = NOW() \
         WHERE request_id = $1 AND job_id = $2 AND status = 'PENDING_PAYMENT'",
    )
    .bind(&request_id)
    .bind(&job_id)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;

    tx.commit().await.map_err(database_error)?;
    Ok(Json(WithdrawApplicationResponse {
        request_id,
        status: "WITHDRAWN".to_owned(),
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

pub async fn my_assignments(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<MyAssignmentsResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let items = sqlx::query_as::<_, MyAssignment>(
        "SELECT a.id AS assignment_id, a.job_id, j.title, a.status, \
         CASE WHEN a.worker_id = $1 THEN a.recruiter_id ELSE a.worker_id END AS other_user_id, \
         CASE WHEN a.worker_id = $1 THEN j.recruiter_display_name ELSE r.worker_display_name END AS other_display_name, \
         CASE WHEN a.worker_id = $1 THEN a.worker_completed_at ELSE a.recruiter_completed_at END AS my_completed_at, \
         CASE WHEN a.worker_id = $1 THEN a.recruiter_completed_at ELSE a.worker_completed_at END AS other_completed_at, \
         a.completed_at, rating.rating AS my_rating, a.submission_status, a.review_feedback, \
         a.submitted_at, CASE WHEN a.worker_id = $1 THEN 'WORKER' ELSE 'RECRUITER' END AS participant_role, \
         a.chat_id, a.active_report_id, a.has_been_reported, a.confirmed_at + ((j.duration_value * \
         CASE WHEN j.duration_unit = 'DAY' THEN 24 ELSE 1 END + 3) * INTERVAL '1 hour') AS chat_expires_at \
         FROM assignments a JOIN jobs j ON j.id = a.job_id \
         JOIN selections s ON s.id = a.selection_id \
         JOIN job_requests r ON r.request_id = s.request_id \
         LEFT JOIN assignment_ratings rating ON rating.assignment_id = a.id AND rating.rater_id = $1 \
         WHERE a.worker_id = $1 OR a.recruiter_id = $1 \
         ORDER BY a.created_at DESC, a.id DESC",
    )
    .bind(&user.id)
    .fetch_all(&state.pool)
    .await
    .map_err(database_error)?;

    Ok(Json(MyAssignmentsResponse { items }))
}

pub async fn my_work_submissions(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<WorkSubmissionsResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let items = sqlx::query_as::<_, WorkSubmission>(
        "SELECT a.id AS assignment_id, a.job_id, j.title AS job_title, a.worker_id, \
         r.worker_display_name, a.status AS assignment_status, a.submission_status, \
         a.submission_summary, a.submission_message, a.proof_photo_url, a.submitted_at, \
         a.review_feedback, a.reviewed_at \
         FROM assignments a JOIN jobs j ON j.id = a.job_id \
         JOIN selections s ON s.id = a.selection_id \
         JOIN job_requests r ON r.request_id = s.request_id \
         WHERE a.recruiter_id = $1 AND a.submission_status <> 'NONE' \
         ORDER BY a.submitted_at DESC, a.id DESC",
    )
    .bind(&user.id)
    .fetch_all(&state.pool)
    .await
    .map_err(database_error)?;
    Ok(Json(WorkSubmissionsResponse { items }))
}

pub async fn submit_work_submission(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(assignment_id): Path<String>,
    ApiJson(request): ApiJson<SubmitWorkSubmissionRequest>,
) -> Result<Json<WorkSubmissionResponse>, ApiError> {
    let summary = request.summary.trim();
    if summary.is_empty() || summary.chars().count() > 2_000 {
        return Err(ApiError::bad_request(
            "Work summary must contain 1 to 2,000 characters.",
        ));
    }
    let message = request
        .message
        .map(|message| message.trim().to_owned())
        .filter(|message| !message.is_empty());
    if message
        .as_ref()
        .is_some_and(|message| message.chars().count() > 1_000)
    {
        return Err(ApiError::bad_request(
            "Message must be 1,000 characters or fewer.",
        ));
    }
    let supported_image_type = [
        "data:image/jpeg;base64,",
        "data:image/png;base64,",
        "data:image/webp;base64,",
        "data:image/gif;base64,",
    ]
    .iter()
    .any(|prefix| request.proof_photo_url.starts_with(prefix));
    if request.proof_photo_url.len() > 1_500_000 || !supported_image_type {
        return Err(ApiError::bad_request(
            "Attach a valid image smaller than 1 MB.",
        ));
    }

    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let assignment = sqlx::query_as::<_, SubmissionAssignmentRow>(
        "SELECT a.id, a.status, a.submission_status, a.confirmed_at, a.active_report_id, \
         j.duration_value, j.duration_unit FROM assignments a JOIN jobs j ON j.id = a.job_id \
         WHERE a.id = $1 AND a.worker_id = $2 FOR UPDATE OF a",
    )
    .bind(&assignment_id)
    .bind(&user.id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;

    if !matches!(assignment.status.as_str(), "CONFIRMED" | "IN_PROGRESS") {
        return Err(ApiError::conflict(
            "Only active work can receive a submission.",
        ));
    }
    if assignment.active_report_id.is_some() {
        return Err(ApiError::conflict(
            "Work submissions are paused while this assignment report is reviewed.",
        ));
    }
    let minimum_work_seconds = match assignment.duration_unit.as_str() {
        "HOUR" => assignment.duration_value * 1_800.0,
        "DAY" => assignment.duration_value * 43_200.0,
        _ => return Err(ApiError::internal()),
    };
    if !minimum_work_seconds.is_finite()
        || minimum_work_seconds <= 0.0
        || minimum_work_seconds.ceil() > i64::MAX as f64
    {
        return Err(ApiError::internal());
    }
    let earliest_submission = assignment
        .confirmed_at
        .checked_add_signed(Duration::seconds(minimum_work_seconds.ceil() as i64))
        .ok_or_else(ApiError::internal)?;
    if Utc::now() < earliest_submission {
        return Err(ApiError::conflict(
            "At least half of the estimated work time must pass before submission.",
        ));
    }
    if matches!(
        assignment.submission_status.as_str(),
        "PENDING_REVIEW" | "APPROVED"
    ) {
        return Err(ApiError::conflict(
            "This submission is already awaiting review or approved.",
        ));
    }

    let submitted_at = Utc::now();
    sqlx::query(
        "UPDATE assignments SET status = 'IN_PROGRESS', submission_status = 'PENDING_REVIEW', \
         submission_summary = $2, submission_message = $3, proof_photo_url = $4, \
         submitted_at = $5, worker_completed_at = $5, review_feedback = NULL, reviewed_at = NULL \
         WHERE id = $1",
    )
    .bind(&assignment.id)
    .bind(summary)
    .bind(message)
    .bind(&request.proof_photo_url)
    .bind(submitted_at)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(WorkSubmissionResponse {
        assignment_id: assignment.id,
        submission_status: "PENDING_REVIEW".to_owned(),
        submitted_at,
    }))
}

pub async fn review_work_submission(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(assignment_id): Path<String>,
    ApiJson(request): ApiJson<ReviewWorkSubmissionRequest>,
) -> Result<Json<WorkSubmissionReviewResponse>, ApiError> {
    request.validate()?;
    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let assignment = sqlx::query_as::<_, ReviewAssignmentRow>(
        "SELECT id, job_id, status, submission_status, active_report_id \
         FROM assignments WHERE id = $1 AND recruiter_id = $2 FOR UPDATE",
    )
    .bind(&assignment_id)
    .bind(&user.id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;

    if assignment.submission_status != "PENDING_REVIEW" {
        return Err(ApiError::conflict(
            "Only pending work submissions can be reviewed.",
        ));
    }
    if assignment.active_report_id.is_some() {
        return Err(ApiError::conflict(
            "Work submissions are paused while this assignment report is reviewed.",
        ));
    }

    let feedback = request
        .feedback
        .as_deref()
        .map(str::trim)
        .filter(|feedback| !feedback.is_empty())
        .map(str::to_owned);

    let (assignment_status, submission_status) = match request.decision {
        WorkSubmissionDecision::Approve => {
            sqlx::query(
                "UPDATE assignments SET status = 'COMPLETED', submission_status = 'APPROVED', \
                 review_feedback = $2, reviewed_at = NOW(), \
                 worker_completed_at = COALESCE(worker_completed_at, submitted_at), \
                 recruiter_completed_at = NOW(), completed_at = NOW() WHERE id = $1",
            )
            .bind(&assignment.id)
            .bind(&feedback)
            .execute(&mut *tx)
            .await
            .map_err(database_error)?;
            sqlx::query(
                "UPDATE jobs SET status = 'COMPLETED', closed_at = COALESCE(closed_at, NOW()), \
                 updated_at = NOW() WHERE id = $1 AND status IN ('FILLED', 'IN_PROGRESS')",
            )
            .bind(&assignment.job_id)
            .execute(&mut *tx)
            .await
            .map_err(database_error)?;
            ("COMPLETED", "APPROVED")
        }
        WorkSubmissionDecision::RequestChanges => {
            sqlx::query(
                "UPDATE assignments SET submission_status = 'CHANGES_REQUESTED', \
                 review_feedback = $2, reviewed_at = NOW(), worker_completed_at = NULL \
                 WHERE id = $1",
            )
            .bind(&assignment.id)
            .bind(&feedback)
            .execute(&mut *tx)
            .await
            .map_err(database_error)?;
            (assignment.status.as_str(), "CHANGES_REQUESTED")
        }
    };

    tx.commit().await.map_err(database_error)?;
    Ok(Json(WorkSubmissionReviewResponse {
        assignment_id: assignment.id,
        assignment_status: assignment_status.to_owned(),
        submission_status: submission_status.to_owned(),
        review_feedback: feedback,
    }))
}

pub async fn complete_assignment(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(assignment_id): Path<String>,
) -> Result<Json<AssignmentCompletionResponse>, ApiError> {
    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let mut assignment = sqlx::query_as::<_, CompletionAssignmentRow>(
        "SELECT id, job_id, worker_id, status, worker_completed_at, \
         recruiter_completed_at, completed_at, submission_status, active_report_id FROM assignments \
         WHERE id = $1 AND (worker_id = $2 OR recruiter_id = $2) FOR UPDATE",
    )
    .bind(&assignment_id)
    .bind(&user.id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;

    if !matches!(
        assignment.status.as_str(),
        "CONFIRMED" | "IN_PROGRESS" | "COMPLETED"
    ) {
        return Err(ApiError::conflict(
            "Only active work can be marked complete.",
        ));
    }

    if matches!(
        assignment.submission_status.as_str(),
        "PENDING_REVIEW" | "CHANGES_REQUESTED"
    ) {
        return Err(ApiError::conflict(
            "Resolve the work submission review before confirming completion.",
        ));
    }
    if assignment.active_report_id.is_some() {
        return Err(ApiError::conflict(
            "Resolve the active report before confirming completion.",
        ));
    }

    if assignment.worker_id == user.id {
        assignment.worker_completed_at =
            Some(assignment.worker_completed_at.unwrap_or_else(Utc::now));
    } else {
        assignment.recruiter_completed_at =
            Some(assignment.recruiter_completed_at.unwrap_or_else(Utc::now));
    }

    if assignment.worker_completed_at.is_some() && assignment.recruiter_completed_at.is_some() {
        assignment.status = "COMPLETED".to_owned();
        assignment.completed_at = Some(assignment.completed_at.unwrap_or_else(Utc::now));
        sqlx::query(
            "UPDATE assignments SET status = 'COMPLETED', worker_completed_at = $2, \
             recruiter_completed_at = $3, completed_at = $4 WHERE id = $1",
        )
        .bind(&assignment.id)
        .bind(assignment.worker_completed_at)
        .bind(assignment.recruiter_completed_at)
        .bind(assignment.completed_at)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
        sqlx::query(
            "UPDATE jobs SET status = 'COMPLETED', closed_at = COALESCE(closed_at, NOW()), \
             updated_at = NOW() WHERE id = $1 AND status IN ('FILLED', 'IN_PROGRESS')",
        )
        .bind(&assignment.job_id)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    } else {
        sqlx::query(
            "UPDATE assignments SET worker_completed_at = $2, recruiter_completed_at = $3 \
             WHERE id = $1",
        )
        .bind(&assignment.id)
        .bind(assignment.worker_completed_at)
        .bind(assignment.recruiter_completed_at)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    }

    tx.commit().await.map_err(database_error)?;
    let is_worker = assignment.worker_id == user.id;
    Ok(Json(AssignmentCompletionResponse {
        assignment_id: assignment.id,
        status: assignment.status,
        my_completed_at: if is_worker {
            assignment.worker_completed_at
        } else {
            assignment.recruiter_completed_at
        },
        other_completed_at: if is_worker {
            assignment.recruiter_completed_at
        } else {
            assignment.worker_completed_at
        },
        completed_at: assignment.completed_at,
    }))
}

pub async fn submit_assignment_rating(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(assignment_id): Path<String>,
    ApiJson(request): ApiJson<SubmitAssignmentRatingRequest>,
) -> Result<Json<UserRatingSummary>, ApiError> {
    request.validate()?;

    let user = auth::required_user(&headers, &state)?;
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let assignment = sqlx::query_as::<_, RatingAssignmentRow>(
        "SELECT worker_id, recruiter_id, status, has_been_reported FROM assignments \
         WHERE id = $1 AND (worker_id = $2 OR recruiter_id = $2) FOR UPDATE",
    )
    .bind(&assignment_id)
    .bind(&user.id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;

    if assignment.status != "COMPLETED" {
        return Err(ApiError::conflict(
            "Both participants must confirm completion before rating this work.",
        ));
    }
    if assignment.has_been_reported {
        return Err(ApiError::conflict(
            "Assignments handled through a report cannot be rated.",
        ));
    }
    let ratee_id = if assignment.worker_id == user.id {
        assignment.recruiter_id
    } else {
        assignment.worker_id
    };

    sqlx::query(
        "INSERT INTO assignment_ratings (id, assignment_id, rater_id, ratee_id, rating) \
         VALUES ($1, $2, $3, $4, $5) \
         ON CONFLICT (assignment_id, rater_id) DO UPDATE \
         SET rating = EXCLUDED.rating, updated_at = NOW()",
    )
    .bind(new_id("rating"))
    .bind(&assignment_id)
    .bind(&user.id)
    .bind(&ratee_id)
    .bind(request.rating)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;

    let (average, count) = sqlx::query_as::<_, (f64, i64)>(
        "SELECT COALESCE(AVG(rating)::DOUBLE PRECISION, 0.0), COUNT(*) \
         FROM assignment_ratings WHERE ratee_id = $1",
    )
    .bind(&ratee_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(UserRatingSummary {
        user_id: ratee_id,
        average,
        count,
    }))
}

pub async fn user_rating(
    State(state): State<AppState>,
    Path(user_id): Path<String>,
) -> Result<Json<UserRatingSummary>, ApiError> {
    let (average, count) = sqlx::query_as::<_, (f64, i64)>(
        "SELECT COALESCE(AVG(rating)::DOUBLE PRECISION, 0.0), COUNT(*) \
         FROM assignment_ratings WHERE ratee_id = $1",
    )
    .bind(&user_id)
    .fetch_one(&state.pool)
    .await
    .map_err(database_error)?;

    Ok(Json(UserRatingSummary {
        user_id,
        average,
        count,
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
    sqlx::query("SELECT pg_advisory_xact_lock(hashtext($1))")
        .bind(&selection.worker_id)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    let already_working = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM assignments WHERE worker_id = $1 \
         AND status IN ('CONFIRMED', 'IN_PROGRESS'))",
    )
    .bind(&selection.worker_id)
    .fetch_one(&mut *tx)
    .await
    .map_err(database_error)?;
    if already_working {
        return Err(ApiError::conflict(
            "This worker is already assigned to an active job.",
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
    let rejected_applicants = sqlx::query_as::<_, (String, String)>(
        "UPDATE job_requests SET status = 'REJECTED', updated_at = NOW() \
         WHERE job_id = $1 AND request_id <> $2 AND status = 'PENDING' \
         RETURNING worker_id, request_id",
    )
    .bind(&selection.job_id)
    .bind(&selection.request_id)
    .fetch_all(&mut *tx)
    .await
    .map_err(database_error)?;
    crate::notifications::create(
        &mut tx,
        &selection.recruiter_id,
        "SELECTION_CONFIRMED",
        "Payment confirmed",
        &format!(
            "Payment is confirmed for \"{}\". The assignment is ready.",
            job.title
        ),
        &selection.job_id,
        Some(&selection.request_id),
        Some(&selection.id),
    )
    .await
    .map_err(database_error)?;
    crate::notifications::create(
        &mut tx,
        &selection.worker_id,
        "SELECTION_CONFIRMED",
        "Your selection is confirmed",
        &format!("Your assignment for \"{}\" is ready.", job.title),
        &selection.job_id,
        Some(&selection.request_id),
        Some(&selection.id),
    )
    .await
    .map_err(database_error)?;
    for (worker_id, request_id) in rejected_applicants {
        crate::notifications::create(
            &mut tx,
            &worker_id,
            "APPLICATION_NOT_SELECTED",
            "Application update",
            &format!("Another applicant was selected for \"{}\".", job.title),
            &selection.job_id,
            Some(&request_id),
            None,
        )
        .await
        .map_err(database_error)?;
    }
    sqlx::query("UPDATE jobs SET status = 'FILLED', updated_at = NOW() WHERE id = $1")
        .bind(&selection.job_id)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    let chat_expires_at =
        calculate_chat_expires_at(confirmed_at.clone(), job.duration_value, &job.duration_unit)?;
    let chat_id = crate::chat_client::create_chat(
        &state.chat_client,
        &state.config,
        &selection.job_id,
        &selection.recruiter_id,
        &selection.worker_id,
        chat_expires_at.clone(),
    )
    .await?;
    sqlx::query(
        "INSERT INTO assignments (id, selection_id, job_id, worker_id, recruiter_id, status, confirmed_at, chat_id) \
         VALUES ($1, $2, $3, $4, $5, 'CONFIRMED', $6, $7)",
    )
    .bind(&assignment_id)
    .bind(&selection.id)
    .bind(&selection.job_id)
    .bind(&selection.worker_id)
    .bind(&selection.recruiter_id)
    .bind(confirmed_at)
    .bind(&chat_id)
    .execute(&mut *tx)
    .await
    .map_err(|error| {
        if is_unique_violation(&error) {
            ApiError::conflict("This worker is already assigned to an active job.")
        } else {
            database_error(error)
        }
    })?;
    let outbox_payload = json!({
        "event_id": format!("evt_{assignment_id}"),
        "assignment_id": assignment_id,
        "job_id": selection.job_id,
        "recruiter_id": selection.recruiter_id,
        "worker_id": selection.worker_id,
        "chat_id": chat_id,
        "chat_expires_at": chat_expires_at,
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

pub async fn payment_selection(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(selection_id): Path<String>,
) -> Result<Json<SelectionResponse>, ApiError> {
    auth::verify_payment_service(&headers, &state)?;
    let selection = sqlx::query_as::<_, SelectionRow>(
        "SELECT id, job_id, request_id, worker_id, recruiter_id, status, amount, currency, \
         payment_expires_at FROM selections WHERE id = $1",
    )
    .bind(selection_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;

    Ok(Json(SelectionResponse {
        selection: Selection::from(selection),
    }))
}

pub async fn assignment_report_context(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(assignment_id): Path<String>,
) -> Result<Json<AssignmentReportContextResponse>, ApiError> {
    auth::verify_chat_service(&headers, &state)?;
    let row = sqlx::query_as::<_, AssignmentReportContextRow>(
        "SELECT a.id AS assignment_id, a.selection_id, a.job_id, a.worker_id, \
         a.recruiter_id, a.status AS assignment_status, a.submission_status, \
         a.submitted_at, a.confirmed_at, a.chat_id, a.submission_summary, \
         a.proof_photo_url, j.duration_value, j.duration_unit \
         FROM assignments a JOIN jobs j ON j.id = a.job_id WHERE a.id = $1",
    )
    .bind(assignment_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;
    let chat_id = row.chat_id.ok_or_else(ApiError::internal)?;
    let chat_expires_at =
        calculate_chat_expires_at(row.confirmed_at, row.duration_value, &row.duration_unit)?;

    Ok(Json(AssignmentReportContextResponse {
        assignment_id: row.assignment_id,
        selection_id: row.selection_id,
        job_id: row.job_id,
        worker_id: row.worker_id,
        recruiter_id: row.recruiter_id,
        assignment_status: row.assignment_status,
        submission_status: row.submission_status,
        submitted_at: row.submitted_at,
        confirmed_at: row.confirmed_at,
        chat_id,
        chat_expires_at,
        submission_summary: row.submission_summary,
        proof_photo_url: row.proof_photo_url,
    }))
}

pub async fn open_assignment_report(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiJson(request): ApiJson<OpenAssignmentReportRequest>,
) -> Result<Json<AssignmentReportUpdateResponse>, ApiError> {
    auth::verify_chat_service(&headers, &state)?;
    if request.assignment_id.trim().is_empty() || request.report_id.trim().is_empty() {
        return Err(ApiError::bad_request(
            "Assignment and report IDs are required.",
        ));
    }

    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let assignment = sqlx::query_as::<_, AssignmentReportLockRow>(
        "SELECT status, active_report_id, last_report_id, report_outcome \
         FROM assignments WHERE id = $1 FOR UPDATE",
    )
    .bind(&request.assignment_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;

    if assignment.active_report_id.as_deref() == Some(request.report_id.as_str()) {
        tx.commit().await.map_err(database_error)?;
        return Ok(Json(AssignmentReportUpdateResponse {
            assignment_id: request.assignment_id,
            report_id: Some(request.report_id),
            assignment_status: assignment.status,
            report_outcome: None,
        }));
    }
    if assignment.active_report_id.is_some()
        || !matches!(assignment.status.as_str(), "CONFIRMED" | "IN_PROGRESS")
    {
        return Err(ApiError::conflict(
            "This assignment cannot accept another active report.",
        ));
    }

    sqlx::query(
        "UPDATE assignments SET active_report_id = $2, has_been_reported = TRUE \
         WHERE id = $1",
    )
    .bind(&request.assignment_id)
    .bind(&request.report_id)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(AssignmentReportUpdateResponse {
        assignment_id: request.assignment_id,
        report_id: Some(request.report_id),
        assignment_status: assignment.status,
        report_outcome: None,
    }))
}

pub async fn resolve_assignment_report(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiJson(request): ApiJson<ResolveAssignmentReportRequest>,
) -> Result<Json<AssignmentReportUpdateResponse>, ApiError> {
    auth::verify_chat_service(&headers, &state)?;
    let expected_outcome = request.outcome.as_db_value();
    let mut tx = state.pool.begin().await.map_err(database_error)?;
    let assignment = sqlx::query_as::<_, AssignmentReportLockRow>(
        "SELECT status, active_report_id, last_report_id, report_outcome \
         FROM assignments WHERE id = $1 FOR UPDATE",
    )
    .bind(&request.assignment_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(database_error)?
    .ok_or_else(ApiError::not_found)?;

    if assignment.last_report_id.as_deref() == Some(request.report_id.as_str())
        && assignment.report_outcome.as_deref() == Some(expected_outcome)
    {
        tx.commit().await.map_err(database_error)?;
        return Ok(Json(AssignmentReportUpdateResponse {
            assignment_id: request.assignment_id,
            report_id: Some(request.report_id),
            assignment_status: assignment.status,
            report_outcome: Some(request.outcome),
        }));
    }
    if assignment.active_report_id.as_deref() != Some(request.report_id.as_str()) {
        return Err(ApiError::conflict(
            "This report is not the active report for the assignment.",
        ));
    }

    let assignment_status = if request.outcome == ReportSettlementOutcome::NoWorkerPay {
        "CANCELLED"
    } else {
        "COMPLETED"
    };
    if assignment_status == "COMPLETED" {
        sqlx::query(
            "UPDATE assignments SET status = 'COMPLETED', active_report_id = NULL, \
             last_report_id = $2, report_outcome = $3, report_resolved_at = NOW(), \
             worker_completed_at = NOW(), recruiter_completed_at = NOW(), completed_at = NOW() \
             WHERE id = $1",
        )
        .bind(&request.assignment_id)
        .bind(&request.report_id)
        .bind(expected_outcome)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    } else {
        sqlx::query(
            "UPDATE assignments SET status = 'CANCELLED', active_report_id = NULL, \
             last_report_id = $2, report_outcome = $3, report_resolved_at = NOW() \
             WHERE id = $1",
        )
        .bind(&request.assignment_id)
        .bind(&request.report_id)
        .bind(expected_outcome)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    }
    sqlx::query(
        "UPDATE jobs SET status = $2, closed_at = COALESCE(closed_at, NOW()), updated_at = NOW() \
         WHERE id = (SELECT job_id FROM assignments WHERE id = $1) \
           AND status IN ('FILLED', 'IN_PROGRESS')",
    )
    .bind(&request.assignment_id)
    .bind(assignment_status)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)?;

    Ok(Json(AssignmentReportUpdateResponse {
        assignment_id: request.assignment_id,
        report_id: Some(request.report_id),
        assignment_status: assignment_status.to_owned(),
        report_outcome: Some(request.outcome),
    }))
}

fn calculate_chat_expires_at(
    accepted_at: DateTime<Utc>,
    duration_value: f64,
    duration_unit: &str,
) -> Result<DateTime<Utc>, ApiError> {
    let work_hours = match duration_unit {
        "HOUR" => duration_value,
        "DAY" => duration_value * 24.0,
        _ => return Err(ApiError::internal()),
    };
    let validity_milliseconds = ((work_hours + 3.0) * 3_600_000.0).ceil();
    if !work_hours.is_finite()
        || work_hours <= 0.0
        || !validity_milliseconds.is_finite()
        || validity_milliseconds > i64::MAX as f64
    {
        return Err(ApiError::internal());
    }

    accepted_at
        .checked_add_signed(Duration::milliseconds(validity_milliseconds as i64))
        .ok_or_else(ApiError::internal)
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
    let expired_selections = sqlx::query_as::<_, (String, String, String, String)>(
        "UPDATE selections SET status = 'EXPIRED', updated_at = NOW() \
         WHERE job_id = $1 AND status = 'PENDING_PAYMENT' AND payment_expires_at <= NOW() \
         RETURNING request_id, worker_id, recruiter_id, id",
    )
    .bind(job_id)
    .fetch_all(&mut **tx)
    .await
    .map_err(database_error)?;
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
        .execute(&mut **tx)
        .await
        .map_err(database_error)?;
        for (request_id, worker_id, recruiter_id, selection_id) in expired_selections {
            crate::notifications::create(
                tx,
                &worker_id,
                "SELECTION_EXPIRED",
                "Selection payment window expired",
                "The payment window expired. Check your applications for the latest status.",
                job_id,
                Some(&request_id),
                Some(&selection_id),
            )
            .await
            .map_err(database_error)?;
            crate::notifications::create(
                tx,
                &recruiter_id,
                "SELECTION_EXPIRED",
                "Selection payment window expired",
                "The payment window expired. You can select an applicant again if the job is open.",
                job_id,
                Some(&request_id),
                Some(&selection_id),
            )
            .await
            .map_err(database_error)?;
        }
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
struct ApplicationRow {
    request_id: String,
    job_id: String,
    title: String,
    status: String,
    message: String,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    recruiter_id: String,
    recruiter_display_name: String,
    pay_amount: i64,
    currency: String,
}

impl From<ApplicationRow> for ApplicationItem {
    fn from(row: ApplicationRow) -> Self {
        Self {
            request_id: row.request_id,
            job_id: row.job_id,
            title: row.title,
            status: row.status,
            message: row.message,
            applied_at: row.created_at,
            updated_at: row.updated_at,
            recruiter: RecruiterSummary {
                id: row.recruiter_id,
                display_name: row.recruiter_display_name,
            },
            pay_amount: row.pay_amount,
            currency: row.currency,
        }
    }
}

#[derive(FromRow)]
struct WorkingRow {
    assignment_id: String,
    created_at: DateTime<Utc>,
    confirmed_at: DateTime<Utc>,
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
    chat_id: Option<String>,
    active_report_id: Option<String>,
    submission_status: String,
    review_feedback: Option<String>,
    submitted_at: Option<DateTime<Utc>>,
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
    start_time: DateTime<Utc>,
    uid: String,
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
            uid: row.uid,
            job_id: row.job_id,
            title: row.title,
            role: row.role,
            status: row.status,
            start_time: row.start_time,
            end_time: row.completed_at,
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
struct CompletionAssignmentRow {
    id: String,
    job_id: String,
    worker_id: String,
    status: String,
    worker_completed_at: Option<DateTime<Utc>>,
    recruiter_completed_at: Option<DateTime<Utc>>,
    completed_at: Option<DateTime<Utc>>,
    submission_status: String,
    active_report_id: Option<String>,
}

#[derive(FromRow)]
struct SubmissionAssignmentRow {
    id: String,
    status: String,
    submission_status: String,
    confirmed_at: DateTime<Utc>,
    active_report_id: Option<String>,
    duration_value: f64,
    duration_unit: String,
}

#[derive(FromRow)]
struct ReviewAssignmentRow {
    id: String,
    job_id: String,
    status: String,
    submission_status: String,
    active_report_id: Option<String>,
}

#[derive(FromRow)]
struct RatingAssignmentRow {
    worker_id: String,
    recruiter_id: String,
    status: String,
    has_been_reported: bool,
}

#[derive(FromRow)]
struct AssignmentReportContextRow {
    assignment_id: String,
    selection_id: String,
    job_id: String,
    worker_id: String,
    recruiter_id: String,
    assignment_status: String,
    submission_status: String,
    submitted_at: Option<DateTime<Utc>>,
    confirmed_at: DateTime<Utc>,
    chat_id: Option<String>,
    submission_summary: Option<String>,
    proof_photo_url: Option<String>,
    duration_value: f64,
    duration_unit: String,
}

#[derive(FromRow)]
struct AssignmentReportLockRow {
    status: String,
    active_report_id: Option<String>,
    last_report_id: Option<String>,
    report_outcome: Option<String>,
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
    use super::{calculate_chat_expires_at, format_cursor, parse_cursor};
    use chrono::{DateTime, Duration, Utc};

    #[test]
    fn chat_expiry_adds_three_hours_after_work_duration() {
        let accepted_at = DateTime::parse_from_rfc3339("2026-12-19T10:00:00Z")
            .expect("timestamp is valid")
            .with_timezone(&Utc);

        assert_eq!(
            calculate_chat_expires_at(accepted_at.clone(), 2.0, "HOUR")
                .expect("hour duration is valid"),
            accepted_at + Duration::hours(5)
        );
        assert_eq!(
            calculate_chat_expires_at(accepted_at.clone(), 1.5, "DAY")
                .expect("day duration is valid"),
            accepted_at + Duration::hours(39)
        );
    }

    #[test]
    fn chat_expiry_rejects_invalid_duration_values() {
        let accepted_at = Utc::now();
        assert!(calculate_chat_expires_at(accepted_at, f64::NAN, "HOUR").is_err());
    }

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
