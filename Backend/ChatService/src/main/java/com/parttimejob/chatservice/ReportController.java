package com.parttimejob.chatservice;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/reports")
public class ReportController {
    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    @PostMapping
    public Map<String, Object> create(@AuthenticationPrincipal String userId,
                                      @RequestBody(required = false) CreateReportRequest request) {
        return Map.of("report", reportService.create(userId, request));
    }

    @GetMapping
    public Map<String, Object> list(@AuthenticationPrincipal String userId) {
        return reportService.list(userId);
    }

    @GetMapping("/{id}")
    public Map<String, Object> get(@AuthenticationPrincipal String userId, @PathVariable String id) {
        return reportService.get(id, userId);
    }

    @PostMapping("/{id}/messages")
    public Map<String, Object> addMessage(@AuthenticationPrincipal String userId,
                                          @PathVariable String id,
                                          @RequestBody(required = false) ReportMessageRequest request) {
        return Map.of("event", reportService.addMessage(id, userId, request == null ? null : request.message()));
    }

    @PostMapping("/{id}/review")
    public Map<String, Object> review(@AuthenticationPrincipal String userId,
                                      @PathVariable String id,
                                      @RequestBody(required = false) ReviewRequest request) {
        return reportService.review(id, userId, request);
    }

    @PostMapping("/{id}/decision")
    public Map<String, Object> decide(@AuthenticationPrincipal String userId,
                                      @PathVariable String id,
                                      @RequestBody(required = false) DecisionRequest request) {
        return reportService.decide(id, userId, request);
    }
}
