package com.parttimejob.paymentservice;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class StripeWebhookSignatureTest {
    private static final String SECRET = "whsec_test_signing_secret";

    private final StripeWebhookSignature verifier = new StripeWebhookSignature();

    @Test
    void acceptsAValidSignatureForTheUnmodifiedRawPayload() {
        byte[] payload = "{\"id\":\"evt_test\"}".getBytes(StandardCharsets.UTF_8);
        Instant now = Instant.now();

        verifier.verify(payload, signature(payload, now), SECRET, now);
    }

    @Test
    void rejectsTamperedPayloadsAndStaleSignatures() {
        byte[] payload = "{\"id\":\"evt_test\"}".getBytes(StandardCharsets.UTF_8);
        Instant now = Instant.now();

        assertThatThrownBy(() -> verifier.verify(
                "{\"id\":\"evt_changed\"}".getBytes(StandardCharsets.UTF_8),
                signature(payload, now),
                SECRET,
                now
        )).isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Invalid Stripe webhook signature");

        Instant stale = now.minusSeconds(301);
        assertThatThrownBy(() -> verifier.verify(
                payload,
                signature(payload, stale),
                SECRET,
                now
        )).isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Invalid Stripe webhook signature");
    }

    @Test
    void rejectsPublishableKeysAsWebhookSigningSecrets() {
        assertThatThrownBy(() -> verifier.verify(
        "{}".getBytes(StandardCharsets.UTF_8),
        "t=1,v1=invalid",
        "pk_test_not_a_webhook_secret",
        Instant.now()
        )).isInstanceOf(ResponseStatusException.class)
        .hasMessageContaining("signing secret from Stripe CLI");
    }

    private String signature(byte[] payload, Instant timestamp) {
        try {
            String value = Long.toString(timestamp.getEpochSecond());
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            mac.update((value + ".").getBytes(StandardCharsets.UTF_8));
            return "t=" + value + ",v1=" + HexFormat.of().formatHex(mac.doFinal(payload));
        } catch (Exception exception) {
            throw new AssertionError(exception);
        }
    }
}
