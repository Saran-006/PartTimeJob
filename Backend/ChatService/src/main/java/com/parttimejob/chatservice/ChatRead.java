package com.parttimejob.chatservice;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "chat_read", schema = "chat_service")
@IdClass(ChatReadId.class)
public class ChatRead {
    @Id
    @Column(name = "chat_id")
    private String chatId;

    @Id
    @Column(name = "user_id")
    private String userId;

    @Column(name = "last_read_message_id")
    private String lastReadMessageId;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    protected ChatRead() {}

    public ChatRead(String chatId, String userId, String lastReadMessageId) {
        this.chatId = chatId;
        this.userId = userId;
        this.lastReadMessageId = lastReadMessageId;
    }

    public String getChatId() { return chatId; }
    public String getUserId() { return userId; }
    public String getLastReadMessageId() { return lastReadMessageId; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void update(String messageId) {
        this.lastReadMessageId = messageId;
        this.updatedAt = Instant.now();
    }
}
