package com.parttimejob.paymentservice;

import io.grpc.Metadata;
import io.grpc.ServerCall;
import io.grpc.ServerCallHandler;
import io.grpc.ServerInterceptor;
import io.grpc.Status;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Component
public class GrpcPaymentTokenInterceptor implements ServerInterceptor {
    private static final Metadata.Key<String> PAYMENT_TOKEN =
            Metadata.Key.of("x-payment-service-token", Metadata.ASCII_STRING_MARSHALLER);

    private final byte[] expectedToken;

    public GrpcPaymentTokenInterceptor(@Value("${PAYMENT_SERVICE_SECRET}") String expectedToken) {
        this.expectedToken = expectedToken.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public <ReqT, RespT> ServerCall.Listener<ReqT> interceptCall(
            ServerCall<ReqT, RespT> call,
            Metadata headers,
            ServerCallHandler<ReqT, RespT> next
    ) {
        String suppliedToken = headers.get(PAYMENT_TOKEN);
        if (expectedToken.length == 0 || suppliedToken == null
                || !MessageDigest.isEqual(expectedToken, suppliedToken.getBytes(StandardCharsets.UTF_8))) {
            call.close(Status.UNAUTHENTICATED.withDescription("Invalid payment service token."),
                    new Metadata());
            return new ServerCall.Listener<>() {};
        }
        return next.startCall(call, headers);
    }
}
