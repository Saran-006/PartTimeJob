package com.parttimejob.chatservice;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Component
public class JwtChannelInterceptor implements ChannelInterceptor {
    private final SecretKey jwtKey;
    private final ChatService chatService;

    public JwtChannelInterceptor(@Value("${app.jwt.secret}") String jwtSecret,
                                 ChatService chatService) {
        this.jwtKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        this.chatService = chatService;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor =
                MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {
            String authorization = accessor.getFirstNativeHeader("Authorization");
            if (authorization == null || !authorization.startsWith("Bearer ")) return null;
            String token = authorization.substring(7);
            try {
                Claims claims = Jwts.parser()
                        .verifyWith(jwtKey)
                        .build()
                        .parseSignedClaims(token)
                        .getPayload();
                String userId = claims.getSubject();
                if (userId == null || userId.isBlank()) return null;
                accessor.setUser(
                        new UsernamePasswordAuthenticationToken(userId, null, List.of())
                );
            } catch (Exception ignored) {
                return null;
            }
        }

        if (accessor != null && StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            String destination = accessor.getDestination();
            if (accessor.getUser() == null || destination == null) return null;
            String prefix = "/topic/chats/";
            if (!destination.startsWith(prefix)) return null;
            String chatId = destination.substring(prefix.length());
            if (chatId.isBlank() || chatId.contains("/")
                    || !chatService.canAccessChat(chatId, accessor.getUser().getName())) {
                return null;
            }
        }
        return message;
    }
}
