package com.parttimejob.chatservice;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "report_event", schema = "chat_service")
public class ReportEvent {
    @Id
    @Column(length = 80)
    private String id;

    @Column(name = "report_id", nullable = false, length = 80)
    private String reportId;

    @Column(name = "actor_id", nullable = false, length = 255)
    private String actorId;

    @Column(nullable = false, length = 64)
    private String event;

    @Column(columnDefinition = "text")
    private String details;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ReportEvent() {}

    public ReportEvent(String id, String reportId, String actorId, String event, String details) {
        this.id = id;
        this.reportId = reportId;
        this.actorId = actorId;
        this.event = event;
        this.details = details;
        this.createdAt = Instant.now();
    }

    public String getId() { return id; }
    public String getReportId() { return reportId; }
    public String getActorId() { return actorId; }
    public String getEvent() { return event; }
    public String getDetails() { return details; }
    public Instant getCreatedAt() { return createdAt; }
}
