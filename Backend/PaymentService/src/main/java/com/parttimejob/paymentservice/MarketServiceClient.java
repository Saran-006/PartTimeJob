package com.parttimejob.paymentservice;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Component
public class MarketServiceClient {
    private final RestClient restClient;
    private final String serviceToken;

    public MarketServiceClient(
            RestClient.Builder builder,
            @Value("${app.market.base-url}") String marketBaseUrl,
            @Value("${app.payment.service-token}") String serviceToken
    ) {
        this.restClient = builder.baseUrl(marketBaseUrl).build();
        this.serviceToken = serviceToken;
    }

    public MarketSelection fetchPendingSelection(String selectionId) {
        requireServiceToken();
        try {
            MarketSelectionEnvelope response = restClient.get()
                    .uri("/internal/selections/{selectionId}", selectionId)
                    .header("x-payment-service-token", serviceToken)
                    .retrieve()
                    .body(MarketSelectionEnvelope.class);
            if (response == null || response.selection() == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "MarketService returned an empty selection response."
                );
            }
            return response.selection();
        } catch (RestClientResponseException exception) {
            throw mapMarketError(exception, "Could not verify this selection.");
        } catch (RestClientException exception) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "MarketService is unavailable; the payment was not created.",
                    exception
            );
        }
    }

    public void confirmPayment(PaymentSucceededEvent event) {
        requireServiceToken();
        try {
            MarketPaymentResult response = restClient.post()
                    .uri("/internal/payments/succeeded")
                    .header("x-payment-service-token", serviceToken)
                    .body(event)
                    .retrieve()
                    .body(MarketPaymentResult.class);
            if (response == null || !response.accepted()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "MarketService did not confirm the payment."
                );
            }
        } catch (RestClientResponseException exception) {
            throw mapMarketError(exception, "MarketService could not confirm the payment.");
        } catch (RestClientException exception) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "MarketService is unavailable; retry the demo payment.",
                    exception
            );
        }
    }

    private void requireServiceToken() {
        if (serviceToken == null || serviceToken.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "PAYMENT_SERVICE_SECRET is not configured for PaymentService."
            );
        }
    }

    private ResponseStatusException mapMarketError(
            RestClientResponseException exception,
            String message
    ) {
        HttpStatus status = switch (exception.getStatusCode().value()) {
            case 401, 403 -> HttpStatus.SERVICE_UNAVAILABLE;
            case 404 -> HttpStatus.NOT_FOUND;
            case 409 -> HttpStatus.CONFLICT;
            default -> HttpStatus.BAD_GATEWAY;
        };
        return new ResponseStatusException(status, message, exception);
    }
}
