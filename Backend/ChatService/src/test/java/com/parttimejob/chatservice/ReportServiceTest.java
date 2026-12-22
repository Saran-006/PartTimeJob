package com.parttimejob.chatservice;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReportServiceTest {
    @Mock private ReportRepository reportRepository;
    @Mock private ReportMessageRepository reportMessageRepository;
    @Mock private ReportEventRepository reportEventRepository;
    @Mock private ChatRepository chatRepository;
    @Mock private MessageRepository chatMessageRepository;
    @Mock private ReportIntegrationClient integrations;
    @Mock private ReportDecisionStore decisionStore;

    private ReportService service;
    private Report report;

    @BeforeEach
    void setUp() {
        service = new ReportService(
                reportRepository,
                reportMessageRepository,
                reportEventRepository,
                chatRepository,
                chatMessageRepository,
                integrations,
                decisionStore,
                new ObjectMapper().findAndRegisterModules(),
                "admin-one, admin-two"
        );
        report = new Report(
                "rpt-one", "assignment-one", "selection-one", "worker-one", "worker-one", "recruiter-one",
                "RECRUITER_UNFAIRNESS", "Unfair rejection", "The rejection was unfair and has no explanation.",
                "{}"
        );
    }

    @Test
    void rejectsUnclearReworkReportFromRecruiter() {
        when(integrations.fetchContext("assignment-one")).thenReturn(context());

        assertThatThrownBy(() -> service.create("recruiter-one", new CreateReportRequest(
                "assignment-one", "UNCLEAR_REWORK", "Unclear rework", "I could not understand what needed to change."
        ))).isInstanceOf(ReportForbiddenException.class)
                .hasMessageContaining("Only the worker");

        verify(reportRepository, never()).saveAndFlush(any());
        verify(integrations, never()).open(any(), any());
    }

    @Test
    void recruiterCannotReportNonResponseBeforeChatExpires() {
        when(integrations.fetchContext("assignment-one")).thenReturn(context());

        assertThatThrownBy(() -> service.create("recruiter-one", new CreateReportRequest(
                "assignment-one", "RECRUITER_NON_RESPONSE", "No response", "The worker has not responded yet."
        ))).isInstanceOf(ReportValidationException.class)
                .hasMessageContaining("only after the assignment chat expires");

        verify(reportRepository, never()).saveAndFlush(any());
    }

    @Test
    void recruiterCannotReportNonResponseWithoutARecruiterChatMessage() {
        stubExpiredRecruiterContext(null);
        stubAssignmentChat();
        when(chatMessageRepository.findTopByChatIdAndSenderIdOrderByCreatedAtDescIdDesc(
                "chat-one", "recruiter-one")).thenReturn(null);

        assertThatThrownBy(() -> service.create("recruiter-one", nonResponseRequest()))
                .isInstanceOf(ReportValidationException.class)
                .hasMessageContaining("at least one recruiter message");
    }

    @Test
    void recruiterCannotReportNonResponseAfterWorkerRepliedToLatestMessage() {
        stubExpiredRecruiterContext(null);
        stubAssignmentChat();
        Message latestRecruiterMessage = new Message(
                "msg-recruiter-latest", "chat-one", "recruiter-one", "Please send the update.");
        when(chatMessageRepository.findTopByChatIdAndSenderIdOrderByCreatedAtDescIdDesc(
                "chat-one", "recruiter-one")).thenReturn(latestRecruiterMessage);
        when(chatMessageRepository.existsWorkerReplyAfterRecruiterMessage(
                "chat-one", "worker-one", latestRecruiterMessage.getCreatedAt(), latestRecruiterMessage.getId()))
                .thenReturn(true);

        assertThatThrownBy(() -> service.create("recruiter-one", nonResponseRequest()))
                .isInstanceOf(ReportValidationException.class)
                .hasMessageContaining("worker has replied");
    }

    @Test
    void recruiterCanReportNonResponseWhenLatestRecruiterMessageHasNoWorkerReply() {
        stubExpiredRecruiterContext(null);
        stubAssignmentChat();
        Message latestRecruiterMessage = new Message(
                "msg-recruiter-latest", "chat-one", "recruiter-one", "Please send the update.");
        when(chatMessageRepository.findTopByChatIdAndSenderIdOrderByCreatedAtDescIdDesc(
                "chat-one", "recruiter-one")).thenReturn(latestRecruiterMessage);
        when(chatMessageRepository.existsWorkerReplyAfterRecruiterMessage(
                "chat-one", "worker-one", latestRecruiterMessage.getCreatedAt(), latestRecruiterMessage.getId()))
                .thenReturn(false);

        assertThat(service.create("recruiter-one", nonResponseRequest()).status()).isEqualTo("OPEN");
        verify(integrations).open(org.mockito.ArgumentMatchers.eq("assignment-one"), any());
    }

    @Test
    void recruiterCannotReportNonResponseWhenSubmissionExists() {
        stubExpiredRecruiterContext("PENDING_REVIEW");

        assertThatThrownBy(() -> service.create("recruiter-one", nonResponseRequest()))
                .isInstanceOf(ReportValidationException.class)
                .hasMessageContaining("after a work submission exists");
        verify(chatMessageRepository, never())
                .findTopByChatIdAndSenderIdOrderByCreatedAtDescIdDesc(any(), any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"PENDING_REVIEW", "CHANGES_REQUESTED", "PENDING", "REJECTED"})
    void allowsWorkerUnfairnessReportsForEligibleSubmissionStates(String status) {
        when(integrations.fetchContext("assignment-one")).thenReturn(context(status, null, null));

        assertThat(service.create("worker-one", new CreateReportRequest(
                "assignment-one", "RECRUITER_UNFAIRNESS", "Unfair decision",
                "The submission decision was unfair and has no explanation."
        )).type()).isEqualTo("RECRUITER_UNFAIRNESS");
    }

    @Test
    void rejectsWorkerUnfairnessForOtherSubmissionStates() {
        when(integrations.fetchContext("assignment-one")).thenReturn(context("APPROVED", null, null));

        assertThatThrownBy(() -> service.create("worker-one", new CreateReportRequest(
                "assignment-one", "RECRUITER_UNFAIRNESS", "Unfair decision",
                "The submission decision was unfair and has no explanation."
        ))).isInstanceOf(ReportValidationException.class)
                .hasMessageContaining("PENDING_REVIEW or CHANGES_REQUESTED");
    }

    @Test
    void unclearReworkRequiresAClarificationInTheAssignmentChat() {
        when(integrations.fetchContext("assignment-one")).thenReturn(context());
        when(chatRepository.findById("chat-one")).thenReturn(Optional.of(new Chat(
                "chat-one", "job-one", "worker-one", "recruiter-one", Instant.now().plusSeconds(3600)
        )));
        when(chatMessageRepository.existsByChatIdAndSenderId("chat-one", "worker-one")).thenReturn(false);

        assertThatThrownBy(() -> service.create("worker-one", new CreateReportRequest(
                "assignment-one", "UNCLEAR_REWORK", "Unclear rework", "I could not understand what needed to change."
        ))).isInstanceOf(ReportValidationException.class)
                .hasMessageContaining("clarification message");
    }

    @Test
    void deniesReportReadToNonParticipantAndNonAdmin() {
        when(reportRepository.findById("rpt-one")).thenReturn(Optional.of(report));

        assertThatThrownBy(() -> service.get("rpt-one", "stranger"))
                .isInstanceOf(ReportForbiddenException.class);
    }

    @Test
    void requestedInformationMovesBackUnderReviewAfterParticipantReply() {
        when(reportRepository.findByIdForUpdate("rpt-one")).thenReturn(Optional.of(report));
        when(reportRepository.findById("rpt-one")).thenReturn(Optional.of(report));
        when(reportRepository.save(any(Report.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(reportMessageRepository.save(any(ReportMessage.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(reportEventRepository.save(any(ReportEvent.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.review("rpt-one", "admin-one", new ReviewRequest("REQUEST_INFO", "Please provide the missing proof."));
        assertThat(report.getStatus()).isEqualTo("AWAITING_RESPONSE");

        ReportEventView response = service.addMessage("rpt-one", "worker-one", "I have added the requested detail.");
        assertThat(response.event_type()).isEqualTo("MESSAGE");
        assertThat(report.getStatus()).isEqualTo("UNDER_REVIEW");
        verify(reportEventRepository).save(argThat(event -> "REVIEW_RESUMED".equals(event.getEvent())));
    }

    @Test
    void onlyConfiguredAdminsCanStartReview() {
        assertThatThrownBy(() -> service.review("rpt-one", "worker-one", new ReviewRequest("START_REVIEW", null)))
                .isInstanceOf(ReportForbiddenException.class);
    }

    @Test
    void rejectsDecisionReasonOverPaymentServiceLimitBeforeCallingCallbacks() {
        assertThatThrownBy(() -> service.decide(
                "rpt-one", "admin-one", new DecisionRequest("FULL_WORKER_PAY", "x".repeat(1001))))
                .isInstanceOf(ReportValidationException.class)
                .hasMessageContaining("reason must contain between 3 and 1000 characters");

        verifyNoInteractions(decisionStore, integrations);
    }

    private ReportContext context() {
        return context(null, Instant.now().plusSeconds(3600), "chat-one");
    }

    private ReportContext context(String submissionStatus, Instant chatExpiresAt, String chatId) {
        return new ReportContext(
                "assignment-one", "selection-one", "job-one", "worker-one", "recruiter-one", "ACTIVE",
                submissionStatus, null, null, chatId, chatExpiresAt, null, null
        );
    }

    private void stubExpiredRecruiterContext(String submissionStatus) {
        when(integrations.fetchContext("assignment-one"))
                .thenReturn(context(submissionStatus, Instant.now().minusSeconds(1), "chat-one"));
    }

    private void stubAssignmentChat() {
        when(chatRepository.findById("chat-one")).thenReturn(Optional.of(new Chat(
                "chat-one", "job-one", "worker-one", "recruiter-one", Instant.now().minusSeconds(1)
        )));
    }

    private CreateReportRequest nonResponseRequest() {
        return new CreateReportRequest(
                "assignment-one", "RECRUITER_NON_RESPONSE", "No response", "The worker has not responded."
        );
    }
}
