package com.parttimejob.paymentservice;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.server.ResponseStatusException;
import jakarta.servlet.http.HttpServletRequest;

@Controller
public class CheckoutController {
    private final PaymentWorkflowService paymentWorkflowService;

    public CheckoutController(PaymentWorkflowService paymentWorkflowService) {
        this.paymentWorkflowService = paymentWorkflowService;
    }

    @GetMapping("/checkout/{paymentId}")
    public String checkout(
            @PathVariable String paymentId,
            HttpServletRequest request,
            Model model
    ) {
        PaymentCheckoutView checkoutView = paymentWorkflowService.getCheckout(paymentId);
        String marketplaceUrl = checkoutView.frontendUrl();
        if (marketplaceUrl == null || marketplaceUrl.isBlank()) {
            int port = request.getServerPort();
            boolean isDefaultPort = ("http".equalsIgnoreCase(request.getScheme()) && port == 80)
                    || ("https".equalsIgnoreCase(request.getScheme()) && port == 443);
            marketplaceUrl = request.getScheme() + "://" + request.getServerName()
                    + (isDefaultPort ? "" : ":" + port);
        }
        model.addAttribute("payment", checkoutView);
        model.addAttribute("marketplaceUrl", marketplaceUrl);
        return "checkout";
    }

    @PostMapping("/checkout/{paymentId}/pay")
    public String pay(
            @PathVariable String paymentId,
            RedirectAttributes redirectAttributes
    ) {
        try {
            PaymentResponse payment = paymentWorkflowService.pay(paymentId);
            redirectAttributes.addFlashAttribute(
                    "notice",
                    "SUCCEEDED".equals(payment.status())
                            ? "Demo payment confirmed. The worker has been accepted and the chat is ready."
                            : "This payment has expired. Return to the marketplace to start again."
            );
        } catch (ResponseStatusException exception) {
            redirectAttributes.addFlashAttribute(
                    "error",
                    exception.getReason() == null ? "Payment could not be completed." : exception.getReason()
            );
        }
        return "redirect:/checkout/" + paymentId;
    }
}
