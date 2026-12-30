# Docker Compose

Configure the single Git-ignored `./.env` at the repository root, then run all
services from that directory:

```powershell
docker compose up -d --build
docker compose ps
```

Compose reads the root `.env` automatically and maps its namespaced database
settings into each service. `JWT_SECRET`, `CHAT_INTERNAL_TOKEN`, and
`PAYMENT_SERVICE_SECRET` are each defined once and shared only with the
services that need them. Payment, Chat, and Market use `nginx:9090` for their
internal gRPC gateway address. Backend ports are loopback-only; Nginx publishes
only `127.0.0.1:80`.

`AUTH_SQL_INIT_MODE`, `CHAT_SQL_INIT_MODE`, and `PAYMENT_SQL_INIT_MODE` default
to `never`, so startup uses the existing database schemas rather than running
the services' `schema.sql` files. MarketService continues to apply its versioned
migrations.

The root `.env` contains live credentials in plaintext and is excluded from Git
and Docker build contexts. Do not commit or email it. For AWS, store secrets in
AWS Secrets Manager and map the same shared values into the corresponding
service task definitions.

Use `docker compose down` to stop the stack. The Docker Compose configuration
does not start a local database; service database URLs in `.env` point to the
configured Render databases.

| Image | Container port |
| --- | ---: |
| `parttimejob/auth-service:central-env` | 8081 |
| `parttimejob/market-service:central-env` | 8082 |
| `parttimejob/payment-service:central-env` | 8083 |
| `parttimejob/chat-service:central-env` | 8084 |
| `parttimejob/frontend:central-env` | 80 |

The frontend image includes Nginx for the SPA and same-origin API/WebSocket
proxying. Nginx renders `docker/nginx-frontend.conf` from a template at
container startup. Override these root `.env` variables to route through
different service DNS names or hosts; values are `host:port` without a URL
scheme:

| Variable | Default |
| --- | --- |
| `AUTH_SERVICE_UPSTREAM` | `auth-service:8081` |
| `MARKET_SERVICE_UPSTREAM` | `market-service:8082` |
| `PAYMENT_SERVICE_UPSTREAM` | `payment-service:8083` |
| `CHAT_SERVICE_UPSTREAM` | `chat-service:8084` |
| `AUTH_GRPC_UPSTREAM` | `auth-service:9081` |
| `MARKET_GRPC_UPSTREAM` | `market-service:9082` |
| `PAYMENT_GRPC_UPSTREAM` | `payment-service:9083` |
| `CHAT_GRPC_UPSTREAM` | `chat-service:9084` |

The defaults are suitable for the local Docker network. In AWS, set these
variables to the internal service DNS names or load-balancer hostnames and
ports. Keep `FRONTEND_REACT_APP_API_HOST` empty for same-origin API calls
through Nginx.

Java images bind to `0.0.0.0` in their containers. PaymentService receives
`STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` from the root `.env` locally;
in AWS, store both in AWS Secrets Manager. Configure Stripe to send the
`checkout.session.completed`, `checkout.session.expired`, and
`checkout.session.async_payment_failed` events to
`https://<public-frontend-host>/webhooks/stripe`. The frontend Nginx proxy
routes that raw webhook request to PaymentService.

The frontend Nginx image serves HTTP on port 80. Terminate TLS at the AWS
ingress/load balancer or other deployment edge, and restrict public access
using that platform's network controls. The Compose stack publishes only the
frontend port; backend REST and gRPC ports stay on the private Compose network.
Allow inbound traffic only to the TLS edge (and the frontend port when serving
HTTP directly). Do not expose backend ports or the gRPC gateway to the internet.

Set `FRONTEND_ORIGINS` to a comma-separated list of exact browser origins
(scheme, hostname, and optional port; no path, trailing slash, or `*`). It is
shared by the REST services and ChatService's WebSocket endpoint. An empty value
disables cross-origin browser access; same-origin traffic through Nginx does
not require CORS.

Image health checks call each service's `/health` endpoint. The backend checks
also verify their PostgreSQL connection, and Compose waits until all backends
are healthy before starting the frontend. PostgreSQL is external (for example,
Render); Compose does not start a local database. See [Render PostgreSQL deployment](../docs/render-postgres-deployment.md)
for database setup, schema initialization, and deployment steps.
