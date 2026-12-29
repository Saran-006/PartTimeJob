package com.parttimejob.authservice;

import com.parttimejob.grpc.AuthServiceGrpc;
import com.parttimejob.grpc.GetUserRequest;
import com.parttimejob.grpc.GetUserResponse;
import io.grpc.stub.StreamObserver;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class AuthGrpcService extends AuthServiceGrpc.AuthServiceImplBase {
    private final AuthService authService;

    public AuthGrpcService(AuthService authService) {
        this.authService = authService;
    }

    @Override
    public void getUser(GetUserRequest request, StreamObserver<GetUserResponse> responseObserver) {
        authService.findById(request.getUserId())
                .filter(user -> "ACTIVE".equals(user.getStatus()))
                .ifPresentOrElse(
                        user -> {
                            Map<String, Object> profile = authService.publicDirectoryProfile(user);
                            GetUserResponse.Builder response = GetUserResponse.newBuilder()
                                    .setFound(true)
                                    .setId(String.valueOf(profile.get("id")))
                                    .setDisplayName(String.valueOf(profile.get("display_name")));
                            if (profile.get("avatar_url") != null) {
                                response.setAvatarUrl(String.valueOf(profile.get("avatar_url")));
                            }
                            responseObserver.onNext(response.build());
                            responseObserver.onCompleted();
                        },
                        () -> {
                            responseObserver.onNext(GetUserResponse.newBuilder().setFound(false).build());
                            responseObserver.onCompleted();
                        }
                );
    }
}
