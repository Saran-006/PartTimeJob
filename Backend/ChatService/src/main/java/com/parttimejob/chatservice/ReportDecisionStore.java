package com.parttimejob.chatservice;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class ReportDecisionStore {
    private final ReportRepository reportRepository;
    private final ReportEventRepository eventRepository;

    public ReportDecisionStore(ReportRepository reportRepository, ReportEventRepository eventRepository) {
        this.reportRepository = reportRepository;
        this.eventRepository = eventRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Report prepare(String reportId, String userId, String outcome, String reason) {
        Report report = reportRepository.findByIdForUpdate(reportId).orElseThrow(ReportNotFoundException::new);
        if ("RESOLVED".equals(report.getStatus())) {
            if (outcome.equals(report.getDecisionOutcome()) && reason.equals(report.getDecisionReason())) return report;
            throw new ReportConflictException("This report already has a different final decision.");
        }
        if (!"UNDER_REVIEW".equals(report.getStatus())) {
            throw new ReportConflictException("Reports must be under review before an admin decision.");
        }
        if (report.getDecisionOutcome() != null
                && (!outcome.equals(report.getDecisionOutcome()) || !reason.equals(report.getDecisionReason()))) {
            throw new ReportConflictException("Retry the existing decision with the same outcome and reason.");
        }
        if (report.getDecisionOutcome() == null) {
            report.setDecision(outcome, reason);
            reportRepository.save(report);
            addEvent(reportId, userId, "DECISION_SUBMITTED", outcome + ": " + reason);
        }
        return report;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void saveSettlement(String reportId, String userId, SettlementResponse settlement) {
        Report report = reportRepository.findByIdForUpdate(reportId).orElseThrow(ReportNotFoundException::new);
        report.applySettlement(settlement);
        reportRepository.save(report);
        addEvent(reportId, userId, "SETTLEMENT_COMPLETED",
                "Payment " + settlement.payment_id() + " settled as " + settlement.outcome()
                        + "; worker payout " + settlement.worker_payout_amount()
                        + "; refund " + settlement.refund_amount() + ".");
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Report finish(String reportId, String userId) {
        Report report = reportRepository.findByIdForUpdate(reportId).orElseThrow(ReportNotFoundException::new);
        report.updateStatus("RESOLVED");
        reportRepository.save(report);
        addEvent(reportId, userId, "RESOLVED", report.getDecisionOutcome() + ": " + report.getDecisionReason());
        return report;
    }

    private void addEvent(String reportId, String actorId, String event, String details) {
        eventRepository.save(new ReportEvent(
                "revt_" + UUID.randomUUID().toString().replace("-", ""),
                reportId, actorId, event, details
        ));
    }
}
