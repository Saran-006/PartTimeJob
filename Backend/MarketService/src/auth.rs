use axum::http::{HeaderMap, header::AUTHORIZATION};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use hmac::{Hmac, Mac};
use serde_json::Value;
use sha2::Sha256;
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

    if matches_secret(token, &state.config.gateway_secret) {
        let id = header_text(headers, "x-user-id")
            .filter(|value| !value.trim().is_empty())
            .ok_or_else(ApiError::unauthorized)?;

        return Ok(Some(UserIdentity {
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
        }));
    }

    if !verify_jwt(token, &state.config.jwt_secret)? {
        return Err(ApiError::unauthorized());
    }

    let claims = jwt_claims(token).ok_or_else(ApiError::unauthorized)?;
    let id = claims
        .get("sub")
        .and_then(Value::as_str)
        .ok_or_else(ApiError::unauthorized)?
        .to_owned();
    let role = claims
        .get("role")
        .and_then(Value::as_str)
        .map(str::to_owned);
    let display_name = claims
        .get("name")
        .and_then(Value::as_str)
        .or_else(|| claims.get("display_name").and_then(Value::as_str))
        .unwrap_or("PartTimeJobs user")
        .to_owned();
    let avatar_url = claims
        .get("avatar_url")
        .and_then(Value::as_str)
        .map(str::to_owned);
    let bio = claims
        .get("bio")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned();
    let skills = claims
        .get("skills")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default();

    Ok(Some(UserIdentity {
        id,
        role,
        display_name,
        avatar_url,
        bio,
        skills,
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

pub fn verify_chat_service(headers: &HeaderMap, state: &AppState) -> Result<(), ApiError> {
    let token = headers
        .get("x-internal-token")
        .and_then(|value| value.to_str().ok())
        .ok_or_else(ApiError::unauthorized)?;

    if !state.config.chat_internal_token.is_empty()
        && matches_secret(token, &state.config.chat_internal_token)
    {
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

fn jwt_claims(token: &str) -> Option<Value> {
    let mut parts = token.split('.');
    let _header = parts.next()?;
    let payload = parts.next()?;
    let _signature = parts.next()?;
    if parts.next().is_some() {
        return None;
    }

    let bytes = URL_SAFE_NO_PAD.decode(payload).ok()?;
    serde_json::from_slice(&bytes).ok()
}

fn verify_jwt(token: &str, secret: &str) -> Result<bool, ApiError> {
    let mut parts = token.split('.');
    let header = parts.next();
    let payload = parts.next();
    let signature = parts.next();
    if parts.next().is_some() {
        return Ok(false);
    }

    let (Some(header), Some(payload), Some(signature)) = (header, payload, signature) else {
        return Ok(false);
    };

    let header_bytes = URL_SAFE_NO_PAD
        .decode(header)
        .map_err(|_| ApiError::unauthorized())?;
    let header_json: Value =
        serde_json::from_slice(&header_bytes).map_err(|_| ApiError::unauthorized())?;
    if header_json.get("alg").and_then(Value::as_str) != Some("HS256") {
        return Ok(false);
    }

    let mut mac =
        Hmac::<Sha256>::new_from_slice(secret.as_bytes()).map_err(|_| ApiError::unauthorized())?;
    mac.update(format!("{header}.{payload}").as_bytes());
    let expected = mac.finalize().into_bytes();
    let provided = URL_SAFE_NO_PAD
        .decode(signature)
        .map_err(|_| ApiError::unauthorized())?;
    if provided.len() != expected.len()
        || bool::from(provided.as_slice().ct_eq(expected.as_slice())) == false
    {
        return Ok(false);
    }

    let claims = jwt_claims(token).ok_or_else(ApiError::unauthorized)?;
    let expiration = claims
        .get("exp")
        .and_then(Value::as_i64)
        .ok_or_else(ApiError::unauthorized)?;
    let now = chrono::Utc::now().timestamp();
    if expiration < now {
        return Ok(false);
    }

    Ok(true)
}
