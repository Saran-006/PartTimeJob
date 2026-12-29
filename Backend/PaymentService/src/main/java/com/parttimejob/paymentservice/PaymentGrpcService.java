package com.parttimejob.paymentservice;

import com.parttimejob.grpc.PaymentServiceGrpc;
import com.parttimejob.grpc.SettleReportRequest;
import com.parttimejob.grpc.SettleReportResponse;
import io.grpc.Status;
import io.grpc.stub.StreamObserver;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class PaymentGrpcService extends PaymentServiceGrpc.PaymentServiceImplBase {
    private final PaymentWorkflowService paymentWorkflowService;

    public PaymentGrpcService(PaymentWorkflowService paymentWorkflowService) {
        this.paymentWorkflowService = paymentWorkflowService;
    }

    @Override
    public void settleReport(
            SettleReportRequest request,
            StreamObserver<SettleReportResponse> responseObserver
    ) {
        try {
            ReportSettlementResponse response = paymentWorkflowService.settleReport(
                    new com.parttimejob.paymentservice.SettleReportRequest(
                            request.getSelectionId(),
                            request.getReportId(),
                            ReportSettlementOutcome.valueOf(request.getOutcome()),
                            request.getReason()
                    )
            );
            responseObserver.onNext(SettleReportResponse.newBuilder()
                    .setPaymentId(response.paymentId())
                    .setReportId(response.reportId())
                    .setOutcome(response.outcome().name())
                    .setWorkerPayoutAmount(response.workerPayoutAmount())
                    .setRefundAmount(response.refundAmount())
                    .setSettlementStatus(response.settlementStatus())
                    .build());
            responseObserver.onCompleted();
        } catch (RuntimeException exception) {
            Status status = exception instanceof ResponseStatusException responseError
                    ? mapStatus(responseError)
                    : Status.fromThrowable(exception);
            responseObserver.onError(status.withDescription(exception.getMessage()).asRuntimeException());
        }
    }

    private Status mapStatus(ResponseStatusException exception) {
        return switch (exception.getStatusCode().value()) {
            case 400 -> Status.INVALID_ARGUMENT;
            case 401 -> Status.UNAUTHENTICATED;
            case 403 -> Status.PERMISSION_DENIED;
            case 404 -> Status.NOT_FOUND;
            case 409 -> Status.ALREADY_EXISTS;
            case 503 -> Status.UNAVAILABLE;
            default -> Status.INTERNAL;
        };
    }
}
