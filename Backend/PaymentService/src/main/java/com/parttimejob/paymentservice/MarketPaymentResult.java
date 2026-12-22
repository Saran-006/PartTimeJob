package com.parttimejob.paymentservice;

public record MarketPaymentResult(
        boolean accepted,
        String assignmentId,
        String assignmentStatus
) {
}
