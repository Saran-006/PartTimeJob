package com.parttimejob.chatservice;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ChatRepository extends JpaRepository<Chat, String> {
    @Query("""
        select c from Chat c
        where c.userOneId = :userId or c.userTwoId = :userId
        order by c.createdAt desc
        """)
    List<Chat> findForUser(String userId);

    Optional<Chat> findByJobIdAndUserOneIdAndUserTwoId(String jobId, String userOneId, String userTwoId);

    java.util.List<Chat> findByJobId(String jobId);

}
