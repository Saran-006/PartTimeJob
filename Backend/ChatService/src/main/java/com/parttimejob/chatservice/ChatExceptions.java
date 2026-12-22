package com.parttimejob.chatservice;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@ResponseStatus(HttpStatus.NOT_FOUND)
class ChatNotFoundException extends RuntimeException {}

@ResponseStatus(HttpStatus.FORBIDDEN)
class ForbiddenChatException extends RuntimeException {}

@ResponseStatus(HttpStatus.CONFLICT)
class ChatExpiredException extends RuntimeException {}

@ResponseStatus(HttpStatus.BAD_REQUEST)
class InvalidMessageCursorException extends RuntimeException {}

@RestControllerAdvice
class ChatExceptionHandler {
    @ExceptionHandler(ChatNotFoundException.class)
    org.springframework.http.ResponseEntity<?> notFound(ChatNotFoundException error) {
        return org.springframework.http.ResponseEntity.status(404).body(Map.of(
                "success", false,
                "error", Map.of("code", "CHAT_NOT_FOUND", "message", "Chat not found.")
        ));
    }

    @ExceptionHandler(ForbiddenChatException.class)
    org.springframework.http.ResponseEntity<?> forbidden(ForbiddenChatException error) {
        return org.springframework.http.ResponseEntity.status(403).body(Map.of(
                "success", false,
                "error", Map.of("code", "FORBIDDEN", "message", "You cannot access this chat.")
        ));
    }

    @ExceptionHandler(ChatExpiredException.class)
    org.springframework.http.ResponseEntity<?> expired(ChatExpiredException error) {
        return org.springframework.http.ResponseEntity.status(409).body(Map.of(
                "success", false,
                "error", Map.of("code", "CHAT_EXPIRED", "message", "This chat has expired.")
        ));
    }
}
