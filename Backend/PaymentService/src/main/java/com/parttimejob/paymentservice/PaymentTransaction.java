package com.parttimejob.paymentservice;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "payment_transaction", schema = "payment_service")
public class PaymentTransaction {
    @Id
    private String id;

    @Column(name = "payment_id", nullable = false)
    private String paymentId;

    @Column(name = "job_id", nullable = false)
    private String jobId;

    @Column(name = "type", nullable = false)
    private String type;

    @Column(nullable = false)
    private long amount;

    @Column(nullable = false)
    private String currency;

    @Column(nullable = false)
    private String status;

    @Column(name = "provider_event_id", nullable = false)
    private String providerEventId;

    @Column(name = "report_id")
    private String reportId;

    @Column(name = "settlement_outcome")
    private String settlementOutcome;

    @Column(name = "settlement_reason")
    private String settlementReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PaymentTransaction() {
    }

    public PaymentTransaction(
            String id,
            String paymentId,
            String jobId,
            long amount,
            String currency,
            String providerEventId
    ) {
        this.id = id;
        this.paymentId = paymentId;
        this.jobId = jobId;
        this.type = "JOB_PAYMENT";
        this.amount = amount;
        this.currency = currency;
        this.status = "SUCCEEDED";
        this.providerEventId = providerEventId;
        this.createdAt = Instant.now();
    }

    public PaymentTransaction(
            String id,
            String paymentId,
            String jobId,
            String type,
            long amount,
            String currency,
            String providerEventId,
            String reportId,
            String settlementOutcome,
            String settlementReason
    ) {
        this.id = id;
        this.paymentId = paymentId;
        this.jobId = jobId;
        this.type = type;
        this.amount = amount;
        this.currency = currency;
        this.status = "SUCCEEDED";
        this.providerEventId = providerEventId;
        this.reportId = reportId;
        this.settlementOutcome = settlementOutcome;
        this.settlementReason = settlementReason;
        this.createdAt = Instant.now();
    }

    public String getType() {
        return type;
    }

    public long getAmount() {
        return amount;
    }

    public String getReportId() {
        return reportId;
    }
}
