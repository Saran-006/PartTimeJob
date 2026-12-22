use std::collections::BTreeMap;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

use crate::error::ApiError;

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum WorkMode {
    Remote,
    OnSite,
}

impl WorkMode {
    pub fn as_db_value(self) -> &'static str {
        match self {
            Self::Remote => "REMOTE",
            Self::OnSite => "ON_SITE",
        }
    }
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DurationUnit {
    Hour,
    Day,
}

impl DurationUnit {
    pub fn as_db_value(self) -> &'static str {
        match self {
            Self::Hour => "HOUR",
            Self::Day => "DAY",
        }
    }
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum RequestStatus {
    Pending,
    Withdrawn,
    Rejected,
    SelectedPendingPayment,
    Accepted,
}

impl RequestStatus {
    pub fn as_db_value(self) -> &'static str {
        match self {
            Self::Pending => "PENDING",
            Self::Withdrawn => "WITHDRAWN",
            Self::Rejected => "REJECTED",
            Self::SelectedPendingPayment => "SELECTED_PENDING_PAYMENT",
            Self::Accepted => "ACCEPTED",
        }
    }
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ActiveJobRole {
    Working,
    Recruiting,
}

#[derive(Deserialize)]
pub struct JobListQuery {
    pub q: Option<String>,
    pub work_mode: Option<WorkMode>,
    pub min_pay: Option<i64>,
    pub max_pay: Option<i64>,
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Deserialize, Serialize)]
pub struct CreateJobRequest {
    pub title: String,
    pub description: String,
    pub requirements: String,
    #[serde(default)]
    pub skills: Vec<String>,
    pub duration: Duration,
    pub pay_amount: i64,
    pub currency: String,
    pub work_mode: WorkMode,
    pub location: Option<String>,
    pub request_deadline: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub slots: i32,
}

