package com.parttimejob.paymentservice;

import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/payments")
public class PaymentApiController {
    private static final Logger LOGGER = LoggerFactory.getLogger(PaymentApiController.class);
    private static final int MAX_TRANSACTION_PAGE_SIZE = 100;

    private final PaymentWorkflowService paymentWorkflowService;
    private final PaymentTransactionRepository transactionRepository;

    public PaymentApiController(
            PaymentWorkflowService paymentWorkflowService,
            PaymentTransactionRepository transactionRepository
    ) {
        this.paymentWorkflowService = paymentWorkflowService;
        this.transactionRepository = transactionRepository;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PaymentResponse createPayment(
            @Valid @RequestBody CreatePaymentRequest request,
            Authentication authentication
    ) {
        LOGGER.info("check-point-1: POST /api/payments reached PaymentApiController");
        LOGGER.info("check-point-2: invoking payment workflow");
        try {
            PaymentResponse response = paymentWorkflowService.createPayment(
                    authentication.getName(),
                    request.selectionId()
            );
            LOGGER.info("check-point-3: payment workflow completed successfully");
            return response;
        } catch (ResponseStatusException exception) {
            LOGGER.warn(
                    "check-point-3: payment workflow rejected request: status={}, reason={}",
                    exception.getStatusCode().value(),
                    exception.getReason()
            );
            throw exception;
        }
    }

    @GetMapping("/transactions")
    public ResponseEntity<TransactionHistoryResponse> getTransactionHistory(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int limit,
            Authentication authentication
    ) {
        if (page < 0 || limit < 1 || limit > MAX_TRANSACTION_PAGE_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid transaction history page or limit");
        }

        String userId = authentication.getName();
        List<TransactionHistoryItem> results = transactionRepository.findHistoryForUser(
                userId,
                PageRequest.of(page, limit + 1)
        );
        boolean hasMore = results.size() > limit;
        List<TransactionHistoryItem> items = results.stream()
                .limit(limit)
                .toList();

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new TransactionHistoryResponse(items, hasMore ? page + 1 : null));
    }

    @GetMapping("/{paymentId}")
    public PaymentResponse getPayment(
            @PathVariable String paymentId,
            Authentication authentication
    ) {
        return paymentWorkflowService.getPayment(paymentId, authentication.getName());
    }
}
