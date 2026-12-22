package com.parttimejob.chatservice;

import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;

@Controller
public class ChatWebSocketController {
    private final ChatService chatService;
    private final SimpMessagingTemplate messagingTemplate;

    public ChatWebSocketController(ChatService chatService,
                                   SimpMessagingTemplate messagingTemplate) {
        this.chatService = chatService;
        this.messagingTemplate = messagingTemplate;
    }

    @MessageMapping("/chats/{chatId}/messages")
    public void sendMessage(@DestinationVariable String chatId,
                            SendMessageRequest payload,
                            Principal principal) {
        if (principal == null) throw new ForbiddenChatException();
        String text = payload == null || payload.text() == null ? "" : payload.text().trim();
        if (text.isBlank()) return;
        if (text.length() > 5000) throw new IllegalArgumentException("Message is too long.");

        MessageSummary message = chatService.saveMessage(chatId, principal.getName(), text);
        messagingTemplate.convertAndSend("/topic/chats/" + chatId, message);
    }
}
