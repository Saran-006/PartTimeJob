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
and Docker build contexts. Do not commit or email it. For EC2 deployment, the
workflow syncs the configured GitHub Actions environment values to AWS Systems
Manager Parameter Store as individual standard `SecureString` parameters. EC2
retrieves them by path and writes a mode-600 `.env` before starting Compose; the
secret values are not embedded in SSM Run Command payloads. There is no Secrets
Manager ARN to configure.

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
in AWS, configure both as GitHub Actions secrets so the deployment can sync
them to Parameter Store. Configure Stripe to send the
`checkout.session.completed`, `checkout.session.expired`, and
`checkout.session.async_payment_failed` events to
`https://<public-frontend-host>/webhooks/stripe`. The frontend Nginx proxy
routes that raw webhook request to PaymentService.

The frontend Nginx image serves HTTP on port 80. Terminate TLS at the AWS
ingress/load balancer or other deployment edge, and restrict public access
using that platform's network controls. The Compose stack publishes only the
frontend port; backend REST and gRPC ports stay on the private Compose network.
Locally, the frontend port binds to loopback. For AWS, set
`FRONTEND_BIND_ADDRESS=0.0.0.0` (as the deployment workflow does), and allow
inbound port 80 only from the TLS edge/load balancer security group.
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

## AWS EC2 continuous deployment

`.github/workflows/ci-ecr.yml` runs the service tests, builds and pushes the
five SHA-tagged ECR images, then deploys that exact commit to EC2 through Systems
Manager. It uses `compose.yaml` plus `docker-compose.prod.yml`; the production
gateway is the `nginx` Compose service and pulls the ECR `frontend` image.

Set the GitHub Actions variables `AWS_REGION`, `AWS_ACCOUNT_ID`, `AWS_ROLE_ARN`,
and `EC2_INSTANCE_ID`; `DEPLOY_DIR` and `SSM_ENV_PARAMETER_PREFIX` are optional.
Configure `ECR_REPOSITORY` as a GitHub Actions secret containing the full ECR
repository URI, or use `ECR_PREFIX` as a variable containing only the repository
name. `AWS_ACCOUNT_ID` must match the account in a full ECR URI and is used to
construct the registry when only a repository name is configured. For a full
URI, the workflow uses its region for image pushes/pulls; if the ECR account
differs from the assumed role's account, grant that role cross-account access
in the ECR repository policy. All five images share that repository and use
service-specific tags such as `<commit-sha>-auth-service` and
`frontend-latest`. Configure sensitive values as GitHub Actions **secrets**,
not variables: `AUTH_DB_URL`, `AUTH_DB_PASSWORD`, `JWT_SECRET`, `CHAT_DB_URL`,
`CHAT_DB_PASSWORD`, `CHAT_INTERNAL_TOKEN`, `MARKET_DATABASE_URL`,
`MARKET_GATEWAY_SECRET`, `PAYMENT_SERVICE_SECRET`, `PAYMENT_DATABASE_URL`,
`PAYMENT_DB_PASSWORD`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`.
Configure non-sensitive settings as GitHub Actions variables. Put them at
repository scope or on the `partTime` environment. The deploy job uses the
`partTime` environment; values scoped only to another environment are not
available to it. Sensitive values are read only from the `secrets` context so
they remain masked in Actions logs. The sync step validates required settings
and writes all Compose inputs under `/parttimejob/partTime` by default; override
this with `SSM_ENV_PARAMETER_PREFIX` if desired.

The EC2 instance must be an SSM managed instance with an instance profile that
can pull from ECR and call `ssm:GetParametersByPath` for the configured
parameter path. On first deployment, the workflow bootstraps `git`, Docker, the
AWS CLI, Python 3, `curl`, and Docker Compose on apt-, dnf-, or yum-based
Linux, starts Docker, and clones this public repository into `DEPLOY_DIR`.
Subsequent deployments fetch and check out the requested commit there. Ensure
the instance can reach package repositories, GitHub, ECR, and the SSM endpoints.
Images are pulled one at a time to limit load on small instances; failed pulls
report disk usage to help distinguish storage exhaustion from registry errors.
If Compose startup fails, deployment output includes recent Market Service logs
with configured passwords, tokens, secrets, and URLs redacted.
The GitHub OIDC role needs ECR push, `ssm:PutParameter` and
`ssm:DeleteParameter` for that path, and SSM send-command/read-command
permissions. Scope the parameter permissions to
`arn:aws:ssm:<region>:<account-id>:parameter/parttimejob/partTime/*`. Grant KMS
permissions as needed if using a customer-managed key instead of the default
SSM key. Its trust policy must allow the `main` branch
subject for image publishing and the `partTime` environment subject for
deployment. Restrict the GitHub `partTime` environment to the `main` branch
and configure approval protection if desired.

The workflow polls the SSM command for up to 15 minutes and prints its final
status and output. The target instance must be Running and Online in Systems
Manager before deployment.
