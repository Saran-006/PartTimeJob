package com.parttimejob.paymentservice;

import java.time.Instant;

public record PaymentSucceededEvent(
        String eventId,
        String paymentId,
        String selectionId,
        long amount,
        String currency,
        Instant verifiedAt
) {
}
