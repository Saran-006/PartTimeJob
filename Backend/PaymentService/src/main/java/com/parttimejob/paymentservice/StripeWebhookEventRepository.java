package com.parttimejob.paymentservice;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class StripeWebhookEventRepository {
    private final JdbcTemplate jdbcTemplate;

    public StripeWebhookEventRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public boolean record(String eventId, String paymentId, String eventType, String payload) {
        return jdbcTemplate.update(
                "INSERT INTO payment_service.payment_webhook_event " +
                        "(id, provider_event_id, payment_id, event_type, payload) " +
                        "VALUES (?, ?, ?, ?, CAST(? AS jsonb)) " +
                        "ON CONFLICT (provider_event_id) DO NOTHING",
                eventId,
                eventId,
                paymentId,
                eventType,
                payload
        ) == 1;
    }

    public void markProcessed(String eventId) {
        jdbcTemplate.update(
                "UPDATE payment_service.payment_webhook_event SET processed_at = NOW() " +
                        "WHERE provider_event_id = ?",
                eventId
        );
    }
}
