package com.parttimejob.chatservice;

import com.parttimejob.grpc.ChatServiceGrpc;
import com.parttimejob.grpc.CreateChatRequest;
import com.parttimejob.grpc.CreateChatResponse;
import io.grpc.Status;
import io.grpc.stub.StreamObserver;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
public class ChatGrpcService extends ChatServiceGrpc.ChatServiceImplBase {
    private final ChatService chatService;

    public ChatGrpcService(ChatService chatService) {
        this.chatService = chatService;
    }

    @Override
    public void createChat(CreateChatRequest request, StreamObserver<CreateChatResponse> responseObserver) {
        try {
            Chat chat = chatService.createChat(
                    request.getJobId(),
                    request.getUserOneId(),
                    request.getUserTwoId(),
                    Instant.ofEpochMilli(request.getExpiresAtEpochMs())
            );
            responseObserver.onNext(CreateChatResponse.newBuilder().setChatId(chat.getId()).build());
            responseObserver.onCompleted();
        } catch (RuntimeException exception) {
            responseObserver.onError(Status.fromThrowable(exception).withDescription(exception.getMessage())
                    .asRuntimeException());
        }
    }
}
