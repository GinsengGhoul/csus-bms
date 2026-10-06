package edu.csus.bins;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import jakarta.annotation.PostConstruct;

import java.util.List;

@Repository
public class PushSubscriptionStore {
    private final JdbcTemplate jdbc;

    public PushSubscriptionStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @PostConstruct
    public void initialize() {
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS push_subscriptions (
                endpoint TEXT PRIMARY KEY,
                p256dh TEXT NOT NULL,
                auth TEXT NOT NULL,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """);
    }

    public void save(PushSubscriptionRequest subscription) {
        jdbc.update("""
            INSERT INTO push_subscriptions (endpoint, p256dh, auth)
            VALUES (?, ?, ?)
            ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth
            """, subscription.endpoint(), subscription.keys().p256dh(), subscription.keys().auth());
    }

    public List<PushSubscriptionRequest> findAll() {
        return jdbc.query("""
            SELECT endpoint, p256dh, auth
            FROM push_subscriptions
            """, (resultSet, rowNumber) -> new PushSubscriptionRequest(
                resultSet.getString("endpoint"),
                new PushSubscriptionRequest.Keys(
                    resultSet.getString("p256dh"),
                    resultSet.getString("auth")
                )
            ));
    }
}
