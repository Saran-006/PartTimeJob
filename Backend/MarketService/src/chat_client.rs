use std::time::Duration;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::{config::Config, error::ApiError};

#[derive(Serialize)]
struct CreateChatRequest<'a> {
    job_id: &'a str,
    user_one_id: &'a str,
    user_two_id: &'a str,
    expires_at: DateTime<Utc>,
}

#[derive(Deserialize)]
struct CreateChatResponse {
    chat_id: String,
}

pub async fn create_chat(
    client: &reqwest::Client,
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

    let url = format!(
        "{}/internal/chats",
        config.chat_service_url.trim_end_matches('/')
    );
    let response = client
        .post(url)
        .header("X-Internal-Token", &config.chat_internal_token)
        .json(&CreateChatRequest {
            job_id,
            user_one_id: recruiter_id,
            user_two_id: worker_id,
            expires_at,
        })
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .map_err(|error| {
            tracing::error!(%error, "ChatService request failed");
            ApiError::service_unavailable("Could not create the assignment chat.")
        })?;

    if !response.status().is_success() {
        tracing::error!(status = %response.status(), "ChatService rejected chat creation");
        return Err(ApiError::service_unavailable(
            "Could not create the assignment chat.",
        ));
    }

    let response: CreateChatResponse = response.json().await.map_err(|error| {
        tracing::error!(%error, "ChatService returned an invalid chat response");
        ApiError::service_unavailable("ChatService returned an invalid chat response.")
    })?;
    if response.chat_id.trim().is_empty() {
        return Err(ApiError::service_unavailable(
            "ChatService returned an empty chat ID.",
        ));
    }

    Ok(response.chat_id)
}
