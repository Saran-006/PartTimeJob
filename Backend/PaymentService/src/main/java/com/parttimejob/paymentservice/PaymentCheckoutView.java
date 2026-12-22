package com.parttimejob.paymentservice;

public record PaymentCheckoutView(
        String id,
        String amountDisplay,
        String currency,
        String status,
        String expiresDisplay,
        String frontendUrl
) {
}
