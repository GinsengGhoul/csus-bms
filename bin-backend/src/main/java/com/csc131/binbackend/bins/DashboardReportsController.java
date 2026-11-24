package com.csc131.binbackend.bins;

import java.security.Principal;
import java.time.ZoneId;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.nio.charset.StandardCharsets;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DashboardReportsController {
    private final DashboardAccessService dashboard;
    private final DashboardOperationsService operations;
    private final BinRepository bins;
    private static final ZoneId PACIFIC = ZoneId.of("America/Los_Angeles");

    public DashboardReportsController(DashboardAccessService dashboard, DashboardOperationsService operations, BinRepository bins) {
        this.dashboard = dashboard;
        this.operations = operations;
        this.bins = bins;
    }

    @GetMapping("/api/alerts")
    public List<BinRepository.AlertRecord> getAlerts(Principal principal) {
        return dashboard.alerts(principal.getName());
    }

    @PatchMapping("/api/alerts/{id}/acknowledge")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void acknowledge(@PathVariable("id") long id, Principal principal) {
        dashboard.acknowledge(id, principal.getName());
    }

    @PatchMapping("/api/alerts/{id}/resolve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resolve(@PathVariable("id") long id, Principal principal) {
        dashboard.resolve(id, principal.getName());
    }

    @GetMapping("/api/analytics/summary")
    public DashboardAccessService.Summary summary(Principal principal) {
        return dashboard.summary(principal.getName());
    }

    @GetMapping("/api/analytics/collections")
    public List<BinRepository.DailyCollections> collections(
            @RequestParam(value="days", defaultValue="30") int days, Principal principal) {
        return dashboard.dailyCollections(days, principal.getName());
    }
    @GetMapping("/api/analytics/predictions/{uuid}")
    public DashboardOperationsService.Prediction prediction(@PathVariable("uuid") String uuid, Principal principal) {
        return operations.prediction(uuid, principal.getName());
    }

    @GetMapping("/api/analytics/priority")
    public List<DashboardOperationsService.PriorityBin> priority(Principal principal) {
        return operations.priorities(principal.getName());
    }

    @GetMapping("/api/analytics/route")
    public DashboardOperationsService.RoutePlan route(@RequestParam("lat") double lat,
            @RequestParam("lon") double lon, @RequestParam(value="limit", defaultValue="20") int limit,
            Principal principal) {
        return operations.route(principal.getName(), lat, lon, limit);
    }

    @GetMapping("/api/analytics/export/bins")
    public ResponseEntity<byte[]> exportBins(Principal principal) {
        StringBuilder csv = new StringBuilder("uuid,name,zone,active,latitude,longitude,landfill_pct,recycling_pct,compost_pct,highest_fill,battery,last_reading_pacific,status\r\n");
        for (var b : dashboard.analyticsBins(principal.getName())) {
            row(csv, b.uuid(), b.name(), b.zone(), b.active(), b.lat(), b.lon(), b.fillLeft(), b.fillRight(),
                    b.fillCenter(), b.highestFill(), b.battery(), pacific(b.lastReadingInstant()), b.status());
        }
        return csvResponse("bins.csv", csv);
    }

    @GetMapping("/api/analytics/export/collections")
    public ResponseEntity<byte[]> exportCollections(@RequestParam(value="days", defaultValue="30") int days,
            Principal principal) {
        StringBuilder csv = new StringBuilder("day_pacific,collections\r\n");
        for (var c : dashboard.dailyCollections(days, principal.getName())) row(csv, c.day(), c.collections());
        return csvResponse("daily-collections.csv", csv);
    }

    @GetMapping("/api/analytics/export/readings/{uuid}")
    public ResponseEntity<byte[]> exportReadings(@PathVariable("uuid") String uuid,
            @RequestParam(value="days", defaultValue="30") int days, Principal principal) {
        StringBuilder csv = new StringBuilder("day_pacific,samples,average_landfill,average_recycling,average_compost,average_highest,average_battery\r\n");
        for (var r : dashboard.history(uuid, days, principal.getName())) {
            row(csv, r.day(), r.samples(), r.fillLeft(), r.fillRight(), r.fillCenter(), r.highestFill(), r.battery());
        }
        return csvResponse("daily-readings.csv", csv);
    }

    @org.springframework.transaction.annotation.Transactional
    @GetMapping("/api/analytics/export/priority")
    public ResponseEntity<byte[]> exportPriority(Principal principal) {
        StringBuilder csv = new StringBuilder("uuid,name,zone,highest_fill,battery,last_reading_pacific,sensor_status,priority,prediction_state,hours_until_full,predicted_full_at_pacific\r\n");
        dashboard.requireAnalytics(principal.getName());
        ZoneId source = ZoneId.of(bins.databaseTimeZone(), ZoneId.SHORT_IDS);
        for (var p : operations.priorities(principal.getName())) {
            row(csv, p.uuid(), p.name(), p.zone(), p.highestFill(), p.battery(), pacific(p.lastReading(), source), p.sensorStatus(),
                    p.priority(), p.prediction().state(), p.prediction().hoursUntilFull(), pacific(p.prediction().predictedFullAt(), source));
        }
        return csvResponse("collection-priority.csv", csv);
    }

    private static OffsetDateTime pacific(OffsetDateTime value) {
        return value == null ? null : value.atZoneSameInstant(PACIFIC).toOffsetDateTime();
    }

    private static OffsetDateTime pacific(LocalDateTime value, ZoneId source) {
        return value == null ? null : value.atZone(source).withZoneSameInstant(PACIFIC).toOffsetDateTime();
    }

    private static ResponseEntity<byte[]> csvResponse(String filename, StringBuilder csv) {
        return ResponseEntity.ok().header("Content-Type", "text/csv; charset=UTF-8")
                .header("Content-Disposition", "attachment; filename=\"" + filename + "\"")
                .header("Cache-Control", "no-store").body(csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    // Quote every field and neutralize spreadsheet formulas in text fields.
    private static void row(StringBuilder out, Object... cells) {
        for (int i = 0; i < cells.length; i++) {
            if (i > 0) out.append(',');
            Object cell = cells[i];
            String value = cell == null ? "" : cell.toString();
            if (cell instanceof String && !value.isEmpty()) {
                String trimmed = value.stripLeading();
                if ((!trimmed.isEmpty() && "=+-@＝＋－＠".indexOf(trimmed.charAt(0)) >= 0)
                        || value.charAt(0) == '\t' || value.charAt(0) == '\r' || value.charAt(0) == '\n') {
                    value = "'" + value;
                }
            }
            out.append('"').append(value.replace("\"", "\"\"")).append('"');
        }
        out.append("\r\n");
    }
}
