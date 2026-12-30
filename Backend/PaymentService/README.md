# PaymentService

Spring Boot payment service for the recruiter selection flow. It creates Stripe
hosted Checkout Sessions and confirms payments only after receiving a valid
Stripe-signed webhook.

## Database

PaymentService shares the Oregon Render database with MarketService. Configure
its namespaced database values in the root `./.env`. Compose supplies the
shared `JWT_SECRET` and `PAYMENT_SERVICE_SECRET`; `database/payment_service.sql`
remains available for intentional manual initialization or updates.

To apply the full SQL script manually from the repository root:

```powershell
psql "host=127.0.0.1 port=5005 dbname=market_db user=postgres" -f database\payment_service.sql
```

## Run locally

From the repository root, start the stack with the centralized environment:

```powershell
docker compose up -d --build
```

The root `.env` is the only local runtime configuration file. Do not commit it;
in AWS, load its secrets from AWS Secrets Manager. `STRIPE_SECRET_KEY` must
start with `sk_test_` for local testing; `STRIPE_WEBHOOK_SECRET` must start
with `whsec_`. A `pk_test_` publishable key is not a webhook signing secret.
Rotate any key shared in chat before deployment.

For local webhook testing, run Stripe CLI and forward the events to
`http://localhost:8083/webhooks/stripe`. Set `STRIPE_WEBHOOK_SECRET` to the
signing secret printed by `stripe listen`; do not use the API secret key as the
webhook signing secret. In deployment, configure Stripe to call the public
frontend host at `/webhooks/stripe`; Nginx forwards the unmodified request body
to PaymentService.

## Flow

1. The authenticated frontend creates a payment with `POST /api/payments` and a `selection_id`.
2. PaymentService verifies the pending selection with MarketService, creates a Stripe Checkout Session, and returns Stripe's hosted URL.
3. The frontend renders that URL as a QR code and polls `GET /api/payments/{id}`.
4. Stripe calls `/webhooks/stripe`. PaymentService verifies the signature against the raw request body, stores the event idempotently, validates the amount and currency, and only then asks MarketService to confirm the selection.

Authenticated users can load their transaction ledger with `GET /api/payments/transactions?page=0&limit=50`. Results are newest first, limited to payments involving the caller, and paginated with `next_page`.

Pending payment records retain the job, request, recruiter, and worker IDs, so refreshing the applicants page can restore the in-progress selection and reopen its Checkout Session. Selections remain available for 60 minutes to meet Stripe's minimum Checkout expiry window. Payment success is committed in one database transaction per service: MarketService atomically records acceptance, assignment, notifications, and its outbox event; PaymentService records success and its ledger transaction only after MarketService confirms. Stripe webhook retries are idempotent.

After work reports are reviewed, the internal `POST /internal/reports/settle` endpoint records the admin-selected outcome against the succeeded payment for a `selection_id`. Send `X-Payment-Service-Token` with the configured `app.payment.service-token` (`PAYMENT_SERVICE_SECRET`) and a JSON body containing `selection_id`, `report_id`, `outcome`, and `reason`. Outcomes are `FULL_WORKER_PAY` (full payout, no refund), `HALF_WORKER_PAY` (floor of half to the worker, remainder refunded), and `NO_WORKER_PAY` (full refund). The response contains `payment_id`, `report_id`, `outcome`, `worker_payout_amount`, `refund_amount`, and `settlement_status`. Repeating the same report and outcome is safe; a different settlement for an already settled payment is rejected. Payout and refund entries are demo ledger records only, not bank transfers; zero-value entries are omitted.

The `/checkout/{paymentId}` endpoint redirects to Stripe's hosted Checkout URL.
Never mark a payment successful from a browser redirect; only the verified
webhook can do that.

Run the focused service tests with `mvn test`.
