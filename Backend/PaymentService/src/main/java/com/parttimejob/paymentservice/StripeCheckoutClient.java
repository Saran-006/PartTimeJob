package com.parttimejob.paymentservice;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

@Component
public class StripeCheckoutClient {
    private static final Logger LOGGER = LoggerFactory.getLogger(StripeCheckoutClient.class);

    private final RestClient restClient;
    private final String secretKey;
    private final String frontendUrl;

    public StripeCheckoutClient(
            RestClient.Builder restClientBuilder,
            @Value("${STRIPE_SECRET_KEY:}") String secretKey,
            @Value("${FRONTEND_URL}") String frontendUrl
    ) {
        this.restClient = restClientBuilder.baseUrl("https://api.stripe.com").build();
        this.secretKey = secretKey;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    public StripeCheckoutSession createSession(Payment payment) {
        if (secretKey.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Stripe is not configured. Set STRIPE_SECRET_KEY."
            );
        }
        if (!secretKey.startsWith("sk_test_") && !secretKey.startsWith("sk_live_")) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "STRIPE_SECRET_KEY must be a Stripe secret key, not a publishable key."
            );
        }
        if (!payment.getExpiresAt().isAfter(Instant.now().plus(Duration.ofMinutes(30)))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This selection does not have enough time remaining for Stripe Checkout."
            );
        }

        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("mode", "payment");
        form.add("success_url", frontendUrl + "/payments/" + payment.getId() + "?checkout=success");
        form.add("cancel_url", frontendUrl + "/payments/" + payment.getId() + "?checkout=cancelled");
        form.add("client_reference_id", payment.getId());
        form.add("metadata[payment_id]", payment.getId());
        form.add("allowed_payment_method_types[0]", "card");
        form.add("line_items[0][price_data][currency]", payment.getCurrency().toLowerCase(Locale.ROOT));
        form.add("line_items[0][price_data][unit_amount]", Long.toString(payment.getAmount()));
        form.add("line_items[0][price_data][product_data][name]", "PartTimeJobs assignment");
        form.add("line_items[0][quantity]", "1");
        form.add("expires_at", Long.toString(payment.getExpiresAt().getEpochSecond()));

        try {
            StripeCheckoutSession session = restClient.post()
                    .uri("/v1/checkout/sessions")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + secretKey)
                    .header("Idempotency-Key", payment.getId() + "-checkout-v2")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(StripeCheckoutSession.class);
            if (session == null
                    || session.id() == null
                    || session.id().isBlank()
                    || session.url() == null
                    || !session.url().startsWith("https://checkout.stripe.com/")) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Stripe returned an invalid Checkout Session."
                );
            }
            return session;
        } catch (RestClientResponseException exception) {
            String requestId = exception.getResponseHeaders() == null
                    ? "unavailable"
                    : exception.getResponseHeaders().getFirst("Request-Id");
            LOGGER.error(
                    "Stripe Checkout API rejected request: status={}, requestId={}",
                    exception.getStatusCode().value(),
                    requestId
            );
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Stripe rejected the Checkout request with HTTP "
                            + exception.getStatusCode().value()
                            + ". Verify STRIPE_SECRET_KEY and the Checkout configuration.",
                    exception
            );
        } catch (RestClientException exception) {
            LOGGER.error(
                    "Stripe Checkout request failed before receiving an HTTP response: {}",
                    exception.getClass().getSimpleName()
            );
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Stripe Checkout could not be created.",
                    exception
            );
        }
    }
}
