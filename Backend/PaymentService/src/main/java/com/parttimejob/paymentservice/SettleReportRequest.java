package com.parttimejob.paymentservice;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SettleReportRequest(
        @NotBlank @Size(max = 200) String selectionId,
        @NotBlank @Size(max = 200) String reportId,
        @NotNull ReportSettlementOutcome outcome,
        @NotBlank @Size(max = 1000) String reason
) {
}
