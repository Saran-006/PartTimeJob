package com.parttimejob.paymentservice;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class InternalReportSettlementControllerTest {
    private final PaymentWorkflowService paymentWorkflowService = mock(PaymentWorkflowService.class);
    private final InternalReportSettlementController controller =
            new InternalReportSettlementController(paymentWorkflowService, "service-secret");

    @Test
    void acceptsMatchingInternalServiceToken() {
        SettleReportRequest request = new SettleReportRequest(
                "selection-1",
                "report-1",
                ReportSettlementOutcome.FULL_WORKER_PAY,
                "approved"
        );
        ReportSettlementResponse expected = new ReportSettlementResponse(
                "pay_1",
                "report-1",
                ReportSettlementOutcome.FULL_WORKER_PAY,
                100,
                0,
                "SETTLED"
        );
        when(paymentWorkflowService.settleReport(request)).thenReturn(expected);

        assertThat(controller.settleReport("service-secret", request)).isEqualTo(expected);
        verify(paymentWorkflowService).settleReport(request);
    }

    @Test
    void rejectsMissingOrIncorrectInternalServiceToken() {
        SettleReportRequest request = new SettleReportRequest(
                "selection-1",
                "report-1",
                ReportSettlementOutcome.FULL_WORKER_PAY,
                "approved"
        );

        assertThatThrownBy(() -> controller.settleReport(null, request))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Invalid payment service token");
        assertThatThrownBy(() -> controller.settleReport("incorrect", request))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Invalid payment service token");
    }
}
