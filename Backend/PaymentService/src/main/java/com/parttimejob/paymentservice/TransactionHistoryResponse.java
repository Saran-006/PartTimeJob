package com.parttimejob.paymentservice;

import java.util.List;

public record TransactionHistoryResponse(
        List<TransactionHistoryItem> items,
        Integer nextPage
) {
}
