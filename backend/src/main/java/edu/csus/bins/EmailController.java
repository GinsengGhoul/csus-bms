package edu.csus.bins;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/email")
public class EmailController {
    private final EmailNotificationService emailService;

    public EmailController(EmailNotificationService emailService) {
        this.emailService = emailService;
    }

    /**
     * Temporary endpoint for verifying SMTP email delivery.
     * Remove or protect this endpoint before deploying publicly.
     */
    @PostMapping("/test")
    public ResponseEntity<String> testEmail() {
        emailService.sendAlert(
            "TRASH ALERT",
            "YO YOU GOT TRASH"
        );

        return ResponseEntity.ok("Test email sent.");
    }
}
