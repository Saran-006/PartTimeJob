use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, HeaderValue},
};
use chrono::{TimeZone, Utc};
use tonic::{Request, Response, Status};

use crate::{
    extract::ApiJson,
    models::{
        OpenAssignmentReportRequest as ModelOpenAssignmentReportRequest,
        PaymentSucceededEvent as ModelPaymentSucceededEvent,
        ResolveAssignmentReportRequest as ModelResolveAssignmentReportRequest,
    },
    routes,
    state::AppState,
};

tonic::include_proto!("parttimejob");

pub struct MarketGrpcService {
    state: AppState,
}

impl MarketGrpcService {
    pub fn new(state: AppState) -> Self {
        Self { state }
    }
}

#[tonic::async_trait]
impl market_service_server::MarketService for MarketGrpcService {
    async fn get_job_title(
        &self,
        request: Request<GetJobTitleRequest>,
    ) -> Result<Response<GetJobTitleResponse>, Status> {
        let request = request.into_inner();
        let mut headers = HeaderMap::new();
        if !request.authorization.is_empty() {
            headers.insert(
                "authorization",
                HeaderValue::from_str(&request.authorization)
                    .map_err(|_| Status::invalid_argument("Invalid authorization header"))?,
            );
        }
        let Json(response) = routes::get_job(
            State(self.state.clone()),
            headers,
            Path(request.job_id),
        )
        .await
        .map_err(map_api_error)?;
        Ok(Response::new(GetJobTitleResponse {
            title: response.job.title,
        }))
    }

    async fn get_payment_selection(
        &self,
        request: Request<GetPaymentSelectionRequest>,
    ) -> Result<Response<GetPaymentSelectionResponse>, Status> {
        let headers = payment_headers(&request)?;
        let request = request.into_inner();
        let Json(response) = routes::payment_selection(
            State(self.state.clone()),
            headers,
            Path(request.selection_id),
        )
        .await
        .map_err(map_api_error)?;
        Ok(Response::new(GetPaymentSelectionResponse {
            id: response.selection.id,
            job_id: response.selection.job_id,
            request_id: response.selection.request_id,
            worker_id: response.selection.worker_id,
            recruiter_id: response.selection.recruiter_id,
            status: response.selection.status,
            amount: response.selection.amount,
            currency: response.selection.currency,
            payment_expires_at_epoch_ms: response.selection.payment_expires_at.timestamp_millis(),
        }))
    }

    async fn confirm_payment(
        &self,
        request: Request<PaymentSucceededEvent>,
    ) -> Result<Response<ConfirmPaymentResponse>, Status> {
        let headers = payment_headers(&request)?;
        let request = request.into_inner();
        let event = ModelPaymentSucceededEvent {
            event_id: request.event_id,
            payment_id: request.payment_id,
            selection_id: request.selection_id,
            amount: request.amount,
            currency: request.currency,
            verified_at: Utc
                .timestamp_millis_opt(request.verified_at_epoch_ms)
                .single()
                .ok_or_else(|| Status::invalid_argument("Invalid verified_at timestamp"))?,
        };
        let Json(response) = routes::payment_succeeded(
            State(self.state.clone()),
            headers,
            ApiJson(event),
        )
        .await
        .map_err(map_api_error)?;
        Ok(Response::new(ConfirmPaymentResponse {
            accepted: response.accepted,
            assignment_id: response.assignment_id,
            assignment_status: response.assignment_status,
        }))
    }

    async fn get_assignment_report_context(
        &self,
        request: Request<GetAssignmentReportContextRequest>,
    ) -> Result<Response<AssignmentReportContextResponse>, Status> {
        let headers = chat_headers(&request)?;
        let request = request.into_inner();
        let Json(response) = routes::assignment_report_context(
            State(self.state.clone()),
            headers,
            Path(request.assignment_id),
        )
        .await
        .map_err(map_api_error)?;
        Ok(Response::new(AssignmentReportContextResponse {
            assignment_id: response.assignment_id,
            selection_id: response.selection_id,
            job_id: response.job_id,
            worker_id: response.worker_id,
            recruiter_id: response.recruiter_id,
            assignment_status: response.assignment_status,
            submission_status: response.submission_status,
            submitted_at_epoch_ms: response.submitted_at.map(|value| value.timestamp_millis()),
            confirmed_at_epoch_ms: response.confirmed_at.timestamp_millis(),
            chat_id: response.chat_id,
            chat_expires_at_epoch_ms: response.chat_expires_at.timestamp_millis(),
            submission_summary: response.submission_summary,
            proof_photo_url: response.proof_photo_url,
        }))
    }

