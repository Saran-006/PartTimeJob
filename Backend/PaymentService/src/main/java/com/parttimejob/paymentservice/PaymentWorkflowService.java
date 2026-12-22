package com.parttimejob.paymentservice;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Currency;
import java.util.Locale;
import java.util.UUID;

@Service
public class PaymentWorkflowService {
    private static final DateTimeFormatter EXPIRY_FORMAT =
            DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a").withZone(ZoneId.systemDefault());

    private final PaymentRepository paymentRepository;
    private final PaymentTransactionRepository transactionRepository;
    private final MarketServiceClient marketServiceClient;
    private final String checkoutBaseUrl;
    private final String frontendUrl;

    public PaymentWorkflowService(
            PaymentRepository paymentRepository,
            PaymentTransactionRepository transactionRepository,
            MarketServiceClient marketServiceClient,
            @Value("${app.payment.checkout-base-url}") String checkoutBaseUrl,
            @Value("${app.payment.frontend-url}") String frontendUrl
    ) {
        this.paymentRepository = paymentRepository;
        this.transactionRepository = transactionRepository;
        this.marketServiceClient = marketServiceClient;
        this.checkoutBaseUrl = checkoutBaseUrl.replaceAll("/+$", "");
        this.frontendUrl = frontendUrl;
    }

    @Transactional
    public PaymentResponse createPayment(String recruiterId, String selectionId) {
        var existingPayment = paymentRepository.findBySelectionId(selectionId);
        if (existingPayment.isPresent()) {
            Payment payment = existingPayment.get();
            requirePayer(payment, recruiterId);
            return PaymentResponse.from(payment);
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
        if (selection.amount() <= 0 || !"INR".equals(selection.currency())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The selection has an unsupported amount or currency."
            );
        }

        String paymentId = "pay_" + UUID.randomUUID();
        String checkoutUrl = checkoutBaseUrl + "/checkout/" + paymentId;
        Payment payment = new Payment(
                paymentId,
                selection.id(),
                selection.jobId(),
                selection.requestId(),
                selection.recruiterId(),
                selection.workerId(),
                selection.amount(),
                selection.currency(),
                checkoutUrl,
                selection.paymentExpiresAt()
        );
        return PaymentResponse.from(paymentRepository.save(payment));
    }

    @Transactional
    public PaymentResponse getPayment(String paymentId, String userId) {
        Payment payment = getPayment(paymentId);
        requirePayer(payment, userId);
        expireIfNeeded(payment);
        return PaymentResponse.from(payment);
    }

    @Transactional
    public PaymentCheckoutView getCheckout(String paymentId) {
        Payment payment = getPayment(paymentId);
        expireIfNeeded(payment);
        return checkoutView(payment);
    }

    @Transactional
    public PaymentResponse pay(String paymentId) {
        Payment payment = paymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found."));
        expireIfNeeded(payment);
        if ("EXPIRED".equals(payment.getStatus())) {
            return PaymentResponse.from(payment);
        }
        if ("SUCCEEDED".equals(payment.getStatus())) {
            return PaymentResponse.from(payment);
        }
        if (!"PENDING".equals(payment.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This payment is no longer available."
            );
        }

        MarketSelection selection = marketServiceClient.fetchPendingSelection(payment.getSelectionId());
        if (!payment.getPayerId().equals(selection.recruiterId())
                || !payment.getPayeeId().equals(selection.workerId())
                || !payment.getJobId().equals(selection.jobId())
                || !payment.getRequestId().equals(selection.requestId())
                || payment.getAmount() != selection.amount()
                || !payment.getCurrency().equals(selection.currency())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The selection no longer matches this payment."
            );
        }

        Instant verifiedAt = Instant.now();
        String eventId = "demo_evt_" + UUID.randomUUID();
        payment.markSucceeded(verifiedAt, "demo_ref_" + UUID.randomUUID());
        paymentRepository.saveAndFlush(payment);
        transactionRepository.save(new PaymentTransaction(
                "txn_" + UUID.randomUUID(),
                payment.getId(),
                payment.getJobId(),
                payment.getAmount(),
                payment.getCurrency(),
                eventId
        ));
        marketServiceClient.confirmPayment(new PaymentSucceededEvent(
                eventId,
                payment.getId(),
                payment.getSelectionId(),
                payment.getAmount(),
                payment.getCurrency(),
                verifiedAt
        ));
        return PaymentResponse.from(payment);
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

    private PaymentCheckoutView checkoutView(Payment payment) {
        return new PaymentCheckoutView(
                payment.getId(),
                formatAmount(payment.getAmount(), payment.getCurrency()),
                payment.getCurrency(),
                payment.getStatus(),
                EXPIRY_FORMAT.format(payment.getExpiresAt()),
                frontendUrl
        );
    }

    private String formatAmount(long amount, String currency) {
        NumberFormat formatter = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("en-IN"));
        formatter.setCurrency(Currency.getInstance(currency));
        formatter.setMinimumFractionDigits(2);
        formatter.setMaximumFractionDigits(2);
        return formatter.format(BigDecimal.valueOf(amount, 2));
    }
}
