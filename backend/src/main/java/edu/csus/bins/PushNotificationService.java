package edu.csus.bins;

import java.security.Security;

import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import nl.martijndwars.webpush.Subscription;
import nl.martijndwars.webpush.Utils;

@Service
public class PushNotificationService {
    private final String publicKey;
    private final String privateKey;
    private final String subject;

    public PushNotificationService(
            @Value("${push.vapid.public-key:}") String publicKey,
            @Value("${push.vapid.private-key:}") String privateKey,
            @Value("${push.vapid.subject:mailto:admin@example.com}") String subject) {
        this.publicKey = publicKey;
        this.privateKey = privateKey;
        this.subject = subject;
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    public boolean isConfigured() {
        return !publicKey.isBlank() && !privateKey.isBlank();
    }

    public String publicKey() {
        return publicKey;
    }

    /** Call this method from the backend code that creates a bin alert. */
    public void send(PushSubscriptionRequest subscription, String title, String body, String url)
            throws Exception {
        if (!isConfigured()) throw new IllegalStateException("VAPID keys are not configured");

        String payload = "{\"title\":\"" + json(title) + "\",\"body\":\"" + json(body)
                + "\",\"url\":\"" + json(url) + "\"}";

        PushService service = new PushService()
                .setPublicKey(Utils.loadPublicKey(publicKey))
                .setPrivateKey(Utils.loadPrivateKey(privateKey))
                .setSubject(subject);

        Subscription.Keys keys = new Subscription.Keys(
                subscription.keys().p256dh(), subscription.keys().auth());
        Subscription browserSubscription = new Subscription(subscription.endpoint(), keys);
        Notification notification = new Notification(browserSubscription, payload);
        service.send(notification);
    }

    private static String json(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\n", "\\n").replace("\r", "\\r");
    }
}
