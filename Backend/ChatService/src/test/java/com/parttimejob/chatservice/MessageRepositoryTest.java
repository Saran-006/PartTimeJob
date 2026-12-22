package com.parttimejob.chatservice;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.data.domain.PageRequest;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:chat-query-test;DB_CLOSE_DELAY=-1;INIT=CREATE SCHEMA IF NOT EXISTS chat_service",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.sql.init.mode=never",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.default_schema=chat_service"
})
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class MessageRepositoryTest {
    @Autowired
    private ChatRepository chatRepository;

    @Autowired
    private MessageRepository messageRepository;

    @Test
    void firstMessagePageIsEmptyForANewChat() {
        chatRepository.save(new Chat(
                "chat-empty",
                "job-one",
                "user-one",
                "user-two",
                Instant.now().plusSeconds(3600)
        ));

        assertThat(messageRepository.findLatestForChat("chat-empty", PageRequest.of(0, 50)))
                .isEmpty();
    }
}
