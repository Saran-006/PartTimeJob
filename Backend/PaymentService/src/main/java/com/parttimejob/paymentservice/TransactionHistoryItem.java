package com.parttimejob.paymentservice;

import java.time.Instant;

public record TransactionHistoryItem(
        String id,
        String paymentId,
        String jobId,
        String type,
        long amount,
        String currency,
        String status,
        Instant createdAt,
        String role
) {
}
