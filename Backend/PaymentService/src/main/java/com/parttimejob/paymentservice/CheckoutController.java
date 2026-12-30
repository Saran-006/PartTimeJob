package com.parttimejob.paymentservice;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.servlet.view.RedirectView;

@Controller
public class CheckoutController {
    private final PaymentWorkflowService paymentWorkflowService;

    public CheckoutController(PaymentWorkflowService paymentWorkflowService) {
        this.paymentWorkflowService = paymentWorkflowService;
    }

    @GetMapping("/checkout/{paymentId}")
    public RedirectView checkout(@PathVariable String paymentId) {
        RedirectView redirect = new RedirectView(paymentWorkflowService.getCheckoutUrl(paymentId));
        redirect.setExposeModelAttributes(false);
        return redirect;
    }
}
