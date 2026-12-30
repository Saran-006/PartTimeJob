use std::time::Duration;

use chrono::{DateTime, Utc};
use tonic::{Request, transport::Channel};

use crate::{
    config::Config,
    error::ApiError,
    grpc::{
        chat_service_client::ChatServiceClient,
        CreateChatRequest,
    },
};

pub async fn create_chat(
    client: &ChatServiceClient<Channel>,
    config: &Config,
    job_id: &str,
    recruiter_id: &str,
    worker_id: &str,
    expires_at: DateTime<Utc>,
) -> Result<String, ApiError> {
    if config.chat_internal_token.trim().is_empty() {
        return Err(ApiError::service_unavailable(
            "ChatService authentication is not configured.",
        ));
    }

    let mut request = Request::new(CreateChatRequest {
        job_id: job_id.to_owned(),
        user_one_id: recruiter_id.to_owned(),
        user_two_id: worker_id.to_owned(),
        expires_at_epoch_ms: expires_at.timestamp_millis(),
    });
    request.set_timeout(Duration::from_secs(20));
    request.metadata_mut().insert(
        "x-internal-token",
        config
            .chat_internal_token
            .parse()
            .map_err(|_| ApiError::service_unavailable("ChatService token is invalid."))?,
    );
    let response = client
        .clone()
        .create_chat(request)
        .await
        .map_err(|error| {
            tracing::error!(%error, "ChatService request failed");
            ApiError::service_unavailable("Could not create the assignment chat.")
        })?;

    let response = response.into_inner();
    if response.chat_id.trim().is_empty() {
        return Err(ApiError::service_unavailable(
            "ChatService returned an empty chat ID.",
        ));
    }

    Ok(response.chat_id)
}
