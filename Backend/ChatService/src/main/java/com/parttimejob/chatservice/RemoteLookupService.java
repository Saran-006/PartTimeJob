package com.parttimejob.chatservice;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;

@Service
public class RemoteLookupService {
    private final RestClient authClient;
    private final RestClient marketClient;

    public RemoteLookupService(
            @Value("${app.auth.base-url}") String authBaseUrl,
            @Value("${app.market.base-url}") String marketBaseUrl
    ) {
        this.authClient = RestClient.builder().baseUrl(authBaseUrl).build();
        this.marketClient = RestClient.builder().baseUrl(marketBaseUrl).build();
    }

    public Participant lookupParticipant(String userId, String authorization) {
        try {
            Map<String, Object> response = authClient.get()
                    .uri("/api/users/{id}", userId)
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            Map<String, Object> data = (Map<String, Object>) response.get("data");
            Map<String, Object> user = (Map<String, Object>) data.get("user");
            return new Participant(
                    userId,
                    String.valueOf(user.getOrDefault("display_name", "PartTimeJobs user")),
                    user.get("avatar_url") == null ? null : String.valueOf(user.get("avatar_url"))
            );
        } catch (Exception ignored) {
            return new Participant(userId, "PartTimeJobs user", null);
        }
    }

    public String lookupJobTitle(String jobId, String authorization) {
        try {
            Map<String, Object> response = marketClient.get()
                    .uri("/api/jobs/{id}", jobId)
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            Map<String, Object> job = (Map<String, Object>) ((Map<String, Object>) response.get("job"));
            if (job == null) {
                Map<String, Object> data = (Map<String, Object>) response.get("data");
                job = (Map<String, Object>) data.get("job");
            }
            return String.valueOf(job.getOrDefault("title", "Job " + jobId));
        } catch (Exception ignored) {
            return "Job " + jobId;
        }
    }
}
