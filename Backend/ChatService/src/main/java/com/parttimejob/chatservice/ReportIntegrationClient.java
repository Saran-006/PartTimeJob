package com.parttimejob.chatservice;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class ReportIntegrationClient {
    private final RestClient marketClient;
    private final RestClient paymentClient;
    private final String marketToken;
    private final String paymentToken;

    public ReportIntegrationClient(
            @Value("${app.market.base-url}") String marketBaseUrl,
            @Value("${app.payment.base-url}") String paymentBaseUrl,
            @Value("${app.internal.token:}") String marketToken,
            @Value("${app.payment.internal-token:}") String paymentToken
    ) {
        this.marketClient = RestClient.builder().baseUrl(marketBaseUrl).build();
        this.paymentClient = RestClient.builder().baseUrl(paymentBaseUrl).build();
        this.marketToken = marketToken;
        this.paymentToken = paymentToken;
    }

    public ReportContext fetchContext(String assignmentId) {
        return marketClient.get()
                .uri("/internal/assignments/{assignment_id}/report-context", assignmentId)
                .header("X-Internal-Token", marketToken)
                .retrieve()
                .body(ReportContext.class);
    }

    public void open(String assignmentId, String reportId) {
        marketClient.post()
                .uri("/internal/reports/open")
                .header("X-Internal-Token", marketToken)
                .body(new MarketReportOpenRequest(assignmentId, reportId))
                .retrieve()
                .toBodilessEntity();
    }

    public SettlementResponse settle(Report report, String outcome, String reason) {
        return paymentClient.post()
                .uri("/internal/reports/settle")
                .header("X-Payment-Service-Token", paymentToken)
                .body(new SettlementRequest(report.getSelectionId(), report.getId(), outcome, reason))
                .retrieve()
                .body(SettlementResponse.class);
    }

    public void resolve(Report report, String outcome) {
        marketClient.post()
                .uri("/internal/reports/resolve")
                .header("X-Internal-Token", marketToken)
                .body(new ReportMarketResolveRequest(report.getAssignmentId(), report.getId(), outcome))
                .retrieve()
                .toBodilessEntity();
    }
}
