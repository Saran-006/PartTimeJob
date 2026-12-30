package com.parttimejob.paymentservice;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "payment", schema = "payment_service")
public class Payment {
    @Id
    private String id;

    @Column(name = "selection_id", nullable = false)
    private String selectionId;

    @Column(name = "job_id", nullable = false)
    private String jobId;

    @Column(name = "request_id", nullable = false)
    private String requestId;

    @Column(name = "payer_id", nullable = false)
    private String payerId;

    @Column(name = "payee_id", nullable = false)
    private String payeeId;

    @Column(nullable = false)
    private long amount;

    @Column(nullable = false)
    private String currency;

    @Column(nullable = false)
    private String status;

    @Column(nullable = false)
    private String provider;

    @Column(name = "provider_reference")
    private String providerReference;

    @Column(name = "checkout_url")
    private String checkoutUrl;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "settlement_report_id")
    private String settlementReportId;

    @Column(name = "settlement_outcome")
    private String settlementOutcome;

    @Column(name = "settlement_reason")
    private String settlementReason;

    @Column(name = "worker_payout_amount")
    private Long workerPayoutAmount;

    @Column(name = "refund_amount")
    private Long refundAmount;

    @Column(name = "settlement_status")
    private String settlementStatus;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Payment() {
    }

    public Payment(
            String id,
            String selectionId,
            String jobId,
            String requestId,
            String payerId,
            String payeeId,
            long amount,
            String currency,
            String checkoutUrl,
            Instant expiresAt
    ) {
        this.id = id;
        this.selectionId = selectionId;
        this.jobId = jobId;
        this.requestId = requestId;
        this.payerId = payerId;
        this.payeeId = payeeId;
        this.amount = amount;
        this.currency = currency;
        this.status = "PENDING";
        this.provider = "STRIPE";
        this.checkoutUrl = checkoutUrl;
        this.expiresAt = expiresAt;
        this.createdAt = Instant.now();
        this.updatedAt = this.createdAt;
    }

    @PreUpdate
    void updateTimestamp() {
        updatedAt = Instant.now();
    }

    public void markSucceeded(Instant verifiedAt, String providerReference) {
        this.status = "SUCCEEDED";
        this.verifiedAt = verifiedAt;
        this.providerReference = providerReference;
    }

    public void prepareStripeCheckout(Instant expiresAt) {
        this.provider = "STRIPE";
        this.providerReference = null;
        this.checkoutUrl = null;
        this.expiresAt = expiresAt;
    }

    public void attachCheckoutSession(String sessionId, String checkoutUrl) {
        this.provider = "STRIPE";
        this.providerReference = sessionId;
        this.checkoutUrl = checkoutUrl;
    }

    public void markExpired() {
        this.status = "EXPIRED";
    }

    public void markFailed() {
        this.status = "FAILED";
    }

    public void settle(
            String reportId,
            String outcome,
            String reason,
            long workerPayoutAmount,
            long refundAmount
    ) {
        this.settlementReportId = reportId;
        this.settlementOutcome = outcome;
        this.settlementReason = reason;
        this.workerPayoutAmount = workerPayoutAmount;
        this.refundAmount = refundAmount;
        this.settlementStatus = "SETTLED";
    }

    public String getId() {
        return id;
    }

    public String getSelectionId() {
        return selectionId;
    }

    public String getJobId() {
        return jobId;
    }

    public String getRequestId() {
        return requestId;
    }

    public String getPayerId() {
        return payerId;
    }

    public String getPayeeId() {
        return payeeId;
    }

    public long getAmount() {
        return amount;
    }

    public String getCurrency() {
        return currency;
    }

    public String getStatus() {
        return status;
    }

    public String getProvider() {
        return provider;
    }

    public String getProviderReference() {
        return providerReference;
    }

    public String getCheckoutUrl() {
        return checkoutUrl;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public String getSettlementReportId() {
        return settlementReportId;
    }

    public String getSettlementOutcome() {
        return settlementOutcome;
    }

    public String getSettlementReason() {
        return settlementReason;
    }

    public Long getWorkerPayoutAmount() {
        return workerPayoutAmount;
    }

    public Long getRefundAmount() {
        return refundAmount;
    }

    public String getSettlementStatus() {
        return settlementStatus;
    }
}
