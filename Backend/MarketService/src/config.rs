use std::{env, net::SocketAddr};

use tonic::transport::Endpoint;

#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    pub app_address: SocketAddr,
    pub gateway_secret: String,
    pub payment_service_secret: String,
    pub jwt_secret: String,
    pub grpc_address: SocketAddr,
    pub gateway_grpc_address: String,
    pub chat_internal_token: String,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let database_url = required("DATABASE_URL")?;
        let gateway_secret = required("MARKET_GATEWAY_SECRET")?;
        let payment_service_secret = required("PAYMENT_SERVICE_SECRET")?;
        let jwt_secret = required("JWT_SECRET")?;
        let gateway_grpc_address = env::var("GATEWAY_GRPC_ADDRESS")
            .unwrap_or_else(|_| "127.0.0.1:9090".to_owned());
        Endpoint::from_shared(format!("http://{gateway_grpc_address}"))
            .map_err(|error| format!("GATEWAY_GRPC_ADDRESS must be a valid address: {error}"))?;
        let chat_internal_token = env::var("CHAT_INTERNAL_TOKEN").unwrap_or_default();
        let app_address = env::var("APP_ADDRESS")
            .unwrap_or_else(|_| "127.0.0.1:8082".to_owned())
            .parse()
            .map_err(|error| format!("APP_ADDRESS must be a valid socket address: {error}"))?;
        let grpc_address = env::var("GRPC_ADDRESS")
            .unwrap_or_else(|_| "127.0.0.1:9082".to_owned())
            .parse()
            .map_err(|error| format!("GRPC_ADDRESS must be a valid socket address: {error}"))?;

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
            grpc_address,
            gateway_grpc_address,
            chat_internal_token,
        })
    }
}

fn required(name: &'static str) -> Result<String, String> {
    env::var(name).map_err(|_| format!("required environment variable {name} is missing"))
}
