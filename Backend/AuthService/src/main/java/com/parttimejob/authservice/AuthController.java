package com.parttimejob.authservice;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import jakarta.validation.Valid;

import java.util.List;
import java.util.Map;

@CrossOrigin(originPatterns = "*")
@RestController
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping({"/register", "/api/auth/register"})
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest request) {
        if (authService.register(request)) {
            User savedUser = authService.findByEmail(request.email()).orElseThrow();
            return ResponseEntity.status(HttpStatus.CREATED).body(authService.issueAuth(savedUser));
        }
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error("USER_ALREADY_EXISTS", "Email already registered"));
    }

    @PostMapping({"/login", "/api/auth/login"})
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request) {
        return authService.findByCredentials(request)
                .map(savedUser -> ResponseEntity.ok(authService.issueAuth(savedUser)))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(error("INVALID_CREDENTIALS", "Invalid email or password")));
    }

    @GetMapping({"/api/users/me", "/users/me"})
    public ResponseEntity<?> currentUser(@AuthenticationPrincipal String userId) {
        return authService.findById(userId)
                .map(user -> ResponseEntity.ok(Map.of("success", true, "data", Map.of("user", authService.publicProfileWithEmail(user)))))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(error("INVALID_TOKEN", "User not found")));
    }

    @PatchMapping({"/api/users/me", "/users/me"})
    public ResponseEntity<?> updateProfile(@AuthenticationPrincipal String userId,
                                           @Valid @RequestBody UpdateProfileRequest request) {
        return authService.findById(userId)
                .map(user -> authService.updateProfile(user, request))
                .map(user -> ResponseEntity.ok(Map.of("success", true, "data", Map.of("user", authService.publicProfileWithEmail(user)))))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(error("INVALID_TOKEN", "User not found")));
    }

    @GetMapping({"/api/users/search", "/users/search"})
    public ResponseEntity<?> searchUsers(
            @RequestParam(defaultValue = "") String name,
            @RequestParam(defaultValue = "20") int limit) {
        return ResponseEntity.ok(Map.of(
                "success", true,
                "data", Map.of("users", authService.searchActiveUsers(name, limit))));
    }

    @GetMapping({"/api/users/{userId}", "/users/{userId}"})
    public ResponseEntity<?> publicProfile(@PathVariable String userId) {
        return authService.findById(userId)
                .map(user -> "ACTIVE".equals(user.getStatus())
                        ? ResponseEntity.ok(Map.of("success", true, "data", Map.of("user", authService.publicDirectoryProfile(user))))
                        : ResponseEntity.status(HttpStatus.NOT_FOUND).body(error("USER_NOT_FOUND", "User not found")))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).body(error("USER_NOT_FOUND", "User not found")));
    }

    @PostMapping({"/api/users/by-ids", "/users/by-ids"})
    public ResponseEntity<?> publicProfiles(@Valid @RequestBody UserIdsRequest request) {
        List<Map<String, Object>> users = authService.findByIds(request.ids()).stream()
                .filter(user -> "ACTIVE".equals(user.getStatus()))
                .map(authService::publicDirectoryProfile)
                .toList();
        return ResponseEntity.ok(Map.of("success", true, "data", Map.of("users", users)));
    }

    private Map<String, Object> error(String code, String message) {
        return Map.of(
                "success", false,
                "error", Map.of("code", code, "message", message)
        );
    }
}
