use axum::{
    Router,
    http::Method,
    routing::{delete, get, post},
};
use tower_http::cors::{AllowHeaders, AllowOrigin, CorsLayer};

use crate::{routes, state::AppState};

pub fn build(state: AppState) -> Router {
    let frontend_origins = state.config.frontend_origins.clone();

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
        .route(
            "/api/jobs/{job_id}/selections/pending",
            get(routes::pending_selection).delete(routes::discard_pending_selection),
        )
        .route("/api/notifications", get(crate::notifications::list))
        .route(
            "/api/notifications/read-all",
            post(crate::notifications::mark_all_read),
        )
        .route(
            "/api/notifications/{notification_id}/read",
            post(crate::notifications::mark_read),
        )
        .route("/api/users/me/active-jobs", get(routes::active_jobs))
        .route("/api/users/me/job-history", get(routes::job_history))
        .route("/api/users/me/applications", get(routes::my_applications))
        .route("/api/users/me/assignments", get(routes::my_assignments))
        .route(
            "/api/users/me/work-submissions",
            get(routes::my_work_submissions),
        )
        .route("/api/users/{user_id}/rating", get(routes::user_rating))
        .route(
            "/api/jobs/{job_id}/requests/{request_id}",
            delete(routes::withdraw_application),
        )
        .route(
            "/api/assignments/{assignment_id}",
            get(routes::assignment_detail),
        )
        .route(
            "/api/assignments/{assignment_id}/complete",
            post(routes::complete_assignment),
        )
        .route(
            "/api/assignments/{assignment_id}/submission",
            post(routes::submit_work_submission),
        )
        .route(
            "/api/assignments/{assignment_id}/review",
            post(routes::review_work_submission),
        )
        .route(
            "/api/assignments/{assignment_id}/rating",
            post(routes::submit_assignment_rating),
        )
        .route(
            "/internal/selections/{selection_id}",
            get(routes::payment_selection),
        )
        .route(
            "/internal/payments/succeeded",
            post(routes::payment_succeeded),
        )
        .route(
            "/internal/assignments/{assignment_id}/report-context",
            get(routes::assignment_report_context),
        )
        .route(
            "/internal/reports/open",
            post(routes::open_assignment_report),
        )
        .route(
            "/internal/reports/resolve",
            post(routes::resolve_assignment_report),
        )
        .with_state(state)
        .layer(
            CorsLayer::new()
                .allow_origin(AllowOrigin::list(frontend_origins))
                .allow_methods([Method::GET, Method::POST, Method::PATCH, Method::DELETE])
                .allow_headers(AllowHeaders::mirror_request()),
        )
}
