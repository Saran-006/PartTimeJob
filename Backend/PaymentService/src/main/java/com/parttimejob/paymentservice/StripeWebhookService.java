package com.parttimejob.paymentservice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;

@Service
public class StripeWebhookService {
    private final ObjectMapper objectMapper;
    private final StripeWebhookSignature signatureVerifier;
    private final StripeWebhookEventRepository eventRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentTransactionRepository transactionRepository;
    private final MarketServiceClient marketServiceClient;
    private final String webhookSecret;

    public StripeWebhookService(
            ObjectMapper objectMapper,
            StripeWebhookSignature signatureVerifier,
            StripeWebhookEventRepository eventRepository,
            PaymentRepository paymentRepository,
            PaymentTransactionRepository transactionRepository,
            MarketServiceClient marketServiceClient,
            @Value("${STRIPE_WEBHOOK_SECRET:}") String webhookSecret
    ) {
        this.objectMapper = objectMapper;
        this.signatureVerifier = signatureVerifier;
        this.eventRepository = eventRepository;
        this.paymentRepository = paymentRepository;
        this.transactionRepository = transactionRepository;
        this.marketServiceClient = marketServiceClient;
        this.webhookSecret = webhookSecret;
    }

    @Transactional
    public void accept(byte[] payload, String signatureHeader) {
        signatureVerifier.verify(payload, signatureHeader, webhookSecret);

        JsonNode event;
        try {
            event = objectMapper.readTree(payload);
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Stripe event payload.", exception);
        }

        String eventId = requiredText(event, "id");
        String eventType = requiredText(event, "type");
        JsonNode session = event.path("data").path("object");
        String sessionId = text(session, "id");
        String paymentId = paymentId(session);
        String sanitizedPayload = sanitizedPayload(sessionId, paymentId, session.path("payment_status").asText(null));

        if (isCheckoutEvent(eventType) && (sessionId == null || paymentId == null)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Stripe Checkout event is missing its payment reference."
            );
        }
        if (!eventRepository.record(eventId, paymentId, eventType, sanitizedPayload)) {
            return;
        }

        switch (eventType) {
            case "checkout.session.completed", "checkout.session.async_payment_succeeded" ->
                    confirmPayment(event, session, paymentId);
            case "checkout.session.expired" -> expirePayment(session, paymentId);
            case "checkout.session.async_payment_failed" -> failPayment(session, paymentId);
            default -> {
            }
        }
        eventRepository.markProcessed(eventId);
    }

    private void confirmPayment(JsonNode event, JsonNode session, String paymentId) {
        if (!"paid".equals(text(session, "payment_status"))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Stripe Checkout Session is not paid."
            );
        }
        Payment payment = lockStripePayment(paymentId, session);
        long amount = session.path("amount_total").asLong(-1);
        String currency = text(session, "currency");
        long eventCreatedAt = event.path("created").asLong(-1);
        if (eventCreatedAt < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stripe event is missing created.");
        }
        Instant verifiedAt = Instant.ofEpochSecond(eventCreatedAt);
        if (amount != payment.getAmount()
                || currency == null
                || !payment.getCurrency().equalsIgnoreCase(currency)
                || !payment.getExpiresAt().isAfter(verifiedAt)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Stripe payment details do not match the pending selection."
            );
        }
        if ("SUCCEEDED".equals(payment.getStatus())) {
            return;
        }
        if (!"PENDING".equals(payment.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This payment is no longer pending."
            );
        }

        payment.markSucceeded(verifiedAt, text(session, "id"));
        paymentRepository.saveAndFlush(payment);
        transactionRepository.save(new PaymentTransaction(
                "txn_" + UUID.randomUUID(),
                payment.getId(),
                payment.getJobId(),
                payment.getAmount(),
                payment.getCurrency(),
                requiredText(event, "id")
        ));
        marketServiceClient.confirmPayment(new PaymentSucceededEvent(
                requiredText(event, "id"),
                payment.getId(),
                payment.getSelectionId(),
                payment.getAmount(),
                payment.getCurrency(),
                verifiedAt
        ));
    }

    private void expirePayment(JsonNode session, String paymentId) {
        Payment payment = lockStripePayment(paymentId, session);
        if ("PENDING".equals(payment.getStatus())) {
            payment.markExpired();
            paymentRepository.saveAndFlush(payment);
        }
    }

    private void failPayment(JsonNode session, String paymentId) {
        Payment payment = lockStripePayment(paymentId, session);
        if ("PENDING".equals(payment.getStatus())) {
            payment.markFailed();
            paymentRepository.saveAndFlush(payment);
        }
    }

    private Payment lockStripePayment(String paymentId, JsonNode session) {
        Payment payment = paymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
        if (!"STRIPE".equals(payment.getProvider())
                || !paymentId.equals(paymentId(session))
                || !session.path("id").asText().equals(payment.getProviderReference())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Stripe Checkout Session does not match this payment."
            );
        }
        return payment;
    }

    private String paymentId(JsonNode session) {
        String clientReferenceId = text(session, "client_reference_id");
        return clientReferenceId != null ? clientReferenceId : text(session.path("metadata"), "payment_id");
    }

    private boolean isCheckoutEvent(String eventType) {
        return eventType.startsWith("checkout.session.");
    }

    private String sanitizedPayload(String sessionId, String paymentId, String paymentStatus) {
        ObjectNode sanitized = objectMapper.createObjectNode();
        if (sessionId != null) sanitized.put("checkout_session_id", sessionId);
        if (paymentId != null) sanitized.put("payment_id", paymentId);
        if (paymentStatus != null) sanitized.put("payment_status", paymentStatus);
        return sanitized.toString();
    }

    private String requiredText(JsonNode node, String field) {
        String value = text(node, field);
        if (value == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Stripe event is missing " + field + "."
            );
        }
        return value;
    }

    private String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() || value.asText().isBlank() ? null : value.asText();
    }
}
