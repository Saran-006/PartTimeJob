# Render PostgreSQL deployment

This project uses Render-hosted PostgreSQL as an external dependency. Docker
Compose does not create a PostgreSQL container; backend services connect to the
configured Render database over TLS.

## Configure the database

Store connection details in the deployment environment or an untracked local
`.env` file. Never commit database credentials or paste them into source files.
Use the Render external connection URL when connecting from outside Render and
retain `sslmode=require` so connections use TLS.

The Compose configuration expects:

| Service | Database URL variable | Credentials |
| --- | --- | --- |
| AuthService | `AUTH_DB_URL` | `AUTH_DB_USERNAME`, `AUTH_DB_PASSWORD` |
| ChatService | `CHAT_DB_URL` | Uses the AuthService credentials |
| MarketService | `MARKET_DATABASE_URL` | Credentials are included in the PostgreSQL URL |
| PaymentService | `PAYMENT_DB_URL` | `MARKET_DB_USERNAME`, `MARKET_DB_PASSWORD` |

AuthService and ChatService can share a database; MarketService and
PaymentService can share another, as shown in the root `.env.example`. If using
a different arrangement, make each URL and credential point to the intended
database and verify the required database/schema permissions before starting
the services. The `DATABASE_URL` values used by MarketService and PaymentService
are intentionally separate from `AUTH_DB_URL`.

## Schema and migration behavior

- MarketService applies versioned SQLx migrations from
  `Backend/MarketService/migrations` before it starts listening. A migration
  failure prevents the service from becoming ready.
- AuthService, ChatService, and PaymentService execute their idempotent
  classpath `schema.sql` on startup. Hibernate then validates the schema; it
  does not generate schema changes.
- `database/postgres.sql` is a consolidated development schema, not the
  production migration entry point. Do not apply it as a production upgrade.

Before a deployment that changes database schema, take a Render backup and
review the service-specific migration or `schema.sql` change. Prefer
backward-compatible changes so the old and new application versions can both
run during rollout or rollback. Deploy the migration-owning service and verify
its health before directing frontend traffic to the new version. For changes
that cannot safely run at application startup, schedule a maintenance window
and apply a reviewed SQL migration using the Render external connection; do not
run schema changes from an unreviewed local copy.

## Deploy and verify

1. Rotate any database password or service token that has been disclosed, and
   update the affected Render/AWS environment variables. Do not put the
   replacement value in Git.
2. Set all required database URLs, credentials, service secrets, and
   `FRONTEND_ORIGINS` in the deployment environment. Set `FRONTEND_ORIGINS` to
   exact origins such as `https://app.example.com`; do not include paths, a
   trailing slash, or `*`. Leave it empty when all browser traffic is
   same-origin via Nginx.
3. Build and deploy the current images with the production Compose overlay.
   Backend services are not published on host ports. Expose only the TLS
   ingress and keep backend/gRPC ports private.
4. Check `docker compose ps` and confirm each backend is healthy before
   routing user traffic. An image health check includes a live PostgreSQL query,
   and Compose waits for those checks before starting the frontend.

Render must permit the deployment host to connect to the database endpoint.
If the database's network controls restrict inbound connections, allow only
the deployment host's stable outbound IP. Keep `sslmode=require` enabled and
avoid printing resolved Compose configuration because it contains environment
values.
