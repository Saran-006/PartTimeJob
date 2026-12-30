package com.parttimejob.paymentservice;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, String> {
    @Query("""
            SELECT new com.parttimejob.paymentservice.TransactionHistoryItem(
                t.id,
                t.paymentId,
                t.jobId,
                t.type,
                t.amount,
                t.currency,
                t.status,
                t.createdAt,
                CASE WHEN p.payeeId = :userId THEN 'WORKER' ELSE 'RECRUITER' END
            )
            FROM PaymentTransaction t
            JOIN Payment p ON p.id = t.paymentId
            WHERE (p.payerId = :userId AND t.type <> 'WORKER_PAYOUT')
               OR (p.payeeId = :userId AND t.type <> 'REFUND')
            ORDER BY t.createdAt DESC, t.id DESC
            """)
    List<TransactionHistoryItem> findHistoryForUser(@Param("userId") String userId, Pageable pageable);
}
