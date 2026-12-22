package com.parttimejob.paymentservice;

import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@RestController
@RequestMapping("/internal/reports")
public class InternalReportSettlementController {
    private final PaymentWorkflowService paymentWorkflowService;
    private final byte[] serviceToken;

    public InternalReportSettlementController(
            PaymentWorkflowService paymentWorkflowService,
            @Value("${app.payment.service-token}") String serviceToken
    ) {
        this.paymentWorkflowService = paymentWorkflowService;
        this.serviceToken = serviceToken.getBytes(StandardCharsets.UTF_8);
    }

    @PostMapping("/settle")
    public ReportSettlementResponse settleReport(
            @RequestHeader(name = "X-Payment-Service-Token", required = false) String token,
            @Valid @RequestBody SettleReportRequest request
    ) {
        if (serviceToken.length == 0 || token == null
                || !MessageDigest.isEqual(serviceToken, token.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid payment service token.");
        }
        return paymentWorkflowService.settleReport(request);
    }
}