    async fn open_assignment_report(
        &self,
        request: Request<OpenAssignmentReportRequest>,
    ) -> Result<Response<AssignmentReportUpdateResponse>, Status> {
        let headers = chat_headers(&request)?;
        let request = request.into_inner();
        let Json(response) = routes::open_assignment_report(
            State(self.state.clone()),
            headers,
            ApiJson(ModelOpenAssignmentReportRequest {
                assignment_id: request.assignment_id,
                report_id: request.report_id,
            }),
        )
        .await
        .map_err(map_api_error)?;
        Ok(Response::new(report_update(response)))
    }

    async fn resolve_assignment_report(
        &self,
        request: Request<ResolveAssignmentReportRequest>,
    ) -> Result<Response<AssignmentReportUpdateResponse>, Status> {
        let headers = chat_headers(&request)?;
        let request = request.into_inner();
        let outcome = parse_outcome(&request.outcome)?;
        let Json(response) = routes::resolve_assignment_report(
            State(self.state.clone()),
            headers,
            ApiJson(ModelResolveAssignmentReportRequest {
                assignment_id: request.assignment_id,
                report_id: request.report_id,
                outcome,
            }),
        )
        .await
        .map_err(map_api_error)?;
        Ok(Response::new(report_update(response)))
    }

}

fn parse_outcome(value: &str) -> Result<crate::models::ReportSettlementOutcome, Status> {
    match value {
        "FULL_WORKER_PAY" => Ok(crate::models::ReportSettlementOutcome::FullWorkerPay),
        "HALF_WORKER_PAY" => Ok(crate::models::ReportSettlementOutcome::HalfWorkerPay),
        "NO_WORKER_PAY" => Ok(crate::models::ReportSettlementOutcome::NoWorkerPay),
        _ => Err(Status::invalid_argument("Invalid report outcome")),
    }
}

fn report_update(
    response: crate::models::AssignmentReportUpdateResponse,
) -> AssignmentReportUpdateResponse {
    AssignmentReportUpdateResponse {
        assignment_id: response.assignment_id,
        report_id: response.report_id,
        assignment_status: response.assignment_status,
        report_outcome: response.report_outcome.map(|value| value.as_db_value().to_owned()),
    }
}

fn payment_headers<T>(request: &Request<T>) -> Result<HeaderMap, Status> {
    let token = request
        .metadata()
        .get("x-payment-service-token")
        .ok_or_else(|| Status::unauthenticated("Missing payment service token"))?
        .to_str()
        .map_err(|_| Status::unauthenticated("Invalid payment service token"))?;
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-payment-service-token",
        HeaderValue::from_str(token).map_err(|_| Status::unauthenticated("Invalid token"))?,
    );
    Ok(headers)
}

fn chat_headers<T>(request: &Request<T>) -> Result<HeaderMap, Status> {
    let token = request
        .metadata()
        .get("x-internal-token")
        .ok_or_else(|| Status::unauthenticated("Missing internal service token"))?
        .to_str()
        .map_err(|_| Status::unauthenticated("Invalid internal service token"))?;
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-internal-token",
        HeaderValue::from_str(token).map_err(|_| Status::unauthenticated("Invalid token"))?,
    );
    Ok(headers)
}

fn map_api_error(error: crate::error::ApiError) -> Status {
    let code = match error.status_code() {
        axum::http::StatusCode::BAD_REQUEST => tonic::Code::InvalidArgument,
        axum::http::StatusCode::UNAUTHORIZED => tonic::Code::Unauthenticated,
        axum::http::StatusCode::FORBIDDEN => tonic::Code::PermissionDenied,
        axum::http::StatusCode::NOT_FOUND => tonic::Code::NotFound,
        axum::http::StatusCode::CONFLICT => tonic::Code::AlreadyExists,
        axum::http::StatusCode::SERVICE_UNAVAILABLE => tonic::Code::Unavailable,
        _ => tonic::Code::Internal,
    };
    Status::new(code, error.to_string())
}
