package com.parttimejob.paymentservice;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Service
public class PaymentWorkflowService {
    private final PaymentRepository paymentRepository;
    private final PaymentTransactionRepository transactionRepository;
    private final MarketServiceClient marketServiceClient;
    private final StripeCheckoutClient stripeCheckoutClient;

    public PaymentWorkflowService(
            PaymentRepository paymentRepository,
            PaymentTransactionRepository transactionRepository,
            MarketServiceClient marketServiceClient,
            StripeCheckoutClient stripeCheckoutClient
    ) {
        this.paymentRepository = paymentRepository;
        this.transactionRepository = transactionRepository;
        this.marketServiceClient = marketServiceClient;
        this.stripeCheckoutClient = stripeCheckoutClient;
    }

    @Transactional
    public PaymentResponse createPayment(String recruiterId, String selectionId) {
        var existingPayment = paymentRepository.findBySelectionId(selectionId);
        Payment payment = existingPayment.orElse(null);
        if (payment != null) {
            requirePayer(payment, recruiterId);
            if ("SUCCEEDED".equals(payment.getStatus())) {
                return PaymentResponse.from(payment);
            }
            if (!"PENDING".equals(payment.getStatus())) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "This payment is no longer available."
                );
            }
            if ("STRIPE".equals(payment.getProvider()) && payment.getCheckoutUrl() != null) {
                return PaymentResponse.from(payment);
            }
        }

        MarketSelection selection = marketServiceClient.fetchPendingSelection(selectionId);
        if (!"PENDING_PAYMENT".equals(selection.status())
                || !selection.paymentExpiresAt().isAfter(Instant.now())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This selection is no longer awaiting payment."
            );
        }
        if (!recruiterId.equals(selection.recruiterId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the recruiter who selected this worker can create its payment."
            );
        }
        if (payment != null
                && (!payment.getJobId().equals(selection.jobId())
                || !payment.getRequestId().equals(selection.requestId())
                || !payment.getPayeeId().equals(selection.workerId())
                || payment.getAmount() != selection.amount()
                || !payment.getCurrency().equals(selection.currency()))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The selection no longer matches this payment."
            );
        }
        if (selection.amount() <= 0 || !"INR".equals(selection.currency())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The selection has an unsupported amount or currency."
            );
        }
        if (!selection.paymentExpiresAt().isAfter(Instant.now().plus(Duration.ofMinutes(31)))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This selection does not have enough time remaining for Stripe Checkout."
            );
        }

        if (payment == null) {
            String paymentId = "pay_" + UUID.nameUUIDFromBytes(
                    selection.id().getBytes(StandardCharsets.UTF_8)
            );
            payment = new Payment(
                    paymentId,
                    selection.id(),
                    selection.jobId(),
                    selection.requestId(),
                    selection.recruiterId(),
                    selection.workerId(),
                    selection.amount(),
                    selection.currency(),
                    null,
                    selection.paymentExpiresAt()
            );
        } else {
            payment.prepareStripeCheckout(selection.paymentExpiresAt());
        }
        paymentRepository.saveAndFlush(payment);
        StripeCheckoutSession session = stripeCheckoutClient.createSession(payment);
        payment.attachCheckoutSession(session.id(), session.url());
        return PaymentResponse.from(paymentRepository.saveAndFlush(payment));
    }

    @Transactional
    public PaymentResponse getPayment(String paymentId, String userId) {
        Payment payment = getPayment(paymentId);
        requirePayer(payment, userId);
        expireIfNeeded(payment);
        return PaymentResponse.from(payment);
    }

    @Transactional
    public String getCheckoutUrl(String paymentId) {
        Payment payment = getPayment(paymentId);
        expireIfNeeded(payment);
        if (!"PENDING".equals(payment.getStatus()) || payment.getCheckoutUrl() == null) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This payment is no longer available."
            );
        }
        return payment.getCheckoutUrl();
    }

    @Transactional
    public ReportSettlementResponse settleReport(SettleReportRequest request) {
        Payment payment = paymentRepository.findBySelectionIdForUpdate(request.selectionId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
        if (!payment.getSelectionId().equals(request.selectionId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The selection does not match this payment.");
        }
        if (!"SUCCEEDED".equals(payment.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only a succeeded payment can be settled."
            );
        }

        var existingReport = paymentRepository.findBySettlementReportId(request.reportId());
        if (existingReport.isPresent() && !existingReport.get().getId().equals(payment.getId())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This report has already been settled against another payment."
            );
        }

        if (payment.getSettlementStatus() != null) {
            if (request.reportId().equals(payment.getSettlementReportId())
                    && request.outcome().name().equals(payment.getSettlementOutcome())) {
                return ReportSettlementResponse.from(payment);
            }
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This payment already has a different report settlement."
            );
        }

        long workerPayout = switch (request.outcome()) {
            case FULL_WORKER_PAY -> payment.getAmount();
            case HALF_WORKER_PAY -> payment.getAmount() / 2;
            case NO_WORKER_PAY -> 0;
        };
        long refund = payment.getAmount() - workerPayout;
        payment.settle(
                request.reportId(),
                request.outcome().name(),
                request.reason().trim(),
                workerPayout,
                refund
        );
        paymentRepository.saveAndFlush(payment);

        if (workerPayout > 0) {
            transactionRepository.save(settlementTransaction(
                    payment,
                    request,
                    "WORKER_PAYOUT",
                    workerPayout
            ));
        }
        if (refund > 0) {
            transactionRepository.save(settlementTransaction(
                    payment,
                    request,
                    "REFUND",
                    refund
            ));
        }
        return ReportSettlementResponse.from(payment);
    }

    private PaymentTransaction settlementTransaction(
            Payment payment,
            SettleReportRequest request,
            String type,
            long amount
    ) {
        String transactionId = "txn_" + UUID.randomUUID();
        return new PaymentTransaction(
                transactionId,
                payment.getId(),
                payment.getJobId(),
                type,
                amount,
                payment.getCurrency(),
                "settlement_" + transactionId,
                request.reportId(),
                request.outcome().name(),
                request.reason().trim()
        );
    }

    private Payment getPayment(String paymentId) {
        return paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
    }

    private void requirePayer(Payment payment, String userId) {
        if (!payment.getPayerId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This payment belongs to another user.");
        }
    }

    private void expireIfNeeded(Payment payment) {
        if ("PENDING".equals(payment.getStatus()) && !payment.getExpiresAt().isAfter(Instant.now())) {
            payment.markExpired();
            paymentRepository.save(payment);
        }
    }

}
