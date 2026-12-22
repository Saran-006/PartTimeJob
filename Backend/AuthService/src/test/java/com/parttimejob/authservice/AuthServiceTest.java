package com.parttimejob.authservice;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.any;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {
    @Mock
    private UserRepository userRepository;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(userRepository, "test-jwt-secret-that-is-at-least-32-bytes-long");
    }

    @Test
    void registerNormalizesEmailAndStoresAnEncodedPassword() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(false);

        assertThat(authService.register(new RegisterRequest(
                " Jane Doe ",
                " JANE@EXAMPLE.COM ",
                "not-a-plaintext-password"
        ))).isTrue();

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        User savedUser = userCaptor.getValue();
        assertThat(savedUser.getDisplayName()).isEqualTo("Jane Doe");
        assertThat(savedUser.getEmail()).isEqualTo("jane@example.com");
        assertThat(savedUser.getPasswordHash()).isNotEqualTo("not-a-plaintext-password");
        assertThat(new BCryptPasswordEncoder().matches(
                "not-a-plaintext-password",
                savedUser.getPasswordHash()
        )).isTrue();
    }

    @Test
    void registerDoesNotSaveAnAlreadyRegisteredEmail() {
        when(userRepository.existsByEmail("jane@example.com")).thenReturn(true);

        assertThat(authService.register(new RegisterRequest(
                "Jane Doe",
                "jane@example.com",
                "password"
        ))).isFalse();

        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void loginNormalizesEmailAndRejectsInactiveAccounts() {
        User user = new User();
        user.setEmail("jane@example.com");
        user.setStatus("DISABLED");
        user.setPasswordHash(new BCryptPasswordEncoder().encode("valid-password"));
        when(userRepository.findByEmail("jane@example.com")).thenReturn(Optional.of(user));

        assertThat(authService.findByCredentials(new LoginRequest(
                " JANE@EXAMPLE.COM ",
                "valid-password"
        ))).isEmpty();
    }
}
