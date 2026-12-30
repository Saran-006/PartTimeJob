package com.parttimejob.paymentservice;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(CheckoutController.class)
@AutoConfigureMockMvc(addFilters = false)
@TestPropertySource(properties = "JWT_SECRET=test-only-payment-jwt-secret-32-bytes-minimum")
class CheckoutControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PaymentWorkflowService paymentWorkflowService;

    @Test
    void redirectsToStripeHostedCheckout() throws Exception {
        when(paymentWorkflowService.getCheckoutUrl("pay_test"))
                .thenReturn("https://checkout.stripe.com/c/pay/cs_test_123");

        mockMvc.perform(get("/checkout/pay_test"))
                .andExpect(status().is3xxRedirection())
                .andExpect(header().string("Location", "https://checkout.stripe.com/c/pay/cs_test_123"));
    }
}
