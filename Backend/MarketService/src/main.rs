use std::time::Duration;
use std::{error::Error, path::Path};

use market_service::{config::Config, db, grpc, router, state::AppState};
use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    load_dotenv()?;

    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let config = Config::from_env()?;
    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&config.database_url)
        .await?;

    db::run_migrations(&pool).await?;
    db::expire_stale_records(&pool).await?;

    let cleanup_pool = pool.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(60));
        loop {
            interval.tick().await;
            if let Err(error) = db::expire_stale_records(&cleanup_pool).await {
                tracing::error!(error = %error, "Failed to expire stale marketplace records");
            }
        }
    });

    let state = AppState::new(pool, config.clone());
    let grpc_state = state.clone();
    let grpc_address = config.grpc_address;
    tokio::spawn(async move {
        tracing::info!("MarketService gRPC listening on {}", grpc_address);
        if let Err(error) = tonic::transport::Server::builder()
            .add_service(grpc::market_service_server::MarketServiceServer::new(
                grpc::MarketGrpcService::new(grpc_state),
            ))
            .serve(grpc_address.into())
            .await
        {
            tracing::error!(%error, "MarketService gRPC server stopped");
        }
    });

    let app = router::build(state);
    let listener = tokio::net::TcpListener::bind(config.app_address).await?;

    tracing::info!("MarketService listening on {}", config.app_address);
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    Ok(())
}

fn load_dotenv() -> Result<(), dotenvy::Error> {
    if Path::new(".env").exists() {
        dotenvy::dotenv()?;
    }

    Ok(())
}

async fn shutdown_signal() {
    if let Err(error) = tokio::signal::ctrl_c().await {
        tracing::error!("Failed to listen for shutdown signal: {error}");
    }
}
