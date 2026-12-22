use std::{env, net::SocketAddr};

#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    pub app_address: SocketAddr,
    pub gateway_secret: String,
    pub payment_service_secret: String,
    pub jwt_secret: String,
    pub chat_service_url: String,
    pub chat_internal_token: String,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let database_url = required("DATABASE_URL")?;
        let gateway_secret = required("MARKET_GATEWAY_SECRET")?;
        let payment_service_secret = required("PAYMENT_SERVICE_SECRET")?;
        let jwt_secret = required("JWT_SECRET")?;
        let chat_service_url =
            env::var("CHAT_SERVICE_URL").unwrap_or_else(|_| "http://127.0.0.1:8084".to_owned());
        let chat_internal_token = env::var("CHAT_INTERNAL_TOKEN").unwrap_or_default();
        let app_address = env::var("APP_ADDRESS")
            .unwrap_or_else(|_| "127.0.0.1:8082".to_owned())
            .parse()
            .map_err(|error| format!("APP_ADDRESS must be a valid socket address: {error}"))?;

        if gateway_secret.len() < 32 {
            return Err("MARKET_GATEWAY_SECRET must be at least 32 characters long".to_owned());
        }
        if payment_service_secret.len() < 32 {
            return Err("PAYMENT_SERVICE_SECRET must be at least 32 characters long".to_owned());
        }
        if jwt_secret.len() < 32 {
            return Err("JWT_SECRET must be at least 32 characters long".to_owned());
        }

        Ok(Self {
            database_url,
            app_address,
            gateway_secret,
            payment_service_secret,
            jwt_secret,
            chat_service_url,
            chat_internal_token,
        })
    }
}

fn required(name: &'static str) -> Result<String, String> {
    env::var(name).map_err(|_| format!("required environment variable {name} is missing"))
}
