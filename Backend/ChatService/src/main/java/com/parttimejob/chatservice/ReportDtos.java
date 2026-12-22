package com.parttimejob.chatservice;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

record ReportContext(
        String assignment_id,
        String selection_id,
        String job_id,
        String worker_id,
        String recruiter_id,
        String assignment_status,
        String submission_status,
        Instant submitted_at,
        Instant confirmed_at,
        String chat_id,
        Instant chat_expires_at,
        String submission_summary,
        String proof_photo_url
) {}

record CreateReportRequest(String assignment_id, String type, String subject, String description) {}
record ReportMessageRequest(String message) {}
record ReviewRequest(String action, String message) {}
record DecisionRequest(String outcome, String reason) {}
record ReportMessageView(String id, String sender_id, String message, Instant created_at) {}
record ReportEventView(String id, String event_type, String actor_id, String message, Instant created_at) {}
record SettlementRequest(String selection_id, String report_id, String outcome, String reason) {}
record MarketReportOpenRequest(String assignment_id, String report_id) {}
record SettlementResponse(
        String payment_id,
        String outcome,
        BigDecimal worker_payout_amount,
        BigDecimal refund_amount,
        String settlement_status
) {}
record ReportMarketResolveRequest(String assignment_id, String report_id, String outcome) {}

record ReportListItem(
        String id,
        String assignment_id,
        String type,
        String subject,
        String status,
        String outcome,
        String decision_reason,
        BigDecimal worker_payout_amount,
        BigDecimal refund_amount,
        Instant created_at,
        Instant updated_at,
        String reporter_id,
        String respondent_id
) {}

record ReportDetails(
        ReportListItem report,
        Map<String, Object> evidence_snapshot,
        List<ReportEventView> events,
        boolean is_admin,
        int progress_percent
) {}
