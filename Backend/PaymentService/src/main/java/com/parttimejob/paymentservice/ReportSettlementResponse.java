package com.parttimejob.paymentservice;

public record ReportSettlementResponse(
        String paymentId,
        String reportId,
        ReportSettlementOutcome outcome,
        long workerPayoutAmount,
        long refundAmount,
        String settlementStatus
) {
    static ReportSettlementResponse from(Payment payment) {
        return new ReportSettlementResponse(
                payment.getId(),
                payment.getSettlementReportId(),
                ReportSettlementOutcome.valueOf(payment.getSettlementOutcome()),
                payment.getWorkerPayoutAmount(),
                payment.getRefundAmount(),
                payment.getSettlementStatus()
        );
    }
}
