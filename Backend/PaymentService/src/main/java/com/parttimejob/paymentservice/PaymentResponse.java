package com.parttimejob.paymentservice;

import java.time.Instant;

public record PaymentResponse(
        String id,
        String selectionId,
        String jobId,
        String requestId,
        String payerId,
        String payeeId,
        long amount,
        String currency,
        String status,
        Instant expiresAt,
        Instant verifiedAt,
        String checkoutUrl,
        Instant createdAt
) {
    static PaymentResponse from(Payment payment) {
        return new PaymentResponse(
                payment.getId(),
                payment.getSelectionId(),
                payment.getJobId(),
                payment.getRequestId(),
                payment.getPayerId(),
                payment.getPayeeId(),
                payment.getAmount(),
                payment.getCurrency(),
                payment.getStatus(),
                payment.getExpiresAt(),
                payment.getVerifiedAt(),
                payment.getCheckoutUrl(),
                payment.getCreatedAt()
        );
    }

}
