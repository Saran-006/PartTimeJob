package com.parttimejob.chatservice;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReportEventRepository extends JpaRepository<ReportEvent, String> {
    List<ReportEvent> findByReportIdOrderByCreatedAtAsc(String reportId);
}
