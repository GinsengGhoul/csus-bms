package com.csc131.binbackend.bins;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.ToIntFunction;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DashboardOperationsService {
    private static final double FULL = 95.0;
    private final BinRepository bins;
    private final DashboardAccessService access;
    @org.springframework.beans.factory.annotation.Value("${bms.alerts.missed-reading-enabled:false}")
    private boolean missedReadingEnabled;

    public DashboardOperationsService(BinRepository bins, DashboardAccessService access) {
        this.bins = bins;
        this.access = access;
    }

    public record Prediction(String state, LocalDateTime asOf, LocalDateTime predictedFullAt,
                             Double hoursUntilFull, String limitingCompartment, Integer samples) {}
    public record PriorityBin(String uuid, String name, String zone, double lat, double lon,
                              Double highestFill, Double battery, LocalDateTime lastReading,
                              String sensorStatus, String priority, boolean canRecommendCollection,
                              Prediction prediction) {}
    public record RouteStop(int stop, String uuid, String name, String zone, double lat, double lon,
                            Double highestFill, double straightLineKmFromPrevious) {}
    public record RoutePlan(List<RouteStop> stops, double straightLineKm, String method) {}

    @Transactional
    public Prediction prediction(String uuid, String email) {
        access.requirePriority(email);
        var bin = access.get(uuid, email);
        return predict(bin, bins.databaseNow());
    }

    @Transactional
    public List<PriorityBin> priorities(String email) {
        access.requirePriority(email);
        LocalDateTime now = bins.databaseNow();
        var demoMissed = missedReadingEnabled ? java.util.Set.<String>of() : bins.demoMissedReadingBins();
        return access.list(email).stream().filter(BinService.DashboardBin::active)
                .map(bin -> prioritize(bin, now, demoMissed.contains(bin.uuid())))
                .sorted(Comparator.comparingInt((PriorityBin p) -> rank(p.priority()))
                        .thenComparing(p -> p.prediction().hoursUntilFull(), Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(PriorityBin::highestFill, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(PriorityBin::uuid)).toList();
    }

    private PriorityBin prioritize(BinService.DashboardBin bin, LocalDateTime now, boolean demoMissed) {
        Prediction p = predict(bin, now);
        String sensorStatus = sensorStatus(bin, now, demoMissed);
        String priority = bin.highestFill() != null && bin.highestFill() >= FULL ? "URGENT" :
                bin.highestFill() != null && bin.highestFill() >= 80 ? "HIGH" :
                p.hoursUntilFull() != null && p.hoursUntilFull() <= 24 ? "SOON" :
                bin.highestFill() == null || sensorStatus.equals("STALE")
                        ? "CHECK_SENSOR" : "NORMAL";
        boolean recommended = List.of("URGENT", "HIGH", "SOON").contains(priority);
        return new PriorityBin(bin.uuid(), bin.name(), bin.zone(), bin.lat(), bin.lon(), bin.highestFill(),
                bin.battery(), bin.lastReading(), sensorStatus, priority, recommended, p);
    }

    private int rank(String priority) {
        return switch (priority) {
            case "URGENT" -> 0;
            case "HIGH" -> 1;
            case "SOON" -> 2;
            case "CHECK_SENSOR" -> 3;
            case "AWAITING_READING" -> 4;
            default -> 5;
        };
    }

    private String sensorStatus(BinService.DashboardBin bin, LocalDateTime now, boolean demoMissed) {
        if (bin.lastReading() == null || bin.sensorUuid() == null) return "NO_READING";
        if (bin.lastReading().isAfter(now)) return "INVALID_TIMESTAMP";
        if (bin.lastReading().isBefore(now.minusHours(DashboardAlertService.STALE_HOURS)))
            return missedReadingEnabled || demoMissed ? "STALE" : "LAST_KNOWN";
        return "CURRENT";
    }

    private Prediction predict(BinService.DashboardBin bin, LocalDateTime now) {
        if (!bin.active()) return unavailable("INACTIVE", now);
        if (bin.highestFill() != null && bin.highestFill() >= FULL) {
            return new Prediction("FULL", now, now, 0.0, highestCompartment(bin), null);
        }
        String status = sensorStatus(bin, now, false);
        if (!status.equals("CURRENT")) return unavailable(status, now);
        var lastCollected = bins.latestCollectionTime(bin.uuid());
        if (lastCollected.isPresent() && bin.lastReading().isBefore(lastCollected.get())) {
            return unavailable("AWAITING_READING_AFTER_COLLECTION", now);
        }
        LocalDateTime since = bin.lastReading().minusHours(48);
        if (lastCollected.isPresent() && lastCollected.get().isAfter(since)) since = lastCollected.get().plusNanos(1000);
        var readings = bins.recentReadings(bin.uuid(), since, bin.lastReading());
        var forecast = estimate(readings);
        if (forecast == null) return unavailable("INSUFFICIENT_TREND", now);
        // Extrapolate from the latest measurement, not from request time.
        LocalDateTime fullAt = bin.lastReading().plusSeconds((long) Math.ceil(forecast.hours() * 3600));
        if (!fullAt.isAfter(now)) return unavailable("ESTIMATE_EXPIRED", now);
        double remaining = Duration.between(now, fullAt).toSeconds() / 3600.0;
        return new Prediction("ESTIMATED", now, fullAt, Math.round(remaining * 100.0) / 100.0,
                forecast.compartment(), forecast.samples());
    }

    private static Prediction unavailable(String state, LocalDateTime now) {
        return new Prediction(state, now, null, null, null, null);
    }

    private String highestCompartment(BinService.DashboardBin b) {
        if (b.fillLeft() >= b.fillRight() && b.fillLeft() >= b.fillCenter()) return "left";
        return b.fillRight() >= b.fillCenter() ? "right" : "center";
    }

    record Forecast(String compartment, double hours, int samples) {}

    // Fit each compartment independently. Ignore points before the most recent large drop,
    // require a positive, reasonably consistent slope, and never extrapolate past seven days.
    static Forecast estimate(List<BinRepository.BinReading> input) {
        var readings = input.stream().sorted(Comparator.comparing(BinRepository.BinReading::readingTimestamp)).toList();
        Forecast best = null;
        List<String> names = List.of("left", "right", "center");
        List<ToIntFunction<BinRepository.BinReading>> values = List.of(
                BinRepository.BinReading::fillLevelLeft, BinRepository.BinReading::fillLevelRight,
                BinRepository.BinReading::fillLevelCenter);
        for (int c = 0; c < values.size(); c++) {
            var value = values.get(c);
            int start = 0;
            for (int i = 1; i < readings.size(); i++) {
                if (value.applyAsInt(readings.get(i - 1)) - value.applyAsInt(readings.get(i)) > 10000) start = i;
            }
            int n = readings.size() - start;
            if (n < 4) continue;
            var first = readings.get(start).readingTimestamp();
            var last = readings.get(readings.size() - 1);
            if (Duration.between(first, last.readingTimestamp()).toSeconds() < 7200) continue;
            double sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
            for (int i = start; i < readings.size(); i++) {
                var r = readings.get(i);
                double x = Duration.between(first, r.readingTimestamp()).toSeconds() / 3600.0;
                double y = value.applyAsInt(r) / 1000.0;
                sx += x; sy += y; sxx += x*x; syy += y*y; sxy += x*y;
            }
            double xx = sxx - sx*sx/n, yy = syy - sy*sy/n, xy = sxy - sx*sy/n;
            if (xx <= 0 || yy <= 0) continue;
            double slope = xy/xx, r2 = xy*xy/(xx*yy);
            if (slope < 0.5 || r2 < 0.5) continue;
            double hours = (FULL - value.applyAsInt(last)/1000.0)/slope;
            if (!Double.isFinite(hours) || hours < 0 || hours > 168) continue;
            if (best == null || hours < best.hours()) best = new Forecast(names.get(c), hours, n);
        }
        return best;
    }

    // A suggested order, not road navigation. Finish urgent stops before high/soon stops.
    @Transactional
    public RoutePlan route(String email, double lat, double lon, int limit) {
        if (!Double.isFinite(lat) || !Double.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180
                || limit < 1 || limit > 50) throw new IllegalArgumentException("Invalid starting coordinates or stop limit");
        access.requireRoute(email);
        var candidates = new ArrayList<>(priorities(email).stream().filter(PriorityBin::canRecommendCollection).toList());
        List<RouteStop> stops = new ArrayList<>();
        double total = 0;
        while (!candidates.isEmpty() && stops.size() < limit) {
            final double fromLat = lat, fromLon = lon;
            var next = candidates.stream().min(Comparator.comparingInt((PriorityBin p) -> rank(p.priority()))
                    .thenComparingDouble(p -> distanceKm(fromLat, fromLon, p.lat(), p.lon()))
                    .thenComparing(PriorityBin::uuid)).orElseThrow();
            double km = distanceKm(lat, lon, next.lat(), next.lon());
            total += km;
            stops.add(new RouteStop(stops.size()+1, next.uuid(), next.name(), next.zone(), next.lat(), next.lon(),
                    next.highestFill(), Math.round(km*1000)/1000.0));
            candidates.remove(next);
            lat = next.lat(); lon = next.lon();
        }
        return new RoutePlan(List.copyOf(stops), Math.round(total*1000)/1000.0, "PRIORITY_THEN_NEAREST_STRAIGHT_LINE");
    }

    private static double distanceKm(double lat1, double lon1, double lat2, double lon2) {
        double a = Math.pow(Math.sin(Math.toRadians(lat2-lat1)/2),2) +
                Math.cos(Math.toRadians(lat1))*Math.cos(Math.toRadians(lat2))*Math.pow(Math.sin(Math.toRadians(lon2-lon1)/2),2);
        return 6371 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, a))));
    }
}
