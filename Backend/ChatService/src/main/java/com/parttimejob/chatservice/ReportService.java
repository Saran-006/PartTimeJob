package com.parttimejob.chatservice;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class ReportService {
    private static final Set<String> ACTIVE_STATUSES = Set.of("OPEN", "UNDER_REVIEW", "AWAITING_RESPONSE");
    private static final Set<String> OUTCOMES = Set.of("FULL_WORKER_PAY", "HALF_WORKER_PAY", "NO_WORKER_PAY");

    private final ReportRepository reportRepository;
    private final ReportMessageRepository messageRepository;
    private final ReportEventRepository eventRepository;
    private final ChatRepository chatRepository;
    private final MessageRepository chatMessageRepository;
    private final ReportIntegrationClient integrations;
    private final ReportDecisionStore decisionStore;
    private final ObjectMapper objectMapper;
    private final Set<String> adminUserIds;

    public ReportService(ReportRepository reportRepository,
                         ReportMessageRepository messageRepository,
                         ReportEventRepository eventRepository,
                         ChatRepository chatRepository,
                         MessageRepository chatMessageRepository,
                         ReportIntegrationClient integrations,
                         ReportDecisionStore decisionStore,
                         ObjectMapper objectMapper,
                         @Value("${app.reports.admin-user-ids:}") String adminUserIds) {
        this.reportRepository = reportRepository;
        this.messageRepository = messageRepository;
        this.eventRepository = eventRepository;
        this.chatRepository = chatRepository;
        this.chatMessageRepository = chatMessageRepository;
        this.integrations = integrations;
        this.decisionStore = decisionStore;
        this.objectMapper = objectMapper;
        this.adminUserIds = Arrays.stream(adminUserIds.split(","))
                .map(String::trim).filter(value -> !value.isEmpty()).collect(java.util.stream.Collectors.toUnmodifiableSet());
    }

    public boolean isAdmin(String userId) {
        return userId != null && adminUserIds.contains(userId);
    }

    @Transactional
    public ReportListItem create(String userId, CreateReportRequest request) {
        requireText(userId, "Authentication is required.");
        if (request == null) throw new ReportValidationException("A report request body is required.");
        requireText(request.assignment_id(), "assignment_id is required.");
        requireLength(request.type(), "type", 1, 64);
        requireLength(request.subject(), "subject", 3, 200);
        requireLength(request.description(), "description", 10, 5000);

        ReportContext context = fetchContext(request.assignment_id());
        if (context == null || !request.assignment_id().equals(context.assignment_id())
                || blank(context.worker_id()) || blank(context.recruiter_id())
                || blank(context.selection_id()) || blank(context.job_id())) {
            throw new ReportIntegrationException("MarketService returned incomplete report context.");
        }
        String type = request.type().trim().toUpperCase();
        validateTypeAndRole(type, request.description(), userId, context);

        if (reportRepository.existsByAssignmentIdAndStatusIn(context.assignment_id(), ACTIVE_STATUSES)) {
            throw new ReportConflictException("An active report already exists for this assignment.");
        }

        String id = "rpt_" + UUID.randomUUID().toString().replace("-", "");
        String evidence;
        try {
            Map<String, Object> snapshot = objectMapper.convertValue(context, new TypeReference<>() {});
            List<Message> chatMessages = blank(context.chat_id())
                    ? List.of()
                    : chatMessageRepository.findLatestForChat(context.chat_id(), PageRequest.of(0, 200));
            List<MessageSummary> chatEvidence = chatMessages.stream()
                    .sorted(Comparator.comparing(Message::getCreatedAt))
                    .map(message -> new MessageSummary(
                            message.getId(), message.getChatId(), message.getSenderId(), message.getText(),
                            message.getCreatedAt(), message.getReadAt()))
                    .toList();
            snapshot.put("assignment_chat_messages", chatEvidence);
            evidence = objectMapper.writeValueAsString(snapshot);
        } catch (Exception error) {
            throw new ReportIntegrationException("Could not persist the assignment evidence snapshot.", error);
        }
        Report report = new Report(
                id,
                context.assignment_id(),
                context.selection_id(),
                userId,
                context.worker_id(),
                context.recruiter_id(),
                type,
                request.subject().trim(),
                request.description().trim(),
                evidence
        );
        reportRepository.saveAndFlush(report);
        messageRepository.save(new ReportMessage(newId("rmsg_"), id, userId, request.description().trim()));
        addEvent(id, userId, "CREATED", "Report opened.");
        try {
            integrations.open(context.assignment_id(), id);
        } catch (RestClientException error) {
            throw new ReportIntegrationException("MarketService could not lock this assignment report.", error);
        }
        return summary(report);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> list(String userId) {
        boolean admin = isAdmin(userId);
        List<ReportListItem> ownReports = reportRepository.findByReporterIdOrWorkerIdOrRecruiterIdOrderByCreatedAtDesc(
                        userId, userId, userId)
                .stream().map(this::summary).toList();
        List<ReportListItem> queue = admin
                ? reportRepository.findAllByOrderByCreatedAtDesc().stream()
                    .filter(report -> ACTIVE_STATUSES.contains(report.getStatus()))
                    .map(this::summary).toList()
                : List.of();
        return Map.of("items", ownReports, "is_admin", admin, "review_queue", queue);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String reportId, String userId) {
        Report report = findAccessible(reportId, userId);
        List<ReportEventView> events = combinedEvents(report);
        Map<String, Object> evidence;
        try {
            evidence = objectMapper.readValue(report.getEvidenceSnapshot(), new TypeReference<>() {});
        } catch (Exception error) {
            throw new ReportIntegrationException("The saved evidence snapshot could not be read.", error);
        }
        int progress = switch (report.getStatus()) {
            case "RESOLVED" -> 100;
            case "UNDER_REVIEW", "AWAITING_RESPONSE" -> 50;
            default -> 0;
        };
        return Map.of(
                "report", summary(report),
                "evidence_snapshot", evidence,
                "events", events,
                "is_admin", isAdmin(userId),
                "progress_percent", progress
        );
    }

    @Transactional
    public ReportEventView addMessage(String reportId, String userId, String message) {
        Report report = findAccessible(reportId, userId);
        requireLength(message, "message", 1, 5000);
        if ("RESOLVED".equals(report.getStatus())) {
            throw new ReportConflictException("Resolved reports cannot receive new messages.");
        }
        String content = message.trim();
        ReportMessage saved = messageRepository.save(
                new ReportMessage(newId("rmsg_"), reportId, userId, content));
        if ("AWAITING_RESPONSE".equals(report.getStatus()) && isParticipant(report, userId)) {
            report.updateStatus("UNDER_REVIEW");
            reportRepository.save(report);
            addEvent(reportId, userId, "REVIEW_RESUMED", "Participant responded; review resumed.");
        }
        return new ReportEventView(saved.getId(), "MESSAGE", saved.getSenderId(), saved.getMessage(), saved.getCreatedAt());
    }

    @Transactional
    public Map<String, Object> review(String reportId, String userId, ReviewRequest request) {
        requireAdmin(userId);
        if (request == null) throw new ReportValidationException("A review request body is required.");
        String action = request.action() == null ? "" : request.action().trim().toUpperCase();
        if (!Set.of("START_REVIEW", "REQUEST_INFO").contains(action)) {
            throw new ReportValidationException("action must be START_REVIEW or REQUEST_INFO.");
        }
        Report report = findForUpdate(reportId);
        ensureActive(report);
        if ("REQUEST_INFO".equals(action)) requireLength(request.message(), "message", 1, 5000);
        if (!blank(request.message())) {
            messageRepository.save(new ReportMessage(
                    newId("rmsg_"), reportId, userId, request.message().trim()));
        }
        String newStatus = "REQUEST_INFO".equals(action) ? "AWAITING_RESPONSE" : "UNDER_REVIEW";
        report.updateStatus(newStatus);
        reportRepository.save(report);
        addEvent(reportId, userId, action, "Status changed to " + newStatus + ".");
        return Map.of("report", summary(report));
    }

    public Map<String, Object> decide(String reportId, String userId, DecisionRequest request) {
        requireAdmin(userId);
        if (request == null) throw new ReportValidationException("A decision request body is required.");
        String outcome = request.outcome() == null ? "" : request.outcome().trim().toUpperCase();
        requireLength(request.reason(), "reason", 3, 1000);
        if (!OUTCOMES.contains(outcome)) {
            throw new ReportValidationException("outcome must be FULL_WORKER_PAY, HALF_WORKER_PAY, or NO_WORKER_PAY.");
        }
        Report report = decisionStore.prepare(reportId, userId, outcome, request.reason().trim());
        if ("RESOLVED".equals(report.getStatus())) return Map.of("report", summary(report));

        SettlementResponse settlement;
        try {
            settlement = integrations.settle(report, outcome, request.reason().trim());
            if (settlement == null || settlement.payment_id() == null
                    || !outcome.equals(settlement.outcome()) || settlement.settlement_status() == null) {
                throw new ReportIntegrationException("PaymentService returned an incomplete or mismatched settlement.");
            }
            decisionStore.saveSettlement(reportId, userId, settlement);
            integrations.resolve(report, outcome);
        } catch (RestClientException error) {
            throw new ReportIntegrationException("A report settlement callback failed; the decision can be retried.", error);
        }
        Report resolved = decisionStore.finish(reportId, userId);
        return Map.of("report", summary(resolved));
    }

    private ReportContext fetchContext(String assignmentId) {
        try {
            return integrations.fetchContext(assignmentId);
        } catch (RestClientException error) {
            throw new ReportIntegrationException("Could not retrieve assignment report context from MarketService.", error);
        }
    }

    private void validateTypeAndRole(String type, String description, String userId, ReportContext context) {
        switch (type) {
            case "UNCLEAR_REWORK" -> {
                if (!context.worker_id().equals(userId)) throw new ReportForbiddenException("Only the worker may report unclear rework.");
                if (blank(context.chat_id())) throw new ReportValidationException("The assignment has no existing chat to review.");
                Chat chat = chatRepository.findById(context.chat_id())
                        .orElseThrow(() -> new ReportValidationException("The assignment chat is unavailable."));
                if (!context.job_id().equals(chat.getJobId())
                        || !isParticipant(chat, userId)
                        || !chatMessageRepository.existsByChatIdAndSenderId(chat.getId(), userId)) {
                    throw new ReportValidationException("Send a clarification message in the assignment chat before reporting unclear rework.");
                }
            }
            case "RECRUITER_NON_RESPONSE" -> {
                if (!context.recruiter_id().equals(userId)) throw new ReportForbiddenException("Only the recruiter may report non-response.");
                if (context.chat_expires_at() == null || Instant.now().isBefore(context.chat_expires_at())) {
                    throw new ReportValidationException("Recruiter non-response may be reported only after the assignment chat expires.");
                }
                String submissionStatus = context.submission_status();
                if (!blank(submissionStatus) && !Set.of("NONE", "NOT_SUBMITTED", "NO_SUBMISSION")
                        .contains(submissionStatus.trim().toUpperCase())) {
                    throw new ReportValidationException("Recruiter non-response cannot be reported after a work submission exists.");
                }
                Chat chat = findAssignmentChat(context);
                Message latestRecruiterMessage = chatMessageRepository
                        .findTopByChatIdAndSenderIdOrderByCreatedAtDescIdDesc(chat.getId(), context.recruiter_id());
                if (latestRecruiterMessage == null) {
                    throw new ReportValidationException("Recruiter non-response requires at least one recruiter message in the assignment chat.");
                }
                if (chatMessageRepository.existsWorkerReplyAfterRecruiterMessage(
                        chat.getId(),
                        context.worker_id(),
                        latestRecruiterMessage.getCreatedAt(),
                        latestRecruiterMessage.getId())) {
                    throw new ReportValidationException("Recruiter non-response cannot be reported after the worker has replied to the latest recruiter message.");
                }
            }
            case "RECRUITER_UNFAIRNESS" -> {
                if (!context.worker_id().equals(userId)) throw new ReportForbiddenException("Only the worker may report recruiter unfairness.");
                if (!Set.of("PENDING_REVIEW", "CHANGES_REQUESTED", "PENDING", "REJECTED").contains(
                        context.submission_status() == null ? "" : context.submission_status().trim().toUpperCase())) {
                    throw new ReportValidationException("Recruiter unfairness requires a PENDING_REVIEW or CHANGES_REQUESTED submission.");
                }
            }
            case "UNABLE_TO_COMPLETE" -> {
                if (!context.worker_id().equals(userId)) throw new ReportForbiddenException("Only the worker may report inability to complete.");
                if (description.trim().length() < 30) {
                    throw new ReportValidationException("Describe the partial progress and why the assignment cannot be completed.");
                }
            }
            default -> throw new ReportValidationException(
                    "type must be UNCLEAR_REWORK, RECRUITER_NON_RESPONSE, RECRUITER_UNFAIRNESS, or UNABLE_TO_COMPLETE.");
        }
    }

    private Report findAccessible(String id, String userId) {
        Report report = reportRepository.findById(id).orElseThrow(ReportNotFoundException::new);
        if (!isAdmin(userId) && !report.getReporterId().equals(userId)
                && !report.getWorkerId().equals(userId) && !report.getRecruiterId().equals(userId)) {
            throw new ReportForbiddenException("Only report participants and configured admins may access this report.");
        }
        return report;
    }

    private Report findForUpdate(String id) {
        return reportRepository.findByIdForUpdate(id).orElseThrow(ReportNotFoundException::new);
    }

    private void ensureActive(Report report) {
        if (!ACTIVE_STATUSES.contains(report.getStatus())) {
            throw new ReportConflictException("This report is no longer active.");
        }
    }

    private void requireAdmin(String userId) {
        if (!isAdmin(userId)) throw new ReportForbiddenException("This action is restricted to configured report admins.");
    }

    private boolean isParticipant(Chat chat, String userId) {
        return chat.getUserOneId().equals(userId) || chat.getUserTwoId().equals(userId);
    }

    private Chat findAssignmentChat(ReportContext context) {
        if (blank(context.chat_id())) {
            throw new ReportValidationException("The assignment has no existing chat to review.");
        }
        Chat chat = chatRepository.findById(context.chat_id())
                .orElseThrow(() -> new ReportValidationException("The assignment chat is unavailable."));
        boolean correctParticipants = isParticipant(chat, context.worker_id())
                && isParticipant(chat, context.recruiter_id())
                && !context.worker_id().equals(context.recruiter_id());
        if (!context.job_id().equals(chat.getJobId()) || !correctParticipants) {
            throw new ReportValidationException("The assignment chat does not match the MarketService report context.");
        }
        return chat;
    }

    private boolean isParticipant(Report report, String userId) {
        return report.getReporterId().equals(userId)
                || report.getWorkerId().equals(userId)
                || report.getRecruiterId().equals(userId);
    }

    private ReportListItem summary(Report report) {
        String respondent = report.getReporterId().equals(report.getWorkerId())
                ? report.getRecruiterId() : report.getWorkerId();
        return new ReportListItem(
                report.getId(), report.getAssignmentId(), report.getType(), report.getSubject(), report.getStatus(),
                report.getDecisionOutcome(), report.getDecisionReason(), report.getWorkerPayoutAmount(),
                report.getRefundAmount(), report.getCreatedAt(), report.getUpdatedAt(), report.getReporterId(), respondent
        );
    }

    private List<ReportEventView> combinedEvents(Report report) {
        List<ReportEventView> result = new ArrayList<>();
        eventRepository.findByReportIdOrderByCreatedAtAsc(report.getId()).forEach(event -> result.add(
                new ReportEventView(event.getId(), event.getEvent(), event.getActorId(), event.getDetails(), event.getCreatedAt())
        ));
        messageRepository.findByReportIdOrderByCreatedAtAsc(report.getId()).forEach(message -> result.add(
                new ReportEventView(message.getId(), "MESSAGE", message.getSenderId(), message.getMessage(), message.getCreatedAt())
        ));
        result.sort(Comparator.comparing(ReportEventView::created_at));
        return result;
    }

    private void addEvent(String reportId, String actorId, String event, String details) {
        eventRepository.save(new ReportEvent(newId("revt_"), reportId, actorId, event, details));
    }

    private static String newId(String prefix) {
        return prefix + UUID.randomUUID().toString().replace("-", "");
    }

    private static void requireLength(String value, String field, int min, int max) {
        if (value == null || value.trim().length() < min || value.trim().length() > max) {
            throw new ReportValidationException(field + " must contain between " + min + " and " + max + " characters.");
        }
    }

    private static void requireText(String value, String message) {
        if (blank(value)) throw new ReportValidationException(message);
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }
}
