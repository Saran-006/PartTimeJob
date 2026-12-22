package com.parttimejob.paymentservice;

import java.time.Instant;

public record MarketSelection(
        String id,
        String jobId,
        String requestId,
        String workerId,
        String recruiterId,
        String status,
        long amount,
        String currency,
        Instant paymentExpiresAt
) {
}