impl CreateJobRequest {
    pub fn validate(&self) -> Result<(), ApiError> {
        let mut fields = BTreeMap::new();

        if self.title.trim().is_empty() || self.title.chars().count() > 120 {
            fields.insert(
                "title".to_owned(),
                "Add a title of 1 to 120 characters.".to_owned(),
            );
        }
        if self.description.trim().is_empty() {
            fields.insert(
                "description".to_owned(),
                "Description is required.".to_owned(),
            );
        }
        if self.requirements.trim().is_empty() {
            fields.insert(
                "requirements".to_owned(),
                "Requirements are required.".to_owned(),
            );
        }
        if self.description.chars().count() > 5_000 {
            fields.insert(
                "description".to_owned(),
                "Description must be 5,000 characters or fewer.".to_owned(),
            );
        }
        if self.requirements.chars().count() > 3_000 {
            fields.insert(
                "requirements".to_owned(),
                "Requirements must be 3,000 characters or fewer.".to_owned(),
            );
        }
        if !self.duration.value.is_finite() || self.duration.value <= 0.0 {
            fields.insert(
                "duration".to_owned(),
                "Duration must be greater than zero.".to_owned(),
            );
        }
        if self.pay_amount <= 0 {
            fields.insert(
                "pay_amount".to_owned(),
                "Pay must be greater than zero paise.".to_owned(),
            );
        }
        if self.currency != "INR" {
            fields.insert(
                "currency".to_owned(),
                "Only INR is supported right now.".to_owned(),
            );
        }
        if self.work_mode == WorkMode::OnSite
            && self
                .location
                .as_deref()
                .unwrap_or_default()
                .trim()
                .is_empty()
        {
            fields.insert(
                "location".to_owned(),
                "Location is required for on-site work.".to_owned(),
            );
        }
        if self.request_deadline <= Utc::now() {
            fields.insert(
                "request_deadline".to_owned(),
                "Choose a deadline in the future.".to_owned(),
            );
        }
        if self.expires_at <= self.request_deadline {
            fields.insert(
                "expires_at".to_owned(),
                "Expiry must be after the request deadline.".to_owned(),
            );
        }
        if self.slots != 1 {
            fields.insert(
                "slots".to_owned(),
                "Only one worker slot is supported right now.".to_owned(),
            );
        }
        if self
            .skills
            .iter()
            .any(|skill| skill.trim().is_empty() || skill.len() > 60)
            || self.skills.len() > 20
        {
            fields.insert(
                "skills".to_owned(),
                "Add up to 20 skills, each 1 to 60 characters long.".to_owned(),
            );
        }
        if self
            .location
            .as_deref()
            .is_some_and(|location| location.chars().count() > 200)
        {
            fields.insert(
                "location".to_owned(),
                "Location must be 200 characters or fewer.".to_owned(),
            );
        }

        if fields.is_empty() {
            Ok(())
        } else {
            Err(ApiError::validation(fields))
        }
    }
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Duration {
    pub value: f64,
    pub unit: DurationUnit,
}

#[derive(Deserialize, Default)]
pub struct PatchJobRequest {
    pub title: Option<String>,
    pub description: Option<String>,
    pub requirements: Option<String>,
    pub skills: Option<Vec<String>>,
    pub duration: Option<Duration>,
    pub pay_amount: Option<i64>,
    pub work_mode: Option<WorkMode>,
    pub location: Option<Option<String>>,
    pub request_deadline: Option<DateTime<Utc>>,
    pub expires_at: Option<DateTime<Utc>>,
}

impl PatchJobRequest {
    pub fn apply_to(&self, job: &JobRow) -> CreateJobRequest {
        CreateJobRequest {
            title: self.title.clone().unwrap_or_else(|| job.title.clone()),
            description: self
                .description
                .clone()
                .unwrap_or_else(|| job.description.clone()),
            requirements: self
                .requirements
                .clone()
                .unwrap_or_else(|| job.requirements.clone()),
            skills: self.skills.clone().unwrap_or_else(|| job.skills.clone()),
            duration: self.duration.clone().unwrap_or(Duration {
                value: job.duration_value,
                unit: match job.duration_unit.as_str() {
                    "DAY" => DurationUnit::Day,
                    _ => DurationUnit::Hour,
                },
            }),
            pay_amount: self.pay_amount.unwrap_or(job.pay_amount),
            currency: job.currency.clone(),
            work_mode: self.work_mode.unwrap_or(match job.work_mode.as_str() {
                "ON_SITE" => WorkMode::OnSite,
                _ => WorkMode::Remote,
            }),
            location: self
                .location
                .clone()
                .unwrap_or_else(|| job.location.clone()),
            request_deadline: self.request_deadline.unwrap_or(job.request_deadline),
            expires_at: self.expires_at.unwrap_or(job.expires_at),
            slots: job.slots,
        }
    }
}

#[derive(Deserialize)]
pub struct CloseJobRequest {
    pub reason: Option<String>,
}

#[derive(Deserialize)]
pub struct CreateJobRequestMessage {
    pub message: String,
}

impl CreateJobRequestMessage {
    pub fn validate(&self) -> Result<(), ApiError> {
        if self.message.trim().is_empty() {
            return Err(ApiError::validation(BTreeMap::from([(
                "message".to_owned(),
                "Add a short note with your request.".to_owned(),
            )])));
        }
        if self.message.chars().count() > 2000 {
            return Err(ApiError::validation(BTreeMap::from([(
                "message".to_owned(),
                "Message must be 2,000 characters or fewer.".to_owned(),
            )])));
        }
        Ok(())
    }
}

#[derive(Deserialize)]
pub struct JobRequestsQuery {
    pub status: Option<RequestStatus>,
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Deserialize)]
pub struct SelectWorkerRequest {
    pub request_id: String,
}

