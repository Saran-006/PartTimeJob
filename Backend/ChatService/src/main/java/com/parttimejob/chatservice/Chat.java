package com.parttimejob.chatservice;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "chat", schema = "chat_service")
public class Chat {
    @Id
    private String id;

    @Column(name = "job_id", nullable = false)
    private String jobId;

    @Column(name = "user_one_id", nullable = false)
    private String userOneId;

    @Column(name = "user_two_id", nullable = false)
    private String userTwoId;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected Chat() {}

    public Chat(String id, String jobId, String userOneId, String userTwoId, Instant expiresAt) {
        this.id = id;
        this.jobId = jobId;
        this.userOneId = userOneId;
        this.userTwoId = userTwoId;
        this.expiresAt = expiresAt;
    }

    public String getId() { return id; }
    public String getJobId() { return jobId; }
    public String getUserOneId() { return userOneId; }
    public String getUserTwoId() { return userTwoId; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getCreatedAt() { return createdAt; }
}
