package com.parttimejob.chatservice;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface MessageRepository extends JpaRepository<Message, String> {
    @Query("""
        select m from Message m
        where m.chatId = :chatId
          and (m.createdAt < :beforeTime
            or (m.createdAt = :beforeTime and m.id < :beforeId))
        order by m.createdAt desc, m.id desc
        """)
    List<Message> findLatestBefore(String chatId, Instant beforeTime, String beforeId, Pageable pageable);

    @Query("""
        select m from Message m
        where m.chatId = :chatId
        order by m.createdAt desc, m.id desc
        """)
    List<Message> findLatestForChat(String chatId, Pageable pageable);

    Optional<Message> findByIdAndChatId(String id, String chatId);

    List<Message> findByChatIdAndSenderIdNotOrderByCreatedAtDesc(String chatId, String senderId);

    @Query("""
        select m from Message m
        where m.chatId = :chatId
          and m.senderId <> :userId
          and m.readAt is null
        """)
    List<Message> findUnread(String chatId, String userId);

    Message findTopByChatIdOrderByCreatedAtDescIdDesc(String chatId);

    boolean existsByChatIdAndSenderId(String chatId, String senderId);

    Message findTopByChatIdAndSenderIdOrderByCreatedAtDescIdDesc(String chatId, String senderId);

    @Query("""
        select case when count(m) > 0 then true else false end
        from Message m
        where m.chatId = :chatId
          and m.senderId = :workerId
          and (m.createdAt > :recruiterMessageTime
            or (m.createdAt = :recruiterMessageTime and m.id > :recruiterMessageId))
        """)
    boolean existsWorkerReplyAfterRecruiterMessage(
            @Param("chatId") String chatId,
            @Param("workerId") String workerId,
            @Param("recruiterMessageTime") Instant recruiterMessageTime,
            @Param("recruiterMessageId") String recruiterMessageId
    );
}
