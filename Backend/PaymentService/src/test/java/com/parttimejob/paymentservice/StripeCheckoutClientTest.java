package com.parttimejob.paymentservice;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.http.HttpMethod.POST;

class StripeCheckoutClientTest {
    @Test
    void createsHostedCheckoutWithThePaymentAmountAndSelectionExpiry() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        StripeCheckoutClient client = new StripeCheckoutClient(
                builder,
                "sk_test_unit_test",
                "https://jobs.example"
        );
        Payment payment = pendingPayment();

        server.expect(requestTo("https://api.stripe.com/v1/checkout/sessions"))
                .andExpect(method(POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer sk_test_unit_test"))
                .andExpect(header("Idempotency-Key", payment.getId() + "-checkout-v2"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_FORM_URLENCODED))
                .andExpect(content().string(allOf(
                        containsString("mode=payment"),
                        containsString("unit_amount"),
                        containsString("=12500"),
                        containsString("allowed_payment_method_types"),
                        containsString("=card"),
                        not(containsString("&payment_method_types%5B0%5D=")),
                        containsString("expires_at=")
                )))
                .andRespond(withSuccess(
                        "{\"id\":\"cs_test_123\",\"url\":\"https://checkout.stripe.com/c/pay/cs_test_123\"}",
                        MediaType.APPLICATION_JSON
                ));

        StripeCheckoutSession session = client.createSession(payment);

        assertThat(session.id()).isEqualTo("cs_test_123");
        assertThat(session.url()).isEqualTo("https://checkout.stripe.com/c/pay/cs_test_123");
        server.verify();
    }

    @Test
    void refusesToCreateASessionWithoutASecretKey() {
        StripeCheckoutClient client = new StripeCheckoutClient(
                RestClient.builder(),
                "",
                "https://jobs.example"
        );

        assertThatThrownBy(() -> client.createSession(pendingPayment()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Set STRIPE_SECRET_KEY");
    }

    @Test
    void rejectsPublishableKeysBeforeCallingStripe() {
        StripeCheckoutClient client = new StripeCheckoutClient(
                RestClient.builder(),
                "pk_test_not_a_secret",
                "https://jobs.example"
        );

        assertThatThrownBy(() -> client.createSession(pendingPayment()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("must be a Stripe secret key");
    }

    @Test
    void reportsStripeRejectionStatusWithoutReturningItsResponseBody() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        StripeCheckoutClient client = new StripeCheckoutClient(
                builder,
                "sk_test_unit_test",
                "https://jobs.example"
        );
        server.expect(requestTo("https://api.stripe.com/v1/checkout/sessions"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":\"invalid_api_key\"}}"));

        assertThatThrownBy(() -> client.createSession(pendingPayment()))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("HTTP 401")
                .hasMessageNotContaining("invalid_api_key");
        server.verify();
    }

    private Payment pendingPayment() {
        return new Payment(
                "pay_test_123",
                "selection_123",
                "job_123",
                "request_123",
                "recruiter_123",
                "worker_123",
                12500,
                "INR",
                null,
                Instant.now().plusSeconds(3600)
        );
    }
}
