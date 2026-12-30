# MarketService

MarketService manages job discovery, recruiter requests, worker selection, and assignment records for PartTimeJobs.
It uses Axum for HTTP routes, SQLx for direct PostgreSQL queries, and a small set of modules that keep each responsibility easy to follow.

## Run locally

Configure the root `./.env` and start MarketService from the repository root:

```powershell
docker compose up -d --build market-service nginx
```

Compose supplies MarketService's database and service settings, including the
shared `JWT_SECRET`, `CHAT_INTERNAL_TOKEN`, and `PAYMENT_SERVICE_SECRET`.

## Test endpoints

With MarketService running, verify read-only endpoints:

```powershell
python .\test_endpoints.py
```

To test job creation and mutations, run:

```powershell
python .\test_endpoints.py --full
```

## Seed demo data

For local development, point `DATABASE_URL` at your local database before populating it
with rerunnable sample jobs and worker requests:

```powershell
$env:PGPASSWORD='psql123'
& 'D:\myapp\psql\bin\psql.exe' --host=127.0.0.1 --port=5005 --username=postgres --dbname=market_db --file=scripts\seed-data.sql
```

The service applies versioned SQL migrations at startup and listens on
`0.0.0.0:8082` in Docker. Configure its address with `MARKET_APP_ADDRESS`.
Run `cargo test` for the unit tests and `cargo fmt --check` to verify formatting.

## Trust boundary

User routes expect the trusted API gateway to validate the user's session, then send `Authorization: Bearer <MARKET_GATEWAY_SECRET>` plus `x-user-id`, `x-user-role`, and optional public-profile headers. The gateway must overwrite these headers and prevent direct untrusted access to MarketService. The service does not accept user IDs from JSON bodies.

The internal payment callback uses `x-payment-service-token: <PAYMENT_SERVICE_SECRET>`. Only PaymentService should have this secret.
After a payment is confirmed, MarketService asks ChatService to create a recruiter-worker chat. `CHAT_SERVICE_URL` defaults to `http://127.0.0.1:8084`; the chat expires at the job's estimated work duration plus three hours.
The same `CHAT_INTERNAL_TOKEN` authenticates ChatService's internal assignment-report context and adjudication callbacks. A resolved report closes the assignment and job; any assignment handled by a report is ineligible for ratings.

## Routes

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness check |
| GET, POST | `/api/jobs` | Search jobs and create a recruiter job |
| GET, PATCH | `/api/jobs/{job_id}` | Read or update a job |
| POST | `/api/jobs/{job_id}/close` | Cancel an open job |
| GET, POST | `/api/jobs/{job_id}/requests` | Review requests or request a job |
| POST | `/api/jobs/{job_id}/selections` | Select a worker; creates a 60-minute pending-payment selection |
| GET | `/api/notifications` | List the signed-in user's recent application and selection notifications |
| POST | `/api/notifications/{notification_id}/read` | Mark one of the signed-in user's notifications as read |
| GET | `/api/users/me/active-jobs?role=WORKING\|RECRUITING` | List a user's active jobs |
| GET | `/api/users/me/job-history` | List completed or cancelled assignments |
| GET | `/api/users/me/assignments` | List assignments and each participant's completion/rating state |
| GET | `/api/users/me/work-submissions` | List work submissions for jobs owned by the recruiter |
| POST | `/api/assignments/{assignment_id}/submission` | Submit a work summary and proof photo after half the estimated duration |
| POST | `/api/assignments/{assignment_id}/review` | Approve a submission or request changes with feedback |
| POST | `/api/assignments/{assignment_id}/complete` | Confirm completion as a participant; both confirmations complete the assignment and job |
| POST | `/api/assignments/{assignment_id}/rating` | Submit or update a 1–5 star rating after both participants confirm completion |
| GET | `/api/assignments/{assignment_id}` | Read assignment details for a participant |
| GET | `/api/users/{user_id}/rating` | Read a public rating average and rating count |
| POST | `/internal/payments/succeeded` | Confirm a verified PaymentService event |
| GET | `/internal/assignments/{assignment_id}/report-context` | Provide ChatService trusted assignment, deadline, and work-evidence context |
| POST | `/internal/reports/open` | Lock an active assignment while a ticket is reviewed |
| POST | `/internal/reports/resolve` | Close the assignment and job with the admin's settlement outcome |

Amounts are integer paise and the only supported currency is INR. Success responses follow the payload shapes in the project API specification; errors use a shared `success: false` envelope.

Ratings are stored per completed assignment and participant. Public averages include all ratings received; users with no ratings have an average and count of zero. The new schema is applied by the existing startup migration runner.

Workers can submit a summary and an image (JPG, PNG, WebP, or GIF, up to 1 MB) once half the job's estimated duration has passed. Recruiters review submissions from Account → Recruited jobs. Approval confirms the recruiter's completion; the worker's submission is their confirmation. Requesting changes requires feedback and lets the worker resubmit.

Payment confirmation, assignment creation, and the `assignment.confirmed` outbox event are committed in one database transaction. A dispatcher can deliver the durable event to ChatService once its internal delivery endpoint is agreed. The service never marks a worker accepted before the signed internal payment event is verified.

Application creation, withdrawal, selection, payment confirmation, and rejection
notifications are stored in the same transaction as their corresponding state
changes. Notification reads are scoped to the authenticated user.
