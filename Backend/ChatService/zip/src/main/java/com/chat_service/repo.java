package com.chat_service;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface repo extends JpaRepository<chat,Long>{

    @Query(value= """
            SELECT 
            c.id AS chatID,
            CASE
            WHEN c.user1_id=:userID THEN u2.user_id
            ELSE u1.user_id
            END AS USERID,
            CASE WHEN c.user1_id=:userID THEN u2.username
            ELSE u1.username
            END AS username
            FROM chat c
            JOIN users u1 ON c.user1_id = u1.user_id
            JOIN users u2 ON c.user2_id = u2.user_id
            WHERE c.user1_id= :userID OR c.user2_id= :userID
            """, nativeQuery = true)
    List<chatList> findchats(@Param("userID") Long userID);

}
