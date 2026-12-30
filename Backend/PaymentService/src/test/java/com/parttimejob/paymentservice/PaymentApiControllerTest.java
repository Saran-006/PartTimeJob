package com.parttimejob.paymentservice;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PaymentApiControllerTest {
    @Mock
    private PaymentWorkflowService paymentWorkflowService;

    @Mock
    private PaymentTransactionRepository transactionRepository;

    private PaymentApiController controller;

    @BeforeEach
    void setUp() {
        controller = new PaymentApiController(paymentWorkflowService, transactionRepository);
    }

    @Test
    void transactionHistoryUsesTheAuthenticatedUserAndReturnsTheNextPageWhenNeeded() {
        Authentication authentication = new UsernamePasswordAuthenticationToken("worker-1", "unused");
        when(transactionRepository.findHistoryForUser(eq("worker-1"), any(Pageable.class)))
                .thenReturn(List.of(
                        transaction("txn-1", "WORKER"),
                        transaction("txn-2", "WORKER")
                ));

        ResponseEntity<TransactionHistoryResponse> response = controller.getTransactionHistory(0, 1, authentication);

        assertThat(response.getBody().items()).containsExactly(transaction("txn-1", "WORKER"));
        assertThat(response.getBody().nextPage()).isEqualTo(1);
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        verify(transactionRepository).findHistoryForUser(eq("worker-1"), any(Pageable.class));
    }

    @Test
    void transactionHistoryRejectsAnInvalidPageSize() {
        Authentication authentication = new UsernamePasswordAuthenticationToken("worker-1", "unused");

        assertThatThrownBy(() -> controller.getTransactionHistory(0, 101, authentication))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Invalid transaction history");
        verify(transactionRepository, never()).findHistoryForUser(any(), any());
    }

    private TransactionHistoryItem transaction(String id, String role) {
        return new TransactionHistoryItem(
                id,
                "payment-1",
                "job-1",
                "JOB_PAYMENT",
                50000,
                "INR",
                "SUCCEEDED",
                Instant.parse("2026-12-19T10:00:00Z"),
                role
        );
    }
}
