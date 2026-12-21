package com.chat_service;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

import java.time.Instant;

@Entity
public class message {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long message_id;

    private Long chatid;
    private String content;
    private Instant created_at;
    private Long sender_id;

    public void setMessage_id(Long message_id) {
        this.message_id = message_id;
    }

    public void setChat_id(Long chat_id) {
        this.chatid = chat_id;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public void setCreated_at(Instant created_at) {
        this.created_at = created_at;
    }

    public Long getMessage_id() {
        return message_id;
    }

    public Long getChatid() {
        return chatid;
    }

    public String getContent() {
        return content;
    }

    public Instant getCreated_at() {
        return created_at;
    }

    public Long getSender_id() {
        return sender_id;
    }

    public void setSender_id(Long sender_id) {
        this.sender_id = sender_id;
    }

}
