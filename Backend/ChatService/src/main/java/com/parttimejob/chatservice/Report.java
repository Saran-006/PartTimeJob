package com.parttimejob.chatservice;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "report", schema = "chat_service")
public class Report {
    @Id
    @Column(length = 80)
    private String id;

    @Column(name = "assignment_id", nullable = false, length = 255)
    private String assignmentId;

    @Column(name = "selection_id", nullable = false, length = 255)
    private String selectionId;

    @Column(name = "reporter_id", nullable = false, length = 255)
    private String reporterId;

    @Column(name = "worker_id", nullable = false, length = 255)
    private String workerId;

    @Column(name = "recruiter_id", nullable = false, length = 255)
    private String recruiterId;

    @Column(nullable = false, length = 64)
    private String type;

    @Column(nullable = false, length = 200)
    private String subject;

    @Column(nullable = false, columnDefinition = "text")
    private String description;

    @Column(nullable = false, length = 32)
    private String status;

    @Column(name = "evidence_snapshot", nullable = false, columnDefinition = "text")
    private String evidenceSnapshot;

    @Column(name = "decision_outcome", length = 40)
    private String decisionOutcome;

    @Column(name = "decision_reason", columnDefinition = "text")
    private String decisionReason;

    @Column(name = "payment_id", length = 255)
    private String paymentId;

    @Column(name = "worker_payout_amount", precision = 18, scale = 2)
    private BigDecimal workerPayoutAmount;

    @Column(name = "refund_amount", precision = 18, scale = 2)
    private BigDecimal refundAmount;

    @Column(name = "settlement_status", length = 64)
    private String settlementStatus;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Report() {}

    public Report(String id, String assignmentId, String selectionId, String reporterId, String workerId, String recruiterId,
                  String type, String subject, String description, String evidenceSnapshot) {
        this.id = id;
        this.assignmentId = assignmentId;
        this.selectionId = selectionId;
        this.reporterId = reporterId;
        this.workerId = workerId;
        this.recruiterId = recruiterId;
        this.type = type;
        this.subject = subject;
        this.description = description;
        this.evidenceSnapshot = evidenceSnapshot;
        this.status = "OPEN";
        this.createdAt = Instant.now();
        this.updatedAt = this.createdAt;
    }

    public void updateStatus(String status) {
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public void setDecision(String outcome, String reason) {
        this.decisionOutcome = outcome;
        this.decisionReason = reason;
        this.updatedAt = Instant.now();
    }

    public void applySettlement(SettlementResponse settlement) {
        this.paymentId = settlement.payment_id();
        this.workerPayoutAmount = settlement.worker_payout_amount();
        this.refundAmount = settlement.refund_amount();
        this.settlementStatus = settlement.settlement_status();
    }

    public String getId() { return id; }
    public String getAssignmentId() { return assignmentId; }
    public String getSelectionId() { return selectionId; }
    public String getReporterId() { return reporterId; }
    public String getWorkerId() { return workerId; }
    public String getRecruiterId() { return recruiterId; }
    public String getType() { return type; }
    public String getSubject() { return subject; }
    public String getDescription() { return description; }
    public String getStatus() { return status; }
    public String getEvidenceSnapshot() { return evidenceSnapshot; }
    public String getDecisionOutcome() { return decisionOutcome; }
    public String getDecisionReason() { return decisionReason; }
    public String getPaymentId() { return paymentId; }
    public BigDecimal getWorkerPayoutAmount() { return workerPayoutAmount; }
    public BigDecimal getRefundAmount() { return refundAmount; }
    public String getSettlementStatus() { return settlementStatus; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
