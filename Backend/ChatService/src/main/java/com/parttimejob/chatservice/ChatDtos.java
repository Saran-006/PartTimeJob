package com.parttimejob.chatservice;

import java.time.Instant;

record Participant(String id, String display_name, String avatar_url) {}

record ChatSummary(
        String id,
        String job_id,
        String job_title,
        String status,
        Instant expires_at,
        Instant created_at,
        Participant participant,
        MessageSummary last_message,
        long unread_count
) {}

record MessageSummary(
        String id,
        String chat_id,
        String sender_id,
        String text,
        Instant created_at,
        Instant read_at
) {}

record SendMessageRequest(String text) {}
