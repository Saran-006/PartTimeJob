package com.parttimejob.paymentservice;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StripeWebhookServiceTest {
    private static final String SECRET = "whsec_test_signing_secret";

    @Mock
    private StripeWebhookEventRepository eventRepository;

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private PaymentTransactionRepository transactionRepository;

    @Mock
    private MarketServiceClient marketServiceClient;

    @Test
    void confirmsPaymentOnlyOnceForARepeatedSignedEvent() {
        Instant created = Instant.now();
        String body = """
                {"id":"evt_test_123","type":"checkout.session.completed","created":%d,
                 "data":{"object":{"id":"cs_test_123","client_reference_id":"pay_test_123",
                 "metadata":{"payment_id":"pay_test_123"},"payment_status":"paid",
                 "amount_total":12500,"currency":"inr"}}}
                """.formatted(created.getEpochSecond());
        byte[] payload = body.getBytes(StandardCharsets.UTF_8);
        StripeWebhookSignature signatureVerifier = new StripeWebhookSignature();
        StripeWebhookService service = new StripeWebhookService(
                new ObjectMapper(),
                signatureVerifier,
                eventRepository,
                paymentRepository,
                transactionRepository,
                marketServiceClient,
                SECRET
        );
        Payment payment = new Payment(
                "pay_test_123",
                "selection_123",
                "job_123",
                "request_123",
                "recruiter_123",
                "worker_123",
                12500,
                "INR",
                "https://checkout.stripe.com/c/pay/cs_test_123",
                created.plusSeconds(3600)
        );
        payment.attachCheckoutSession("cs_test_123", payment.getCheckoutUrl());
        String signature = sign(payload, created);

        when(eventRepository.record(
                eq("evt_test_123"),
                eq("pay_test_123"),
                eq("checkout.session.completed"),
                anyString()
        )).thenReturn(true, false);
        when(paymentRepository.findByIdForUpdate("pay_test_123")).thenReturn(Optional.of(payment));
        when(paymentRepository.saveAndFlush(payment)).thenReturn(payment);
        when(transactionRepository.save(any(PaymentTransaction.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        service.accept(payload, signature);
        service.accept(payload, signature);

        verify(marketServiceClient, times(1)).confirmPayment(any(PaymentSucceededEvent.class));
        verify(transactionRepository, times(1)).save(any(PaymentTransaction.class));
        verify(eventRepository, times(1)).markProcessed("evt_test_123");
    }

    private String sign(byte[] payload, Instant timestamp) {
        try {
            javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
            mac.init(new javax.crypto.spec.SecretKeySpec(
                    SECRET.getBytes(StandardCharsets.UTF_8),
                    "HmacSHA256"
            ));
            String timestampValue = Long.toString(timestamp.getEpochSecond());
            mac.update((timestampValue + ".").getBytes(StandardCharsets.UTF_8));
            return "t=" + timestampValue + ",v1=" +
                    java.util.HexFormat.of().formatHex(mac.doFinal(payload));
        } catch (java.security.GeneralSecurityException exception) {
            throw new AssertionError(exception);
        }
    }
}
