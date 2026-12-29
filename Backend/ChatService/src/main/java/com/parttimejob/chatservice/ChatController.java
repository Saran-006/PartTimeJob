package com.parttimejob.chatservice;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class ChatController {
    private final ChatService chatService;
    private final String internalToken;

    public ChatController(ChatService chatService,
                          @Value("${CHAT_INTERNAL_TOKEN:}") String internalToken) {
        this.chatService = chatService;
        this.internalToken = internalToken;
    }

    @GetMapping("/api/chats")
    public Map<String, Object> listChats(@AuthenticationPrincipal String userId,
                                         HttpServletRequest request) {
        return paginated(chatService.listChats(userId, request.getHeader("Authorization")));
    }

    @GetMapping("/api/chats/{chatId}")
    public Map<String, Object> getChat(@AuthenticationPrincipal String userId,
                                       @PathVariable String chatId,
                                       HttpServletRequest request) {
        return Map.of("chat", chatService.getChat(chatId, userId, request.getHeader("Authorization")));
    }

    @GetMapping("/api/chats/{chatId}/messages")
    public Map<String, Object> messages(@AuthenticationPrincipal String userId,
                                        @PathVariable String chatId,
                                        @RequestParam(defaultValue = "50") int limit,
                                        @RequestParam(required = false) String before) {
        return paginated(chatService.getMessages(chatId, userId, limit, before));
    }

    @PostMapping("/api/chats/{chatId}/read")
    public Map<String, Object> markRead(@AuthenticationPrincipal String userId,
                                        @PathVariable String chatId,
                                        @RequestBody(required = false) Map<String, Object> body) {
        String messageId = body == null ? null : (String) body.get("last_read_message_id");
        return chatService.markRead(chatId, userId, messageId);
    }

    @PostMapping("/internal/chats")
    public ResponseEntity<?> createChat(@RequestHeader(value = "X-Internal-Token", required = false) String token,
                                        @RequestBody CreateChatRequest request) {
        if (!isValidInternalToken(token)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid internal service token.");
        }
        Instant expiresAt = request.expires_at() == null
                ? Instant.now().plusSeconds(7 * 24 * 60 * 60)
                : request.expires_at();
        Chat chat = chatService.createChat(
                request.job_id(),
                request.user_one_id(),
                request.user_two_id(),
                expiresAt
        );
        return ResponseEntity.ok(Map.of("chat_id", chat.getId()));
    }

    private Map<String, Object> paginated(List<?> items) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("items", items);
        response.put("next_cursor", null);
        return response;
    }

    private boolean isValidInternalToken(String suppliedToken) {
        return suppliedToken != null
                && !internalToken.isBlank()
                && MessageDigest.isEqual(
                        internalToken.getBytes(StandardCharsets.UTF_8),
                        suppliedToken.getBytes(StandardCharsets.UTF_8)
                );
    }

    record CreateChatRequest(
            String job_id,
            String user_one_id,
            String user_two_id,
            Instant expires_at
    ) {}
}
