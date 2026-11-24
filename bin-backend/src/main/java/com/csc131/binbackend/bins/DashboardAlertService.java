package com.csc131.binbackend.bins;

import java.time.LocalDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Value;

@Service
public class DashboardAlertService {
    static final int STALE_HOURS = 12;
    private final BinRepository bins;
    private final NotificationService notifications;
    @Value("${bms.alerts.missed-reading-enabled:false}")
    private boolean missedReadingEnabled;

    public boolean missedReadingEnabled() { return missedReadingEnabled; }

    public DashboardAlertService(BinRepository bins, NotificationService notifications) {
        this.bins = bins;
        this.notifications = notifications;
    }

    @Transactional
    public void refresh(String uuid, boolean demoMissed) {
        var bin = bins.lockBin(uuid).orElse(null);
        if (bin == null || !bin.active()) return;
        var reading = bins.getLatestReading(uuid).orElse(null);
        if (reading == null) return;
        LocalDateTime now = bins.databaseNow();
        LocalDateTime observed = reading.readingTimestamp();
        if (observed.isAfter(now)) return;
        if ((missedReadingEnabled || demoMissed) && bin.sensorUuid() != null && observed.isBefore(now.minusHours(STALE_HOURS))) {
            openAlert(uuid, "missed_reading", missedReadingEnabled ? "No sensor reading in the last 12 hours" : "Demo missed reading (selected sensor)", observed);
        } else {
            bins.closeSensorAlert(uuid, "missed_reading");
        }
        double highest = Math.max(reading.fillLevelLeft(), Math.max(reading.fillLevelRight(), reading.fillLevelCenter())) / 1000.0;
        var collected = bins.latestCollectionTime(uuid);
        if (collected.isEmpty() || observed.isAfter(collected.get())) {
            apply(uuid, "nearly_full", "Bin is nearly full (80% or more)", highest >= 80 && highest < 95, observed);
            apply(uuid, "overflowing", "Bin requires urgent collection (95% or more)", highest >= 95, observed);
        }
        apply(uuid, "low_battery", "Sensor battery is at or below 20%", reading.batteryLevel() <= 20000, observed);
    }

    private void openAlert(String uuid, String type, String message, LocalDateTime observed) {
        if (bins.openSensorAlert(uuid, type, message, observed) > 0) {
            notifications.queue(uuid, type);
        }
    }

    private void apply(String uuid, String type, String message, boolean triggered, LocalDateTime observed) {
        if (triggered) openAlert(uuid, type, message, observed);
        else bins.closeSensorAlert(uuid, type);
    }
}
