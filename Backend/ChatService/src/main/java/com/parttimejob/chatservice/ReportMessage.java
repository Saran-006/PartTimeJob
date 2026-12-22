package com.parttimejob.chatservice;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "report_message", schema = "chat_service")
public class ReportMessage {
    @Id
    @Column(length = 80)
    private String id;

    @Column(name = "report_id", nullable = false, length = 80)
    private String reportId;

    @Column(name = "sender_id", nullable = false, length = 255)
    private String senderId;

    @Column(nullable = false, columnDefinition = "text")
    private String message;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ReportMessage() {}

    public ReportMessage(String id, String reportId, String senderId, String message) {
        this.id = id;
        this.reportId = reportId;
        this.senderId = senderId;
        this.message = message;
        this.createdAt = Instant.now();
    }

    public String getId() { return id; }
    public String getReportId() { return reportId; }
    public String getSenderId() { return senderId; }
    public String getMessage() { return message; }
    public Instant getCreatedAt() { return createdAt; }
}
