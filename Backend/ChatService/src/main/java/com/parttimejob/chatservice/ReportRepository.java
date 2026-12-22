package com.parttimejob.chatservice;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.Collection;

public interface ReportRepository extends JpaRepository<Report, String> {
    List<Report> findByReporterIdOrWorkerIdOrRecruiterIdOrderByCreatedAtDesc(
            String reporterId, String workerId, String recruiterId);
    List<Report> findAllByOrderByCreatedAtDesc();
    boolean existsByAssignmentIdAndStatusNot(String assignmentId, String status);
    boolean existsByAssignmentIdAndStatusIn(String assignmentId, Collection<String> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Report r where r.id = :id")
    Optional<Report> findByIdForUpdate(@Param("id") String id);
}