#[derive(Deserialize)]
pub struct ActiveJobsQuery {
    pub role: ActiveJobRole,
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Deserialize)]
pub struct JobHistoryQuery {
    pub role: Option<String>,
    pub status: Option<String>,
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Deserialize)]
pub struct PaymentSucceededEvent {
    pub event_id: String,
    pub payment_id: String,
    pub selection_id: String,
    pub amount: i64,
    pub currency: String,
    pub verified_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct JobListResponse {
    pub items: Vec<JobSummary>,
    pub next_cursor: Option<String>,
    pub has_more: bool,
}

#[derive(Serialize)]
pub struct JobSummary {
    pub id: String,
    pub title: String,
    pub description_preview: String,
    pub duration: Duration,
    pub pay_amount: i64,
    pub currency: String,
    pub work_mode: String,
    pub location: Option<String>,
    pub recruiter: RecruiterSummary,
    pub status: String,
}

#[derive(Serialize)]
pub struct JobDetailResponse {
    pub job: JobDetail,
}

#[derive(Serialize)]
pub struct JobDetail {
    pub id: String,
    pub title: String,
    pub description: String,
    pub requirements: String,
    pub skills: Vec<String>,
    pub duration: Duration,
    pub pay_amount: i64,
    pub currency: String,
    pub work_mode: String,
    pub location: Option<String>,
    pub status: String,
    pub request_deadline: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub recruiter: RecruiterProfile,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub viewer: Option<ViewerState>,
}

#[derive(Serialize)]
pub struct RecruiterSummary {
    pub id: String,
    pub display_name: String,
}

#[derive(Serialize)]
pub struct RecruiterProfile {
    pub id: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub bio: String,
    pub skills: Vec<String>,
}

#[derive(Serialize)]
pub struct ViewerState {
    pub is_owner: bool,
    pub my_request_status: Option<String>,
    pub allowed_actions: Vec<String>,
}

#[derive(Serialize)]
pub struct CreateJobResponse {
    pub job: CreatedJob,
}

#[derive(FromRow, Serialize)]
pub struct CreatedJob {
    pub id: String,
    pub recruiter_id: String,
    pub title: String,
    pub status: String,
    pub pay_amount: i64,
    pub currency: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct CloseJobResponse {
    pub job: ClosedJob,
}

#[derive(FromRow, Serialize)]
pub struct ClosedJob {
    pub id: String,
    pub status: String,
    pub closed_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct JobRequestResponse {
    pub request: JobRequest,
}

#[derive(Serialize)]
pub struct UpdateJobResponse {
    pub job: UpdatedJob,
}

#[derive(FromRow, Serialize)]
pub struct UpdatedJob {
    pub id: String,
    pub title: String,
    pub description: String,
    pub pay_amount: i64,
    pub status: String,
    pub updated_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct JobRequest {
    pub id: String,
    pub job_id: String,
    pub worker_id: String,
    pub status: String,
    pub message: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct JobRequestsResponse {
    pub job_id: String,
    pub items: Vec<JobRequestSummary>,
    pub next_cursor: Option<String>,
}

#[derive(Serialize)]
pub struct JobRequestSummary {
    pub request_id: String,
    pub status: String,
    pub message: String,
    pub created_at: DateTime<Utc>,
    pub worker: WorkerProfile,
}

#[derive(Serialize)]
pub struct WorkerProfile {
    pub id: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub bio: String,
    pub skills: Vec<String>,
}

#[derive(Serialize)]
pub struct SelectionResponse {
    pub selection: Selection,
}

#[derive(Serialize)]
pub struct PendingSelectionResponse {
    pub selection: Option<Selection>,
}

#[derive(Serialize, Clone)]
pub struct Selection {
    pub id: String,
    pub job_id: String,
    pub request_id: String,
    pub worker_id: String,
    pub recruiter_id: String,
    pub status: String,
    pub amount: i64,
    pub currency: String,
    pub payment_expires_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct ActiveJobsResponse<T> {
    pub role: ActiveJobRole,
    pub items: Vec<T>,
    pub next_cursor: Option<String>,
}

#[derive(Serialize)]
pub struct WorkingJobSummary {
    pub assignment_id: String,
    pub job_id: String,
    pub chat_id: Option<String>,
    pub active_report_id: Option<String>,
    pub title: String,
    pub recruiter: RecruiterSummary,
    pub status: String,
    pub pay_amount: i64,
    pub currency: String,
    pub duration: Duration,
    pub start_time: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub submission_status: String,
    pub review_feedback: Option<String>,
    pub submitted_at: Option<DateTime<Utc>>,
}

#[derive(Serialize)]
pub struct RecruitingJobSummary {
    pub job_id: String,
    pub title: String,
    pub status: String,
    pub request_count: i64,
    pub pay_amount: i64,
    pub currency: String,
    pub expires_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct JobHistoryResponse {
    pub items: Vec<JobHistoryItem>,
    pub next_cursor: Option<String>,
}

#[derive(Serialize)]
pub struct JobHistoryItem {
    pub assignment_id: String,
    pub uid: String,
    pub job_id: String,
    pub title: String,
    pub role: String,
    pub status: String,
    pub start_time: DateTime<Utc>,
    pub end_time: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub pay_amount: i64,
    pub currency: String,
}

#[derive(Serialize)]
pub struct ApplicationsResponse {
    pub items: Vec<ApplicationItem>,
    pub next_cursor: Option<String>,
}

#[derive(Serialize)]
pub struct ApplicationItem {
    pub request_id: String,
    pub job_id: String,
    pub title: String,
    pub status: String,
    pub message: String,
    pub applied_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub recruiter: RecruiterSummary,
    pub pay_amount: i64,
    pub currency: String,
}

#[derive(Serialize)]
pub struct WithdrawApplicationResponse {
    pub request_id: String,
    pub status: String,
}

#[derive(Serialize)]
pub struct AssignmentDetailResponse {
    pub assignment: AssignmentDetail,
}

#[derive(Serialize)]
pub struct AssignmentDetail {
    pub id: String,
    pub job_id: String,
    pub worker_id: String,
    pub recruiter_id: String,
    pub status: String,
    pub confirmed_at: DateTime<Utc>,
    pub chat_id: Option<String>,
    pub job: AssignmentJobSummary,
    pub other_participant: WorkerProfile,
}

#[derive(Serialize)]
pub struct MyAssignmentsResponse {
    pub items: Vec<MyAssignment>,
}

#[derive(Serialize, FromRow)]
pub struct MyAssignment {
    pub assignment_id: String,
    pub job_id: String,
    pub title: String,
    pub status: String,
    pub other_user_id: String,
    pub other_display_name: String,
    pub my_completed_at: Option<DateTime<Utc>>,
    pub other_completed_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub my_rating: Option<i16>,
    pub submission_status: String,
    pub review_feedback: Option<String>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub participant_role: String,
    pub chat_id: Option<String>,
    pub chat_expires_at: DateTime<Utc>,
    pub active_report_id: Option<String>,
    pub has_been_reported: bool,
}

#[derive(Serialize)]
pub struct AssignmentCompletionResponse {
    pub assignment_id: String,
    pub status: String,
    pub my_completed_at: Option<DateTime<Utc>>,
    pub other_completed_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
}

#[derive(Deserialize)]
pub struct SubmitWorkSubmissionRequest {
    pub summary: String,
    pub message: Option<String>,
    pub proof_photo_url: String,
}

#[derive(Serialize)]
pub struct WorkSubmissionResponse {
    pub assignment_id: String,
    pub submission_status: String,
    pub submitted_at: DateTime<Utc>,
}

#[derive(Deserialize)]
pub struct ReviewWorkSubmissionRequest {
    pub decision: WorkSubmissionDecision,
    pub feedback: Option<String>,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum WorkSubmissionDecision {
    Approve,
    RequestChanges,
}

impl ReviewWorkSubmissionRequest {
    pub fn validate(&self) -> Result<(), ApiError> {
        let feedback = self.feedback.as_deref().unwrap_or_default().trim();
        if feedback.chars().count() > 2000 {
            return Err(ApiError::bad_request(
                "Review feedback must be 2,000 characters or fewer.",
            ));
        }
        if self.decision == WorkSubmissionDecision::RequestChanges && feedback.is_empty() {
            return Err(ApiError::bad_request(
                "Add feedback when requesting changes.",
            ));
        }
        Ok(())
    }
}

#[derive(Serialize, FromRow)]
pub struct WorkSubmission {
    pub assignment_id: String,
    pub job_id: String,
    pub job_title: String,
    pub worker_id: String,
    pub worker_display_name: String,
    pub assignment_status: String,
    pub submission_status: String,
    pub submission_summary: Option<String>,
    pub submission_message: Option<String>,
    pub proof_photo_url: Option<String>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub review_feedback: Option<String>,
    pub reviewed_at: Option<DateTime<Utc>>,
}

#[derive(Serialize)]
pub struct WorkSubmissionsResponse {
    pub items: Vec<WorkSubmission>,
}

#[derive(Serialize)]
pub struct WorkSubmissionReviewResponse {
    pub assignment_id: String,
    pub assignment_status: String,
    pub submission_status: String,
    pub review_feedback: Option<String>,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ReportSettlementOutcome {
    FullWorkerPay,
    HalfWorkerPay,
    NoWorkerPay,
}

impl ReportSettlementOutcome {
    pub fn as_db_value(self) -> &'static str {
        match self {
            Self::FullWorkerPay => "FULL_WORKER_PAY",
            Self::HalfWorkerPay => "HALF_WORKER_PAY",
            Self::NoWorkerPay => "NO_WORKER_PAY",
        }
    }
}

#[derive(Deserialize)]
pub struct OpenAssignmentReportRequest {
    pub assignment_id: String,
    pub report_id: String,
}

#[derive(Deserialize)]
pub struct ResolveAssignmentReportRequest {
    pub assignment_id: String,
    pub report_id: String,
    pub outcome: ReportSettlementOutcome,
}

#[derive(Serialize)]
pub struct AssignmentReportContextResponse {
    pub assignment_id: String,
    pub selection_id: String,
    pub job_id: String,
    pub worker_id: String,
    pub recruiter_id: String,
    pub assignment_status: String,
    pub submission_status: String,
    pub submitted_at: Option<DateTime<Utc>>,
    pub confirmed_at: DateTime<Utc>,
    pub chat_id: String,
    pub chat_expires_at: DateTime<Utc>,
    pub submission_summary: Option<String>,
    pub proof_photo_url: Option<String>,
}

#[derive(Serialize)]
pub struct AssignmentReportUpdateResponse {
    pub assignment_id: String,
    pub report_id: Option<String>,
    pub assignment_status: String,
    pub report_outcome: Option<ReportSettlementOutcome>,
}

#[derive(Deserialize)]
pub struct SubmitAssignmentRatingRequest {
    pub rating: i16,
}

impl SubmitAssignmentRatingRequest {
    pub fn validate(&self) -> Result<(), ApiError> {
        if (1..=5).contains(&self.rating) {
            Ok(())
        } else {
            Err(ApiError::bad_request(
                "Rating must be between 1 and 5 stars.",
            ))
        }
    }
}

#[derive(Serialize)]
pub struct UserRatingSummary {
    pub user_id: String,
    pub average: f64,
    pub count: i64,
}

#[derive(Serialize)]
pub struct AssignmentJobSummary {
    pub title: String,
    pub pay_amount: i64,
    pub currency: String,
}

#[derive(Serialize)]
pub struct PaymentSucceededResponse {
    pub accepted: bool,
    pub assignment_id: String,
    pub assignment_status: String,
}

#[derive(FromRow)]
pub struct JobRow {
    pub id: String,
    pub recruiter_id: String,
    pub recruiter_display_name: String,
    pub recruiter_avatar_url: Option<String>,
    pub recruiter_bio: String,
    pub recruiter_skills: Vec<String>,
    pub title: String,
    pub description: String,
    pub requirements: String,
    pub skills: Vec<String>,
    pub duration_value: f64,
    pub duration_unit: String,
    pub pay_amount: i64,
    pub currency: String,
    pub work_mode: String,
    pub location: Option<String>,
    pub request_deadline: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub slots: i32,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub closed_at: Option<DateTime<Utc>>,
}

impl JobRow {
    pub fn summary(&self) -> JobSummary {
        let description_preview = self.description.chars().take(160).collect();
        JobSummary {
            id: self.id.clone(),
            title: self.title.clone(),
            description_preview,
            duration: self.duration(),
            pay_amount: self.pay_amount,
            currency: self.currency.clone(),
            work_mode: self.work_mode.clone(),
            location: self.location.clone(),
            recruiter: RecruiterSummary {
                id: self.recruiter_id.clone(),
                display_name: self.recruiter_display_name.clone(),
            },
            status: self.status.clone(),
        }
    }

    pub fn detail(&self, viewer: Option<ViewerState>) -> JobDetail {
        JobDetail {
            id: self.id.clone(),
            title: self.title.clone(),
            description: self.description.clone(),
            requirements: self.requirements.clone(),
            skills: self.skills.clone(),
            duration: self.duration(),
            pay_amount: self.pay_amount,
            currency: self.currency.clone(),
            work_mode: self.work_mode.clone(),
            location: self.location.clone(),
            status: self.status.clone(),
            request_deadline: self.request_deadline,
            expires_at: self.expires_at,
            recruiter: RecruiterProfile {
                id: self.recruiter_id.clone(),
                display_name: self.recruiter_display_name.clone(),
                avatar_url: self.recruiter_avatar_url.clone(),
                bio: self.recruiter_bio.clone(),
                skills: self.recruiter_skills.clone(),
            },
            viewer,
        }
    }

    pub fn duration(&self) -> Duration {
        Duration {
            value: self.duration_value,
            unit: match self.duration_unit.as_str() {
                "DAY" => DurationUnit::Day,
                _ => DurationUnit::Hour,
            },
        }
    }
}

#[derive(FromRow)]
pub struct RequestRow {
    pub request_id: String,
    pub job_id: String,
    pub worker_id: String,
    pub worker_display_name: String,
    pub worker_avatar_url: Option<String>,
    pub worker_bio: String,
    pub worker_skills: Vec<String>,
    pub status: String,
    pub message: String,
    pub created_at: DateTime<Utc>,
}

impl RequestRow {
    pub fn summary(&self) -> JobRequestSummary {
        JobRequestSummary {
            request_id: self.request_id.clone(),
            status: self.status.clone(),
            message: self.message.clone(),
            created_at: self.created_at,
            worker: WorkerProfile {
                id: self.worker_id.clone(),
                display_name: self.worker_display_name.clone(),
                avatar_url: self.worker_avatar_url.clone(),
                bio: self.worker_bio.clone(),
                skills: self.worker_skills.clone(),
            },
        }
    }
}

#[derive(FromRow)]
pub struct SelectionRow {
    pub id: String,
    pub job_id: String,
    pub request_id: String,
    pub worker_id: String,
    pub recruiter_id: String,
    pub status: String,
    pub amount: i64,
    pub currency: String,
    pub payment_expires_at: DateTime<Utc>,
}

impl From<SelectionRow> for Selection {
    fn from(row: SelectionRow) -> Self {
        Self {
            id: row.id,
            job_id: row.job_id,
            request_id: row.request_id,
            worker_id: row.worker_id,
            recruiter_id: row.recruiter_id,
            status: row.status,
            amount: row.amount,
            currency: row.currency,
            payment_expires_at: row.payment_expires_at,
        }
    }
}

pub fn page_limit(limit: Option<i64>) -> i64 {
    limit.unwrap_or(20).clamp(1, 50)
}

#[cfg(test)]
mod tests {
    use chrono::{Duration as ChronoDuration, Utc};
    use serde_json::json;

    use super::{
        CreateJobRequest, Duration, DurationUnit, ReviewWorkSubmissionRequest,
        SubmitAssignmentRatingRequest, WorkMode, WorkSubmissionDecision,
    };

    fn valid_job() -> CreateJobRequest {
        let now = Utc::now();
        CreateJobRequest {
            title: "Design a flyer".to_owned(),
            description: "Create a flyer for a local shop.".to_owned(),
            requirements: "Comfortable with a design tool.".to_owned(),
            skills: vec!["Design".to_owned()],
            duration: Duration {
                value: 2.0,
                unit: DurationUnit::Hour,
            },
            pay_amount: 120_000,
            currency: "INR".to_owned(),
            work_mode: WorkMode::Remote,
            location: None,
            request_deadline: now + ChronoDuration::days(1),
            expires_at: now + ChronoDuration::days(2),
            slots: 1,
        }
    }

    #[test]
    fn serializes_contract_names_and_enum_values() {
        let request = valid_job();
        let body = serde_json::to_value(request).expect("request should serialize");

        assert_eq!(body["pay_amount"], json!(120_000));
        assert_eq!(body["work_mode"], json!("REMOTE"));
        assert_eq!(body["duration"]["unit"], json!("HOUR"));
        assert!(body.get("recruiter_id").is_none());
    }

    #[test]
    fn ignores_recruiter_id_supplied_in_the_request_body() {
        let mut body = serde_json::to_value(valid_job()).expect("request should serialize");
        body["recruiter_id"] = json!("someone-else");

        let parsed: CreateJobRequest =
            serde_json::from_value(body).expect("extra owner field is not part of the input");

        assert!(parsed.validate().is_ok());
        assert!(
            serde_json::to_value(parsed)
                .expect("request should serialize")
                .get("recruiter_id")
                .is_none()
        );
    }

    #[test]
    fn rejects_on_site_jobs_without_a_location() {
        let mut request = valid_job();
        request.work_mode = WorkMode::OnSite;
        request.location = None;

        assert!(request.validate().is_err());
    }

    #[test]
    fn rejects_expiry_before_the_request_deadline() {
        let mut request = valid_job();
        request.expires_at = request.request_deadline;

        assert!(request.validate().is_err());
    }

    #[test]
    fn ratings_accept_only_one_to_five_stars() {
        for rating in 1..=5 {
            assert!(SubmitAssignmentRatingRequest { rating }.validate().is_ok());
        }
        for rating in [0, 6] {
            assert!(SubmitAssignmentRatingRequest { rating }.validate().is_err());
        }
    }

    #[test]
    fn requesting_changes_requires_feedback() {
        let request = ReviewWorkSubmissionRequest {
            decision: WorkSubmissionDecision::RequestChanges,
            feedback: None,
        };
        assert!(request.validate().is_err());

        let request = ReviewWorkSubmissionRequest {
            decision: WorkSubmissionDecision::RequestChanges,
            feedback: Some("Please add the requested details.".to_owned()),
        };
        assert!(request.validate().is_ok());
    }
}
