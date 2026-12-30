package com.parttimejob.paymentservice;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

@Component
public class StripeWebhookSignature {
    private static final long TOLERANCE_SECONDS = 300;

    public void verify(byte[] payload, String signatureHeader, String endpointSecret) {
        verify(payload, signatureHeader, endpointSecret, Instant.now());
    }

    void verify(byte[] payload, String signatureHeader, String endpointSecret, Instant now) {
        if (endpointSecret == null || endpointSecret.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Stripe webhooks are not configured. Set STRIPE_WEBHOOK_SECRET."
            );
        }
        if (!endpointSecret.startsWith("whsec_")) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "STRIPE_WEBHOOK_SECRET must be the signing secret from Stripe CLI or a webhook endpoint."
            );
        }
        if (signatureHeader == null || signatureHeader.isBlank()) {
            throw invalidSignature();
        }

        String timestamp = null;
        List<String> signatures = new ArrayList<>();
        for (String item : signatureHeader.split(",")) {
            int separator = item.indexOf('=');
            if (separator < 0) {
                continue;
            }
            String name = item.substring(0, separator).trim();
            String value = item.substring(separator + 1).trim();
            if ("t".equals(name)) {
                timestamp = value;
            } else if ("v1".equals(name)) {
                signatures.add(value);
            }
        }

        long timestampSeconds;
        try {
            timestampSeconds = Long.parseLong(timestamp);
        } catch (NumberFormatException | NullPointerException exception) {
            throw invalidSignature();
        }
        long nowSeconds = now.getEpochSecond();
        if (timestampSeconds < nowSeconds - TOLERANCE_SECONDS
                || timestampSeconds > nowSeconds + TOLERANCE_SECONDS) {
            throw invalidSignature();
        }

        byte[] expected = computeSignature(payload, timestamp, endpointSecret);
        for (String signature : signatures) {
            try {
                if (MessageDigest.isEqual(expected, HexFormat.of().parseHex(signature))) {
                    return;
                }
            } catch (IllegalArgumentException ignored) {
                // Stripe can send multiple signatures during secret rotation.
            }
        }
        throw invalidSignature();
    }

    private byte[] computeSignature(byte[] payload, String timestamp, String endpointSecret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(endpointSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            mac.update((timestamp + ".").getBytes(StandardCharsets.UTF_8));
            return mac.doFinal(payload);
        } catch (java.security.GeneralSecurityException exception) {
            throw new IllegalStateException("HMAC-SHA256 is unavailable.", exception);
        }
    }

    private ResponseStatusException invalidSignature() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Stripe webhook signature.");
    }
}
