package com.parttimejob.paymentservice;

import jakarta.validation.constraints.NotBlank;

public record CreatePaymentRequest(@NotBlank String selectionId) {
}
