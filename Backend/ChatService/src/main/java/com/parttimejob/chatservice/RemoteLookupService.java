package com.parttimejob.chatservice;

import com.parttimejob.grpc.AuthServiceGrpc;
import com.parttimejob.grpc.GetUserRequest;
import com.parttimejob.grpc.GetUserResponse;
import com.parttimejob.grpc.GetJobTitleRequest;
import com.parttimejob.grpc.GetJobTitleResponse;
import com.parttimejob.grpc.MarketServiceGrpc;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.StatusRuntimeException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import jakarta.annotation.PreDestroy;
import java.util.concurrent.TimeUnit;

@Service
public class RemoteLookupService {
    private final ManagedChannel gatewayChannel;
    private final AuthServiceGrpc.AuthServiceBlockingStub authStub;
    private final MarketServiceGrpc.MarketServiceBlockingStub marketStub;

    public RemoteLookupService(
            @Value("${GATEWAY_GRPC_ADDRESS:127.0.0.1:9090}") String gatewayAddress
    ) {
        gatewayChannel = ManagedChannelBuilder.forTarget(gatewayAddress).usePlaintext().build();
        authStub = AuthServiceGrpc.newBlockingStub(gatewayChannel);
        marketStub = MarketServiceGrpc.newBlockingStub(gatewayChannel);
    }

    public Participant lookupParticipant(String userId, String authorization) {
        try {
            GetUserResponse response = authStub
                    .withDeadlineAfter(5, TimeUnit.SECONDS)
                    .getUser(GetUserRequest.newBuilder()
                            .setUserId(userId)
                            .setAuthorization(authorization == null ? "" : authorization)
                            .build());
            if (!response.getFound()) {
                return new Participant(userId, "PartTimeJobs user", null);
            }
            return new Participant(
                    userId,
                    response.getDisplayName().isBlank() ? "PartTimeJobs user" : response.getDisplayName(),
                    response.hasAvatarUrl() ? response.getAvatarUrl() : null
            );
        } catch (StatusRuntimeException ignored) {
            return new Participant(userId, "PartTimeJobs user", null);
        }
    }

    public String lookupJobTitle(String jobId, String authorization) {
        try {
            GetJobTitleResponse response = marketStub
                    .withDeadlineAfter(5, TimeUnit.SECONDS)
                    .getJobTitle(GetJobTitleRequest.newBuilder()
                            .setJobId(jobId)
                            .setAuthorization(authorization == null ? "" : authorization)
                            .build());
            return response.getTitle().isBlank() ? "Job " + jobId : response.getTitle();
        } catch (StatusRuntimeException ignored) {
            return "Job " + jobId;
        }
    }

    @PreDestroy
    public void shutdown() {
        gatewayChannel.shutdownNow();
    }
}
