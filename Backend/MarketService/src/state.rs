use std::sync::Arc;

use sqlx::PgPool;
use tonic::transport::{Channel, Endpoint};

use crate::{config::Config, grpc::chat_service_client::ChatServiceClient};

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub chat_client: ChatServiceClient<Channel>,
    pub config: Arc<Config>,
}

impl AppState {
    pub fn new(pool: PgPool, config: Config) -> Self {
        let endpoint = Endpoint::from_shared(format!(
            "http://{}",
            config.gateway_grpc_address
        ))
        .expect("GATEWAY_GRPC_ADDRESS was validated by Config::from_env");
        Self {
            pool,
            chat_client: ChatServiceClient::new(endpoint.connect_lazy()),
            config: Arc::new(config),
        }
    }
}
