package com.parttimejob.paymentservice;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PaymentWorkflowServiceTest {
    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private PaymentTransactionRepository transactionRepository;

    @Mock
    private MarketServiceClient marketServiceClient;

    @Mock
    private StripeCheckoutClient stripeCheckoutClient;

    private PaymentWorkflowService paymentWorkflowService;

    @BeforeEach
    void setUp() {
        paymentWorkflowService = new PaymentWorkflowService(
                paymentRepository,
                transactionRepository,
                marketServiceClient,
                stripeCheckoutClient
        );
    }

    @Test
    void createPaymentUsesVerifiedSelectionDetailsAndCheckoutUrl() {
        MarketSelection selection = pendingSelection();
        when(paymentRepository.findBySelectionId(selection.id())).thenReturn(Optional.empty());
        when(marketServiceClient.fetchPendingSelection(selection.id())).thenReturn(selection);
        when(paymentRepository.saveAndFlush(any(Payment.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(stripeCheckoutClient.createSession(any(Payment.class)))
                .thenReturn(new StripeCheckoutSession(
                        "cs_test_123",
                        "https://checkout.stripe.com/c/pay/cs_test_123"
                ));

        PaymentResponse response = paymentWorkflowService.createPayment("recruiter-1", selection.id());

        assertThat(response.status()).isEqualTo("PENDING");
        assertThat(response.jobId()).isEqualTo("job-1");
        assertThat(response.requestId()).isEqualTo("request-1");
        assertThat(response.amount()).isEqualTo(12500);
        assertThat(response.payerId()).isEqualTo("recruiter-1");
        assertThat(response.payeeId()).isEqualTo("worker-1");
        assertThat(response.checkoutUrl()).isEqualTo("https://checkout.stripe.com/c/pay/cs_test_123");
        verify(marketServiceClient).fetchPendingSelection(selection.id());
        verify(stripeCheckoutClient).createSession(any(Payment.class));
    }

    @Test
    void createPaymentRejectsASelectionOwnedByAnotherRecruiter() {
        MarketSelection selection = pendingSelection();
        when(paymentRepository.findBySelectionId(selection.id())).thenReturn(Optional.empty());
        when(marketServiceClient.fetchPendingSelection(selection.id())).thenReturn(selection);

        assertThatThrownBy(() -> paymentWorkflowService.createPayment("another-recruiter", selection.id()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Only the recruiter");
        verify(paymentRepository, never()).saveAndFlush(any(Payment.class));
    }

    @Test
    void createPaymentRejectsASelectionWithLessThanThirtyOneMinutesRemaining() {
        MarketSelection selection = pendingSelection(1800);
        when(paymentRepository.findBySelectionId(selection.id())).thenReturn(Optional.empty());
        when(marketServiceClient.fetchPendingSelection(selection.id())).thenReturn(selection);

        assertThatThrownBy(() -> paymentWorkflowService.createPayment("recruiter-1", selection.id()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("enough time remaining");
        verify(stripeCheckoutClient, never()).createSession(any(Payment.class));
    }

    @Test
    void reusesTheExistingStripeCheckoutSessionForTheSameSelection() {
        MarketSelection selection = pendingSelection();
        Payment payment = new Payment(
                "pay_123",
                selection.id(),
                selection.jobId(),
                selection.requestId(),
                selection.recruiterId(),
                selection.workerId(),
                selection.amount(),
                selection.currency(),
                "https://checkout.stripe.com/c/pay/cs_existing",
                selection.paymentExpiresAt()
        );
        payment.attachCheckoutSession("cs_existing", payment.getCheckoutUrl());
        when(paymentRepository.findBySelectionId(selection.id())).thenReturn(Optional.of(payment));

        PaymentResponse response = paymentWorkflowService.createPayment("recruiter-1", selection.id());

        assertThat(response.status()).isEqualTo("PENDING");
        assertThat(response.checkoutUrl()).isEqualTo(payment.getCheckoutUrl());
        verify(stripeCheckoutClient, never()).createSession(any(Payment.class));
        verify(marketServiceClient, never()).confirmPayment(any(PaymentSucceededEvent.class));
    }

    @Test
    void settlesHalfPaymentUsingFloorAndCreatesPayoutAndRefundLedgerRows() {
        Payment payment = succeededPayment(12501);
        when(paymentRepository.findBySelectionIdForUpdate(payment.getSelectionId()))
                .thenReturn(Optional.of(payment));
        when(paymentRepository.findBySettlementReportId("report-1")).thenReturn(Optional.empty());
        when(paymentRepository.saveAndFlush(payment)).thenReturn(payment);
        List<PaymentTransaction> ledgerRows = new ArrayList<>();
        when(transactionRepository.save(any(PaymentTransaction.class))).thenAnswer(invocation -> {
            PaymentTransaction transaction = invocation.getArgument(0);
            ledgerRows.add(transaction);
            return transaction;
        });

        ReportSettlementResponse response = paymentWorkflowService.settleReport(settlementRequest(
                ReportSettlementOutcome.HALF_WORKER_PAY
        ));

        assertThat(response.paymentId()).isEqualTo(payment.getId());
        assertThat(response.outcome()).isEqualTo(ReportSettlementOutcome.HALF_WORKER_PAY);
        assertThat(response.workerPayoutAmount()).isEqualTo(6250);
        assertThat(response.refundAmount()).isEqualTo(6251);
        assertThat(response.settlementStatus()).isEqualTo("SETTLED");
        assertThat(ledgerRows).extracting(PaymentTransaction::getType)
                .containsExactlyInAnyOrder("WORKER_PAYOUT", "REFUND");
        assertThat(ledgerRows).extracting(PaymentTransaction::getAmount)
                .containsExactlyInAnyOrder(6250L, 6251L);
        assertThat(ledgerRows).allSatisfy(row -> assertThat(row.getReportId()).isEqualTo("report-1"));
    }

    @Test
    void fullWorkerPayPayoutsTheWholeAmountWithoutARefund() {
        Payment payment = succeededPayment(12500);
        when(paymentRepository.findBySelectionIdForUpdate(payment.getSelectionId()))
                .thenReturn(Optional.of(payment));
        when(paymentRepository.findBySettlementReportId("report-1")).thenReturn(Optional.empty());
        when(paymentRepository.saveAndFlush(payment)).thenReturn(payment);
        List<PaymentTransaction> ledgerRows = new ArrayList<>();
        when(transactionRepository.save(any(PaymentTransaction.class))).thenAnswer(invocation -> {
            PaymentTransaction transaction = invocation.getArgument(0);
            ledgerRows.add(transaction);
            return transaction;
        });

        ReportSettlementResponse response = paymentWorkflowService.settleReport(
                settlementRequest(ReportSettlementOutcome.FULL_WORKER_PAY)
        );

        assertThat(response.workerPayoutAmount()).isEqualTo(12500);
        assertThat(response.refundAmount()).isZero();
        assertThat(ledgerRows).singleElement().satisfies(row -> {
            assertThat(row.getType()).isEqualTo("WORKER_PAYOUT");
            assertThat(row.getAmount()).isEqualTo(12500);
        });
    }

    @Test
    void retriesTheSameSettlementWithoutCreatingDuplicateLedgerRows() {
        Payment payment = succeededPayment(12500);
        when(paymentRepository.findBySelectionIdForUpdate(payment.getSelectionId()))
                .thenReturn(Optional.of(payment));
        when(paymentRepository.findBySettlementReportId("report-1"))
                .thenReturn(Optional.empty(), Optional.of(payment));
        when(paymentRepository.saveAndFlush(payment)).thenReturn(payment);
        when(transactionRepository.save(any(PaymentTransaction.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        SettleReportRequest request = settlementRequest(ReportSettlementOutcome.NO_WORKER_PAY);

        ReportSettlementResponse first = paymentWorkflowService.settleReport(request);
        ReportSettlementResponse retry = paymentWorkflowService.settleReport(request);

        assertThat(retry).isEqualTo(first);
        verify(transactionRepository, times(1)).save(any(PaymentTransaction.class));
        verify(paymentRepository, times(1)).saveAndFlush(payment);
    }

    @Test
    void rejectsAnotherOutcomeForAnAlreadySettledPayment() {
        Payment payment = succeededPayment(12500);
        payment.settle("report-1", "FULL_WORKER_PAY", "original reason", 12500, 0);
        when(paymentRepository.findBySelectionIdForUpdate(payment.getSelectionId()))
                .thenReturn(Optional.of(payment));
        when(paymentRepository.findBySettlementReportId("report-1")).thenReturn(Optional.of(payment));

        assertThatThrownBy(() -> paymentWorkflowService.settleReport(
                settlementRequest(ReportSettlementOutcome.NO_WORKER_PAY)
        ))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("different report settlement");
        verify(transactionRepository, never()).save(any(PaymentTransaction.class));
    }

    @Test
    void rejectsAReportAlreadyAssociatedWithAnotherPayment() {
        Payment payment = succeededPayment(12500);
        Payment differentPayment = new Payment(
                "pay_other",
                "selection-other",
                "job-1",
                "request-1",
                "recruiter-1",
                "worker-1",
                5000,
                "INR",
                "http://127.0.0.1:8083/checkout/pay_other",
                Instant.now().plusSeconds(3600)
        );
        when(paymentRepository.findBySelectionIdForUpdate(payment.getSelectionId()))
                .thenReturn(Optional.of(payment));
        when(paymentRepository.findBySettlementReportId("report-1")).thenReturn(Optional.of(differentPayment));

        assertThatThrownBy(() -> paymentWorkflowService.settleReport(
                settlementRequest(ReportSettlementOutcome.FULL_WORKER_PAY)
        ))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("another payment");
        verify(transactionRepository, never()).save(any(PaymentTransaction.class));
    }

    @Test
    void rejectsSettlingAPaymentThatHasNotSucceeded() {
        Payment payment = new Payment(
                "pay_pending",
                "selection-1",
                "job-1",
                "request-1",
                "recruiter-1",
                "worker-1",
                12500,
                "INR",
                "http://127.0.0.1:8083/checkout/pay_pending",
                Instant.now().plusSeconds(600)
        );
        when(paymentRepository.findBySelectionIdForUpdate(payment.getSelectionId()))
                .thenReturn(Optional.of(payment));

        assertThatThrownBy(() -> paymentWorkflowService.settleReport(
                settlementRequest(ReportSettlementOutcome.FULL_WORKER_PAY)
        ))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Only a succeeded payment");
        verify(transactionRepository, never()).save(any(PaymentTransaction.class));
    }

    @Test
    void omitsZeroValuePayoutTransactionForNoWorkerPay() {
        Payment payment = succeededPayment(12500);
        when(paymentRepository.findBySelectionIdForUpdate(payment.getSelectionId()))
                .thenReturn(Optional.of(payment));
        when(paymentRepository.findBySettlementReportId("report-1")).thenReturn(Optional.empty());
        when(paymentRepository.saveAndFlush(payment)).thenReturn(payment);
        List<PaymentTransaction> ledgerRows = new ArrayList<>();
        when(transactionRepository.save(any(PaymentTransaction.class))).thenAnswer(invocation -> {
            PaymentTransaction transaction = invocation.getArgument(0);
            ledgerRows.add(transaction);
            return transaction;
        });

        ReportSettlementResponse response = paymentWorkflowService.settleReport(
                settlementRequest(ReportSettlementOutcome.NO_WORKER_PAY)
        );

        assertThat(response.workerPayoutAmount()).isZero();
        assertThat(response.refundAmount()).isEqualTo(12500);
        assertThat(ledgerRows).singleElement().satisfies(row -> {
            assertThat(row.getType()).isEqualTo("REFUND");
            assertThat(row.getAmount()).isPositive();
        });
    }

    private Payment succeededPayment(long amount) {
        Payment payment = new Payment(
                "pay_settle",
                "selection-1",
                "job-1",
                "request-1",
                "recruiter-1",
                "worker-1",
                amount,
                "INR",
                "http://127.0.0.1:8083/checkout/pay_settle",
                Instant.now().plusSeconds(600)
        );
        payment.markSucceeded(Instant.now(), "cs_test_123");
        return payment;
    }

    private SettleReportRequest settlementRequest(ReportSettlementOutcome outcome) {
        return new SettleReportRequest("selection-1", "report-1", outcome, "work completed");
    }

    private MarketSelection pendingSelection() {
        return pendingSelection(3600);
    }

    private MarketSelection pendingSelection(long secondsUntilExpiry) {
        return new MarketSelection(
                "selection-1",
                "job-1",
                "request-1",
                "worker-1",
                "recruiter-1",
                "PENDING_PAYMENT",
                12500,
                "INR",
                Instant.now().plusSeconds(secondsUntilExpiry)
        );
    }
}
