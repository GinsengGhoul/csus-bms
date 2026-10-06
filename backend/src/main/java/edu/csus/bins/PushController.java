package edu.csus.bins;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/push")
public class PushController {
    private final PushSubscriptionStore subscriptions;
    private final PushNotificationService pushService;

    public PushController(PushSubscriptionStore subscriptions, PushNotificationService pushService) {
        this.subscriptions = subscriptions;
        this.pushService = pushService;
    }

    @GetMapping("/public-key")
    public ResponseEntity<String> publicKey() {
        if (pushService.isConfigured()) return ResponseEntity.ok(pushService.publicKey());
        return ResponseEntity.internalServerError().body("VAPID_PUBLIC_KEY is not configured");
    }

    @PostMapping("/subscribe")
    public ResponseEntity<Void> subscribe(@RequestBody PushSubscriptionRequest subscription) {
        if (subscription == null || subscription.endpoint() == null || subscription.keys() == null
                || subscription.keys().p256dh() == null || subscription.keys().auth() == null) {
            return ResponseEntity.badRequest().build();
        }
        subscriptions.save(subscription);
        return ResponseEntity.noContent().build();
    }

    /**
     * Temporary endpoint for verifying end-to-end Web Push delivery.
     * Remove or protect this endpoint before deploying publicly.
     */
    @PostMapping("/test")
    public ResponseEntity<String> testPush() {
        int attempted = 0;
        int sent = 0;

        for (PushSubscriptionRequest subscription : subscriptions.findAll()) {
            attempted++;
            try {
                pushService.send(
                    subscription,
                    "TRASH ALERT",
                    "YO YOU GOT TRASH",
                    "/"
                );
                sent++;
            } catch (Exception exception) {
                exception.printStackTrace();
            }
        }

        return ResponseEntity.ok(
            "Attempted: " + attempted + ", sent: " + sent
        );
    }
}
