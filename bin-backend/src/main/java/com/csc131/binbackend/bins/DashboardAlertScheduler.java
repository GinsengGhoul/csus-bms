package com.csc131.binbackend.bins;

import java.util.logging.Level;
import java.util.logging.Logger;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

@Configuration
@EnableScheduling
public class DashboardAlertScheduler {
    private static final Logger LOG = Logger.getLogger(DashboardAlertScheduler.class.getName());
    private final BinRepository bins;
    private final DashboardAlertService alerts;

    public DashboardAlertScheduler(BinRepository bins, DashboardAlertService alerts) {
        this.bins = bins;
        this.alerts = alerts;
    }

    @Scheduled(initialDelayString = "${bms.alerts.initial-delay-ms:60000}",
               fixedDelayString = "${bms.alerts.refresh-ms:60000}")
    public void refresh() {
        var demoMissed = alerts.missedReadingEnabled() ? java.util.Set.<String>of() : bins.demoMissedReadingBins();
        if (!alerts.missedReadingEnabled()) bins.closeExcessDemoMissedReadingAlerts();
        for (var bin : bins.getAllBins()) {
            if (!bin.active()) continue;
            try {
                alerts.refresh(bin.uuid(), demoMissed.contains(bin.uuid()));
            } catch (RuntimeException ex) {
                LOG.log(Level.WARNING, "Alert refresh failed for bin " + bin.uuid(), ex);
            }
        }
    }
}
