package com.csc131.binbackend.bins;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/auth/notifications")
public class NotificationController {
    private final JdbcTemplate jdbc;
    public NotificationController(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    public record Preferences(boolean email, boolean sms) {}
    private String currentEmail(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return auth.getName();
    }
    @GetMapping
    public Preferences getPreferences(Authentication auth) {
        return jdbc.query("SELECT email_notifications, sms_notifications FROM users WHERE email = ? AND deleted_at IS NULL",
                (rs, row) -> new Preferences(rs.getBoolean(1), rs.getBoolean(2)), currentEmail(auth))
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
    @PutMapping
    public Preferences updatePreferences(Authentication auth, @RequestBody Preferences preferences) {
        int updated = jdbc.update("UPDATE users SET email_notifications = ?, sms_notifications = ? WHERE email = ? AND deleted_at IS NULL",
                preferences.email(), preferences.sms(), currentEmail(auth));
        if (updated == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return preferences;
    }
}
