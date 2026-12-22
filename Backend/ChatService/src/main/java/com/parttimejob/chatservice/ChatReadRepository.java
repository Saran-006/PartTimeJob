package com.parttimejob.chatservice;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ChatReadRepository extends JpaRepository<ChatRead, ChatReadId> {
    Optional<ChatRead> findByChatIdAndUserId(String chatId, String userId);
}
