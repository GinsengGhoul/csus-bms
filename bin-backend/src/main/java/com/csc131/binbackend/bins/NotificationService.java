package com.csc131.binbackend.bins;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {
    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private static final String ELIGIBLE = """
            AND b.active = TRUE AND b.deleted_at IS NULL AND u.deleted_at IS NULL
            AND (u.user_type = 'administrator' OR (
                u.user_type = 'employee' AND u.can_receive_alerts = TRUE
                AND b.zone <> 'unmanaged' AND EXISTS (
                    SELECT 1 FROM employee_zones z
                    WHERE z.employee_email = u.email AND z.zone = b.zone
                )
            ))
            """;
    private final JdbcTemplate jdbc;
    private final ObjectProvider<JavaMailSender> mailSender;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    @Value("${bms.notifications.live:false}") private boolean live;
    @Value("${spring.mail.username:}") private String emailFrom;
    @Value("${twilio.account-sid:}") private String accountSid;
    @Value("${twilio.auth-token:}") private String authToken;
    @Value("${twilio.phone-number:}") private String phoneFrom;

    public NotificationService(JdbcTemplate jdbc, ObjectProvider<JavaMailSender> mailSender) {
        this.jdbc = jdbc;
        this.mailSender = mailSender;
    }

    public void queue(String uuid, String type) {
        jdbc.update("""
                INSERT INTO notification_deliveries (alert_id, recipient_email, channel)
                SELECT a.alert_id, u.email, c.channel
                FROM alerts a JOIN bins b ON b.uuid = a.bin_uuid
                CROSS JOIN users u
                CROSS JOIN (VALUES ('email'), ('sms')) c(channel)
                WHERE a.bin_uuid = ? AND a.alert_type = ? AND a.resolved_at IS NULL
                """ + ELIGIBLE + """
                AND ((c.channel = 'email' AND u.email_notifications)
                  OR (c.channel = 'sms' AND u.sms_notifications AND u.phone IS NOT NULL))
                ON CONFLICT DO NOTHING
                """, uuid, type);
    }

    @Scheduled(fixedDelay = 5000)
    public void processNotifications() {
        var ids = jdbc.queryForList("""
                SELECT delivery_id FROM notification_deliveries
                WHERE status = 'pending' ORDER BY delivery_id LIMIT 20
                """, Long.class);
        for (long id : ids) {
            if (jdbc.update("UPDATE notification_deliveries SET status = 'processing' WHERE delivery_id = ? AND status = 'pending'", id) == 0) continue;
            try {
                var rows = jdbc.queryForList("""
                        SELECT d.channel, u.email, u.phone, b.name, b.zone, a.message
                        FROM notification_deliveries d
                        JOIN alerts a ON a.alert_id = d.alert_id
                        JOIN bins b ON b.uuid = a.bin_uuid
                        JOIN users u ON u.email = d.recipient_email
                        WHERE d.delivery_id = ? AND a.resolved_at IS NULL
                        """ + ELIGIBLE + """
                        AND ((d.channel = 'email' AND u.email_notifications)
                          OR (d.channel = 'sms' AND u.sms_notifications AND u.phone IS NOT NULL))
                        """, id);
                if (rows.isEmpty()) { status(id, "skipped"); continue; }
                var row = rows.get(0);
                String channel = (String) row.get("channel");
                String message = "CSUS Waste Management Alert\nBin: " + row.get("name")
                        + "\nZone: " + row.get("zone") + "\n" + row.get("message");
                if (!live) {
                    log.info("Demo notification {}: {} - {}", id, channel, message);
                    status(id, "dry_run");
                    continue;
                }
                if ("email".equals(channel)) sendEmail((String) row.get("email"), message);
                else sendSms((String) row.get("phone"), message);
                jdbc.update("UPDATE notification_deliveries SET status = 'sent', sent_at = CURRENT_TIMESTAMP WHERE delivery_id = ?", id);
            } catch (Exception e) {
                status(id, "failed");
                log.error("Notification {} failed: {}", id, e.getClass().getSimpleName());
                if (e instanceof InterruptedException) { Thread.currentThread().interrupt(); return; }
            }
        }
    }

    private void status(long id, String status) {
        jdbc.update("UPDATE notification_deliveries SET status = ? WHERE delivery_id = ?", status, id);
    }

    private void sendEmail(String email, String message) {
        if (emailFrom.isBlank()) throw new IllegalStateException("SMTP not configured");
        SimpleMailMessage mail = new SimpleMailMessage();
        mail.setFrom(emailFrom);
        mail.setTo(email);
        mail.setSubject("CSUS Waste Management Alert");
        mail.setText(message);
        mailSender.getObject().send(mail);
    }

    private void sendSms(String phone, String message) throws Exception {
        if (accountSid.isBlank() || authToken.isBlank() || phoneFrom.isBlank()) throw new IllegalStateException("Twilio not configured");
        phone = phone.replaceAll("[\\s().-]", "");
        if (phone.matches("[0-9]{10}")) phone = "+1" + phone;
        else if (phone.matches("1[0-9]{10}")) phone = "+" + phone;
        if (!phone.matches("\\+[1-9][0-9]{7,14}")) throw new IllegalArgumentException("Invalid phone number");
        String auth = Base64.getEncoder().encodeToString((accountSid + ":" + authToken).getBytes(StandardCharsets.UTF_8));
        String body = "To=" + encode(phone) + "&From=" + encode(phoneFrom) + "&Body=" + encode(message);
        var request = HttpRequest.newBuilder()
                .uri(URI.create("https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Messages.json"))
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", "Basic " + auth)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(body)).build();
        var response = http.send(request, HttpResponse.BodyHandlers.discarding());
        if (response.statusCode() < 200 || response.statusCode() >= 300) throw new IllegalStateException("Twilio HTTP " + response.statusCode());
    }

    private String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }
}
