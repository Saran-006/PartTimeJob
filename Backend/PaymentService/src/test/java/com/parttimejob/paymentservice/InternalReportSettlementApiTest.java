package com.parttimejob.paymentservice;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(InternalReportSettlementController.class)
@AutoConfigureMockMvc(addFilters = false)
@TestPropertySource(properties = {
        "PAYMENT_SERVICE_SECRET=service-secret",
        "JWT_SECRET=test-only-payment-jwt-secret-32-bytes-minimum"
})
class InternalReportSettlementApiTest {
    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PaymentWorkflowService paymentWorkflowService;

    @Test
    void settlesReportWithTokenAndReturnsSnakeCaseSettlementContract() throws Exception {
        when(paymentWorkflowService.settleReport(any(SettleReportRequest.class)))
                .thenReturn(new ReportSettlementResponse(
                        "pay_1",
                        "report-1",
                        ReportSettlementOutcome.HALF_WORKER_PAY,
                        50,
                        51,
                        "SETTLED"
                ));

        mockMvc.perform(post("/internal/reports/settle")
                        .header("X-Payment-Service-Token", "service-secret")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "selection_id": "selection-1",
                                  "report_id": "report-1",
                                  "outcome": "HALF_WORKER_PAY",
                                  "reason": "partially completed"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.payment_id").value("pay_1"))
                .andExpect(jsonPath("$.outcome").value("HALF_WORKER_PAY"))
                .andExpect(jsonPath("$.worker_payout_amount").value(50))
                .andExpect(jsonPath("$.refund_amount").value(51))
                .andExpect(jsonPath("$.settlement_status").value("SETTLED"));
        verify(paymentWorkflowService).settleReport(new SettleReportRequest(
                "selection-1",
                "report-1",
                ReportSettlementOutcome.HALF_WORKER_PAY,
                "partially completed"
        ));
    }

    @Test
    void rejectsRequestsWithoutTheInternalToken() throws Exception {
        mockMvc.perform(post("/internal/reports/settle")
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {
                                  "selection_id": "selection-1",
                                  "report_id": "report-1",
                                  "outcome": "FULL_WORKER_PAY",
                                  "reason": "approved"
                                }
                                """))
                .andExpect(status().isUnauthorized());
    }
}
