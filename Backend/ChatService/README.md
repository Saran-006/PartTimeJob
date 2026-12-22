# ChatService

Provides real-time chat and notifications between users.
Manages presence and real-time updates for connected clients.

## Local setup

AuthService and ChatService share the Singapore Render database. Copy `.env.example`
to `.env`, set its database credentials and service tokens, then run `mvn spring-boot:run`
from this directory. The classpath `schema.sql` initializes chat and report tables
idempotently before Hibernate validates the schema. `database/chat_service.sql` is
the equivalent full schema for manual initialization.

Start AuthService before ChatService if you need AuthService's API. Keep
`CHAT_INTERNAL_TOKEN` synchronized with MarketService.

## Reports and dispute tickets

All `/api/reports` routes require a valid participant JWT. Set comma-separated admin subject IDs with `REPORT_ADMIN_USER_IDS`. ChatService obtains trusted assignment context from MarketService using `CHAT_INTERNAL_TOKEN`; settlement uses `PAYMENT_SERVICE_URL` and `PAYMENT_SERVICE_TOKEN`.

* `POST /api/reports` — `{ "assignment_id", "type", "subject", "description" }`. Types: `UNCLEAR_REWORK`, `RECRUITER_NON_RESPONSE`, `RECRUITER_UNFAIRNESS`, `UNABLE_TO_COMPLETE`. Report types, roles, assignment status and submission evidence are checked against MarketService context; unclear rework requires a clarification message in the assignment chat, while recruiter non-response requires an expired chat, no work submission, a recruiter-authored chat message, and no worker reply to the latest recruiter message. Unfairness reports require a pending-review or changes-requested submission.
* `GET /api/reports` — `{ "items": ReportSummary[], "is_admin": boolean, "review_queue": ReportSummary[] }`. `items` contains the caller's participant history; `review_queue` is populated only for configured admins.
* `GET /api/reports/{id}` — `{ "report": ReportSummary, "evidence_snapshot": object, "events": ReportEvent[], "is_admin": boolean, "progress_percent": number }`.
* `POST /api/reports/{id}/messages` — `{ "message" }`; response `{ "event": ReportEvent }`. Participant replies resume `UNDER_REVIEW` after `AWAITING_RESPONSE`.
* Admin only: `POST /api/reports/{id}/review` with `{ "action": "START_REVIEW" | "REQUEST_INFO", "message" }`; `POST /api/reports/{id}/decision` with `{ "outcome", "reason" }`. Outcomes are `FULL_WORKER_PAY`, `HALF_WORKER_PAY`, and `NO_WORKER_PAY`.

`ReportSummary` includes `id`, `assignment_id`, `type`, `subject`, `status`, `outcome`, `decision_reason`, `worker_payout_amount`, `refund_amount`, `created_at`, `updated_at`, `reporter_id`, and `respondent_id`. Events have `id`, `event_type`, `actor_id`, `message`, and `created_at`. Ticket evidence, messages, state changes, decision intent and settlement amounts are persisted by ChatService.

Ticket `progress_percent` is workflow progress: 0 while open, 50 during review or awaiting a participant response, and 100 once resolved. The evidence snapshot includes the MarketService context and up to the latest 200 assignment-chat messages at report creation.
