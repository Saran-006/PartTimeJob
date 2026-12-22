package com.parttimejob.chatservice;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

class ReportNotFoundException extends RuntimeException {
    ReportNotFoundException() { super("Report not found."); }
}

class ReportForbiddenException extends RuntimeException {
    ReportForbiddenException(String message) { super(message); }
}

class ReportValidationException extends RuntimeException {
    ReportValidationException(String message) { super(message); }
}

class ReportConflictException extends RuntimeException {
    ReportConflictException(String message) { super(message); }
}

class ReportIntegrationException extends RuntimeException {
    ReportIntegrationException(String message) { super(message); }
    ReportIntegrationException(String message, Throwable cause) { super(message, cause); }
}

@RestControllerAdvice
class ReportExceptionHandler {
    @ExceptionHandler(ReportNotFoundException.class)
    ResponseEntity<?> notFound(ReportNotFoundException error) {
        return response(HttpStatus.NOT_FOUND, "REPORT_NOT_FOUND", error.getMessage());
    }

    @ExceptionHandler(ReportForbiddenException.class)
    ResponseEntity<?> forbidden(ReportForbiddenException error) {
        return response(HttpStatus.FORBIDDEN, "FORBIDDEN", error.getMessage());
    }

    @ExceptionHandler(ReportValidationException.class)
    ResponseEntity<?> invalid(ReportValidationException error) {
        return response(HttpStatus.BAD_REQUEST, "INVALID_REPORT", error.getMessage());
    }

    @ExceptionHandler(ReportConflictException.class)
    ResponseEntity<?> conflict(ReportConflictException error) {
        return response(HttpStatus.CONFLICT, "REPORT_CONFLICT", error.getMessage());
    }

    @ExceptionHandler(ReportIntegrationException.class)
    ResponseEntity<?> integration(ReportIntegrationException error) {
        return response(HttpStatus.BAD_GATEWAY, "REPORT_INTEGRATION_FAILED", error.getMessage());
    }

    private ResponseEntity<?> response(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(Map.of(
                "success", false,
                "error", Map.of("code", code, "message", message)
        ));
    }
}
