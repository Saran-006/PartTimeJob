package com.parttimejob.authservice;

import io.grpc.BindableService;
import io.grpc.Server;
import io.grpc.ServerBuilder;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.List;

@Component
@ConditionalOnProperty(name = "GRPC_ENABLED", havingValue = "true", matchIfMissing = true)
public class GrpcServerLifecycle {
    private final Server server;

    public GrpcServerLifecycle(
            @Value("${GRPC_PORT:9081}") int port,
            List<BindableService> services
    ) throws IOException {
        ServerBuilder<?> builder = ServerBuilder.forPort(port);
        services.forEach(builder::addService);
        server = builder.build();
    }

    @PostConstruct
    public void start() throws IOException {
        server.start();
    }

    @PreDestroy
    public void stop() {
        server.shutdownNow();
    }
}
