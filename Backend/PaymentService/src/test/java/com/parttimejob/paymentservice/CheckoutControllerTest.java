package com.parttimejob.paymentservice;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.view;

@WebMvcTest(CheckoutController.class)
@AutoConfigureMockMvc(addFilters = false)
@TestPropertySource(properties = "JWT_SECRET=test-only-payment-jwt-secret-32-bytes-minimum")
class CheckoutControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PaymentWorkflowService paymentWorkflowService;

    @Test
    void rendersTheDemoCheckoutPage() throws Exception {
        when(paymentWorkflowService.getCheckout("pay_demo"))
                .thenReturn(new PaymentCheckoutView(
                        "pay_demo",
                        "₹125.00",
                        "INR",
                        "PENDING",
                        "19 Dec 2026, 10:00 PM",
                        "http://localhost:3000"
                ));

        mockMvc.perform(get("/checkout/pay_demo"))
                .andExpect(status().isOk())
                .andExpect(view().name("checkout"))
                .andExpect(content().string(containsString("₹125.00")))
                .andExpect(content().string(containsString("Pay (demo)")));
    }
}
