# PaymentService

Spring Boot demo payment service for the recruiter selection flow. It records a simulated payment only; it is not connected to a payment provider and does not move real money.

## Database

PaymentService shares the Oregon Render database with MarketService. Copy
`.env.example` to `.env` and set its database credentials and shared service secrets.
The classpath `schema.sql` creates the `payment_service` schema and its tables on
startup; Hibernate validates the resulting schema. `database/payment_service.sql`
remains available for manual initialization or updates.

To apply the full SQL script manually from the repository root:

```powershell
psql "host=127.0.0.1 port=5005 dbname=market_db user=postgres" -f database\payment_service.sql
```

## Run locally

Run MarketService on port `8082` and AuthService on port `8081` first. From this directory:

```powershell
mvn spring-boot:run
```

`JWT_SECRET` must match AuthService. `PAYMENT_SERVICE_SECRET` must match
MarketService. Do not commit `.env` or its secrets.

For QR scanning from a phone or another computer, set `PAYMENT_CHECKOUT_BASE_URL` to this machine's reachable LAN address, for example `http://192.168.1.20:8083`, and allow inbound connections to port `8083`. The default loopback URL is only reachable on the same machine.

## Flow

1. The authenticated frontend creates a payment with `POST /api/payments` and a `selection_id`.
2. PaymentService verifies the pending selection directly with MarketService and returns a checkout URL.
3. The frontend renders that URL as a QR code and polls `GET /api/payments/{id}`.
4. The public demo checkout page records a simulated payment and calls MarketService's authenticated internal success endpoint. MarketService then accepts the worker and provisions the chat.

Pending payment records retain the job, request, recruiter, and worker IDs, so refreshing the applicants page can restore the in-progress selection from MarketService and reopen its existing payment. Payment success is committed in one database transaction per service: MarketService atomically records acceptance, assignment, and its outbox event; PaymentService records success and its ledger transaction only after MarketService confirms. Repeated confirmation for the same payment ID is idempotent, allowing retry if a response is lost between services.

After work reports are reviewed, the internal `POST /internal/reports/settle` endpoint records the admin-selected outcome against the succeeded payment for a `selection_id`. Send `X-Payment-Service-Token` with the configured `app.payment.service-token` (`PAYMENT_SERVICE_SECRET`) and a JSON body containing `selection_id`, `report_id`, `outcome`, and `reason`. Outcomes are `FULL_WORKER_PAY` (full payout, no refund), `HALF_WORKER_PAY` (floor of half to the worker, remainder refunded), and `NO_WORKER_PAY` (full refund). The response contains `payment_id`, `report_id`, `outcome`, `worker_payout_amount`, `refund_amount`, and `settlement_status`. Repeating the same report and outcome is safe; a different settlement for an already settled payment is rejected. Payout and refund entries are demo ledger records only, not bank transfers; zero-value entries are omitted.

The checkout page is public by design so it can be opened from the QR code. Keep this demo service on a trusted development network.

Run the focused service tests with `mvn test`.
