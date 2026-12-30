package com.parttimejob.paymentservice;

import com.parttimejob.grpc.GetPaymentSelectionRequest;
import com.parttimejob.grpc.GetPaymentSelectionResponse;
import com.parttimejob.grpc.ConfirmPaymentResponse;
import com.parttimejob.grpc.MarketServiceGrpc;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.MetadataUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import jakarta.annotation.PreDestroy;
import java.time.Instant;
import java.util.concurrent.TimeUnit;

@Component
public class MarketServiceClient {
    private static final Logger LOGGER = LoggerFactory.getLogger(MarketServiceClient.class);

    private final ManagedChannel channel;
    private final MarketServiceGrpc.MarketServiceBlockingStub stub;
    private final String serviceToken;

    public MarketServiceClient(
            @Value("${GATEWAY_GRPC_ADDRESS:127.0.0.1:9090}") String gatewayAddress,
            @Value("${PAYMENT_SERVICE_SECRET}") String serviceToken
    ) {
        this.serviceToken = serviceToken;
        channel = ManagedChannelBuilder.forTarget(gatewayAddress).usePlaintext().build();
        Metadata metadata = new Metadata();
        metadata.put(Metadata.Key.of("x-payment-service-token", Metadata.ASCII_STRING_MARSHALLER),
                serviceToken);
        stub = MarketServiceGrpc.newBlockingStub(channel)
                .withInterceptors(MetadataUtils.newAttachHeadersInterceptor(metadata));
    }

    public MarketSelection fetchPendingSelection(String selectionId) {
        requireServiceToken();
        try {
            GetPaymentSelectionResponse response = stub
                    .withDeadlineAfter(5, TimeUnit.SECONDS)
                    .getPaymentSelection(GetPaymentSelectionRequest.newBuilder()
                            .setSelectionId(selectionId)
                            .build());
            return new MarketSelection(
                    response.getId(),
                    response.getJobId(),
                    response.getRequestId(),
                    response.getWorkerId(),
                    response.getRecruiterId(),
                    response.getStatus(),
                    response.getAmount(),
                    response.getCurrency(),
                    Instant.ofEpochMilli(response.getPaymentExpiresAtEpochMs())
            );
        } catch (StatusRuntimeException exception) {
            throw mapMarketError(exception, "Could not verify this selection.");
        }
    }

    public void confirmPayment(com.parttimejob.paymentservice.PaymentSucceededEvent event) {
        requireServiceToken();
        try {
            ConfirmPaymentResponse response = stub.withDeadlineAfter(30, TimeUnit.SECONDS)
                    .confirmPayment(com.parttimejob.grpc.PaymentSucceededEvent.newBuilder()
                            .setEventId(event.eventId())
                            .setPaymentId(event.paymentId())
                            .setSelectionId(event.selectionId())
                            .setAmount(event.amount())
                            .setCurrency(event.currency())
                            .setVerifiedAtEpochMs(event.verifiedAt().toEpochMilli())
                            .build());
            if (!response.getAccepted()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "MarketService did not confirm the payment."
                );
            }
        } catch (StatusRuntimeException exception) {
            LOGGER.error(
                    "MarketService payment confirmation failed: grpcStatus={}, description={}",
                    exception.getStatus().getCode(),
                    exception.getStatus().getDescription()
            );
            throw new ResponseStatusException(
                    mapStatus(exception),
                    "MarketService could not confirm the payment.",
                    exception
            );
        }
    }

    private void requireServiceToken() {
        if (serviceToken == null || serviceToken.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "PAYMENT_SERVICE_SECRET is not configured for PaymentService."
            );
        }
    }

    private ResponseStatusException mapMarketError(StatusRuntimeException exception, String message) {
        HttpStatus status = mapStatus(exception);
        LOGGER.warn(
                "MarketService request failed: grpcStatus={}, description={}",
                exception.getStatus().getCode(),
                exception.getStatus().getDescription()
        );
        return new ResponseStatusException(status, message, exception);
    }

    private HttpStatus mapStatus(StatusRuntimeException exception) {
        Status.Code code = exception.getStatus().getCode();
        return switch (code) {
            case UNAUTHENTICATED, PERMISSION_DENIED -> HttpStatus.SERVICE_UNAVAILABLE;
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case ALREADY_EXISTS, FAILED_PRECONDITION, ABORTED -> HttpStatus.CONFLICT;
            case UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
            default -> HttpStatus.BAD_GATEWAY;
        };
    }

    @PreDestroy
    public void shutdown() {
        channel.shutdownNow();
    }
}
