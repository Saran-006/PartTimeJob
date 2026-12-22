package com.parttimejob.chatservice;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReportMessageRepository extends JpaRepository<ReportMessage, String> {
    List<ReportMessage> findByReportIdOrderByCreatedAtAsc(String reportId);
}
