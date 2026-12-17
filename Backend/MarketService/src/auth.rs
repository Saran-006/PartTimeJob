use axum::http::{HeaderMap, header::AUTHORIZATION};
use subtle::ConstantTimeEq;

use crate::{error::ApiError, state::AppState};

#[derive(Clone)]
pub struct UserIdentity {
    pub id: String,
    pub role: Option<String>,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub bio: String,
    pub skills: Vec<String>,
}

pub fn optional_user(
    headers: &HeaderMap,
    state: &AppState,
) -> Result<Option<UserIdentity>, ApiError> {
    let Some(token) = bearer_token(headers)? else {
        return Ok(None);
    };

    if !matches_secret(token, &state.config.gateway_secret) {
        return Err(ApiError::unauthorized());
    }

    let id = header_text(headers, "x-user-id")
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(ApiError::unauthorized)?;

    Ok(Some(UserIdentity {
        id,
        role: header_text(headers, "x-user-role"),
        display_name: header_text(headers, "x-user-display-name")
            .unwrap_or_else(|| "PartTimeJobs user".to_owned()),
        avatar_url: header_text(headers, "x-user-avatar-url"),
        bio: header_text(headers, "x-user-bio").unwrap_or_default(),
        skills: header_text(headers, "x-user-skills")
            .map(|skills| {
                skills
                    .split(',')
                    .map(str::trim)
                    .filter(|skill| !skill.is_empty())
                    .map(str::to_owned)
                    .collect()
            })
            .unwrap_or_default(),
    }))
}

pub fn required_user(headers: &HeaderMap, state: &AppState) -> Result<UserIdentity, ApiError> {
    optional_user(headers, state)?.ok_or_else(ApiError::unauthorized)
}

pub fn require_role(user: &UserIdentity, role: &str) -> Result<(), ApiError> {
    if user.role.as_deref() == Some(role) {
        Ok(())
    } else {
        Err(ApiError::forbidden())
    }
}

pub fn verify_payment_service(headers: &HeaderMap, state: &AppState) -> Result<(), ApiError> {
    let token = headers
        .get("x-payment-service-token")
        .and_then(|value| value.to_str().ok())
        .ok_or_else(ApiError::unauthorized)?;

    if matches_secret(token, &state.config.payment_service_secret) {
        Ok(())
    } else {
        Err(ApiError::unauthorized())
    }
}

fn bearer_token(headers: &HeaderMap) -> Result<Option<&str>, ApiError> {
    let Some(header) = headers.get(AUTHORIZATION) else {
        return Ok(None);
    };
    let value = header.to_str().map_err(|_| ApiError::unauthorized())?;
    let Some(token) = value.strip_prefix("Bearer ") else {
        return Err(ApiError::unauthorized());
    };
    if token.is_empty() {
        return Err(ApiError::unauthorized());
    }
    Ok(Some(token))
}

fn header_text(headers: &HeaderMap, name: &'static str) -> Option<String> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned)
}

fn matches_secret(provided: &str, expected: &str) -> bool {
    provided.len() == expected.len() && bool::from(provided.as_bytes().ct_eq(expected.as_bytes()))
}
