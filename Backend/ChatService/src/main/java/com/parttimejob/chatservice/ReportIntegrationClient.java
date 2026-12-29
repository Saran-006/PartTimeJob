package com.parttimejob.chatservice;

import com.parttimejob.grpc.AssignmentReportContextResponse;
import com.parttimejob.grpc.GetAssignmentReportContextRequest;
import com.parttimejob.grpc.MarketServiceGrpc;
import com.parttimejob.grpc.OpenAssignmentReportRequest;
import com.parttimejob.grpc.PaymentServiceGrpc;
import com.parttimejob.grpc.ResolveAssignmentReportRequest;
import com.parttimejob.grpc.SettleReportRequest;
import com.parttimejob.grpc.SettleReportResponse;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.Metadata;
import io.grpc.stub.MetadataUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import jakarta.annotation.PreDestroy;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.concurrent.TimeUnit;

@Service
public class ReportIntegrationClient {
    private final ManagedChannel gatewayChannel;
    private final MarketServiceGrpc.MarketServiceBlockingStub marketStub;
    private final PaymentServiceGrpc.PaymentServiceBlockingStub paymentStub;

    public ReportIntegrationClient(
            @Value("${GATEWAY_GRPC_ADDRESS:127.0.0.1:9090}") String gatewayAddress,
            @Value("${CHAT_INTERNAL_TOKEN:}") String marketToken,
            @Value("${PAYMENT_SERVICE_TOKEN:}") String paymentToken
    ) {
        gatewayChannel = ManagedChannelBuilder.forTarget(gatewayAddress).usePlaintext().build();
        marketStub = MarketServiceGrpc.newBlockingStub(gatewayChannel)
                .withInterceptors(tokenInterceptor("x-internal-token", marketToken));
        paymentStub = PaymentServiceGrpc.newBlockingStub(gatewayChannel)
                .withInterceptors(tokenInterceptor("x-payment-service-token", paymentToken));
    }

    public ReportContext fetchContext(String assignmentId) {
        AssignmentReportContextResponse response = marketStub
                .withDeadlineAfter(5, TimeUnit.SECONDS)
                .getAssignmentReportContext(GetAssignmentReportContextRequest.newBuilder()
                        .setAssignmentId(assignmentId)
                        .build());
        return new ReportContext(
                response.getAssignmentId(),
                response.getSelectionId(),
                response.getJobId(),
                response.getWorkerId(),
                response.getRecruiterId(),
                response.getAssignmentStatus(),
                response.getSubmissionStatus(),
                response.hasSubmittedAtEpochMs()
                        ? Instant.ofEpochMilli(response.getSubmittedAtEpochMs()) : null,
                Instant.ofEpochMilli(response.getConfirmedAtEpochMs()),
                response.getChatId(),
                Instant.ofEpochMilli(response.getChatExpiresAtEpochMs()),
                response.hasSubmissionSummary() ? response.getSubmissionSummary() : null,
                response.hasProofPhotoUrl() ? response.getProofPhotoUrl() : null
        );
    }

    public void open(String assignmentId, String reportId) {
        marketStub.withDeadlineAfter(5, TimeUnit.SECONDS)
                .openAssignmentReport(OpenAssignmentReportRequest.newBuilder()
                        .setAssignmentId(assignmentId)
                        .setReportId(reportId)
                        .build());
    }

    public SettlementResponse settle(Report report, String outcome, String reason) {
        SettleReportResponse response = paymentStub
                .withDeadlineAfter(5, TimeUnit.SECONDS)
                .settleReport(SettleReportRequest.newBuilder()
                        .setSelectionId(report.getSelectionId())
                        .setReportId(report.getId())
                        .setOutcome(outcome)
                        .setReason(reason)
                        .build());
        return new SettlementResponse(
                response.getPaymentId(),
                response.getOutcome(),
                BigDecimal.valueOf(response.getWorkerPayoutAmount()),
                BigDecimal.valueOf(response.getRefundAmount()),
                response.getSettlementStatus()
        );
    }

    public void resolve(Report report, String outcome) {
        marketStub.withDeadlineAfter(5, TimeUnit.SECONDS)
                .resolveAssignmentReport(ResolveAssignmentReportRequest.newBuilder()
                        .setAssignmentId(report.getAssignmentId())
                        .setReportId(report.getId())
                        .setOutcome(outcome)
                        .build());
    }

    private io.grpc.ClientInterceptor tokenInterceptor(String key, String token) {
        Metadata metadata = new Metadata();
        metadata.put(Metadata.Key.of(key, Metadata.ASCII_STRING_MARSHALLER), token);
        return MetadataUtils.newAttachHeadersInterceptor(metadata);
    }

    @PreDestroy
    public void shutdown() {
        gatewayChannel.shutdownNow();
    }
}
