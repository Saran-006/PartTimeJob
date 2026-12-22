package com.parttimejob.chatservice;

import java.io.Serializable;
import java.util.Objects;

public class ChatReadId implements Serializable {
    private String chatId;
    private String userId;

    public ChatReadId() {}

    public ChatReadId(String chatId, String userId) {
        this.chatId = chatId;
        this.userId = userId;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof ChatReadId that)) return false;
        return Objects.equals(chatId, that.chatId) && Objects.equals(userId, that.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(chatId, userId);
    }
}
