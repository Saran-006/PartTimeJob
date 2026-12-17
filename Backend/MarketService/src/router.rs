use axum::{
    Router,
    routing::{get, post},
};

use crate::{routes, state::AppState};

pub fn build(state: AppState) -> Router {
    Router::new()
        .route("/health", get(routes::health))
        .route("/api/jobs", get(routes::list_jobs).post(routes::create_job))
        .route(
            "/api/jobs/{job_id}",
            get(routes::get_job).patch(routes::update_job),
        )
        .route("/api/jobs/{job_id}/close", post(routes::close_job))
        .route(
            "/api/jobs/{job_id}/requests",
            get(routes::list_requests).post(routes::create_request),
        )
        .route("/api/jobs/{job_id}/selections", post(routes::select_worker))
        .route("/api/users/me/active-jobs", get(routes::active_jobs))
        .route("/api/users/me/job-history", get(routes::job_history))
        .route(
            "/api/assignments/{assignment_id}",
            get(routes::assignment_detail),
        )
        .route(
            "/internal/payments/succeeded",
            post(routes::payment_succeeded),
        )
        .with_state(state)
}
