package com.csc131.binbackend.bins;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class BinRepository {

    // Original demo deliberately designates six active bins (ranks 3 through 8).
    private static final String DEMO_MISSED_SQL = """
            SELECT uuid FROM public.bins WHERE active AND deleted_at IS NULL AND sensor_uuid IS NOT NULL
            ORDER BY substring(name FROM '[0-9]+')::numeric NULLS LAST, name, uuid
            OFFSET 2 LIMIT 6
            """;
    private final JdbcTemplate jdbcTemplate;
    @org.springframework.beans.factory.annotation.Value("${bms.alerts.missed-reading-enabled:false}")
    private boolean missedReadingEnabled;

    public BinRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // =========================
    // DATABASE RETRIEVAL
    // =========================

    // Retrieve all bins from PostgreSQL
    public List<BinInventory> getAllBins() {

        String sql = """
                SELECT uuid, name, description,
                       latitude, longitude, zone,
                       sensor_uuid, last_update, active,
                       last_update AT TIME ZONE current_setting('TimeZone') AS last_update_instant
                FROM public.bins
                WHERE deleted_at IS NULL
                ORDER BY name, uuid
                """;

        return jdbcTemplate.query(sql, this::mapInventory);
    }

    // Retrieve one bin by UUID.
    public Optional<BinInventory> getBinByUuid(String uuid) {
        validateUuid(uuid);

        String sql = """
                SELECT uuid, name, description,
                       latitude, longitude, zone,
                       sensor_uuid, last_update, active,
                       last_update AT TIME ZONE current_setting('TimeZone') AS last_update_instant
                FROM public.bins
                WHERE uuid = ? AND deleted_at IS NULL
                """;

        return jdbcTemplate.query(sql, this::mapInventory, uuid)
                .stream().findFirst();
    }

    private BinInventory mapInventory(ResultSet rs, int rowNum) throws SQLException {
        return new BinInventory(
                rs.getString("uuid"),
                rs.getString("name"),
                rs.getString("description"),
                rs.getInt("latitude") / 100000.0,
                rs.getInt("longitude") / 100000.0,
                rs.getString("zone"),
                rs.getString("sensor_uuid"),
                rs.getObject("last_update", LocalDateTime.class),
                rs.getBoolean("active"),
                rs.getObject("last_update_instant", OffsetDateTime.class)
        );
    }

    // Retrieve the most recent sensor reading for a bin
    public Optional<BinReading> getLatestReading(String uuid) {

        validateUuid(uuid);

        String sql = """
                SELECT reading_date + reading_time AS reading_timestamp,
                       (reading_date + reading_time) AT TIME ZONE current_setting('TimeZone') AS reading_instant,
                       battery_level, fill_level_l, fill_level_r, fill_level_c
                FROM public.readings_%s
                ORDER BY reading_date DESC, reading_time DESC
                LIMIT 1
                """.formatted(uuid);

        return jdbcTemplate.query(sql, (rs, rowNum) ->
                new BinReading(
                        rs.getObject("reading_timestamp", LocalDateTime.class),
                        rs.getInt("battery_level"),
                        rs.getInt("fill_level_l"),
                        rs.getInt("fill_level_r"),
                        rs.getInt("fill_level_c"),
                        rs.getObject("reading_instant", OffsetDateTime.class)
                )
        ).stream().findFirst();
    }

    // =========================
    // DATABASE BIN MANAGEMENT
    // =========================

    // New bins start active and unassigned. PostgreSQL creates their readings table.
    public int insertBin(Bin bin) {
        if (bin == null) {
            throw new IllegalArgumentException("Bin is required");
        }
        validateUuid(bin.getUuid());

        String sql = """
                INSERT INTO public.bins
                    (uuid, name, description, latitude, longitude, sensor_uuid)
                VALUES (?, ?, ?, ?, ?, ?)
                """;

        return jdbcTemplate.update(sql, bin.getUuid(), bin.getName(),
                bin.getDescription(), scaleLatitude(bin.getLat()),
                scaleLongitude(bin.getLon()), bin.getSensorUuid());
    }

    // Edit metadata without changing location, zone, activation or sensor readings.
    public int updateBinMetadata(String uuid, String name, String description,
                                 String sensorUuid) {
        validateUuid(uuid);

        String sql = """
                UPDATE public.bins
                SET name = ?, description = ?, sensor_uuid = ?
                WHERE uuid = ? AND deleted_at IS NULL
                """;

        return jdbcTemplate.update(sql, name, description, sensorUuid, uuid);
    }

    // Store location using the database's integer encoding.
    public int relocateBin(String uuid, String description, double lat, double lon) {
        validateUuid(uuid);

        String sql = """
                UPDATE public.bins
                SET description = ?, latitude = ?, longitude = ?
                WHERE uuid = ? AND deleted_at IS NULL
                """;

        return jdbcTemplate.update(sql, description, scaleLatitude(lat),
                scaleLongitude(lon), uuid);
    }

    // Zone changes are a separate operation for administrator-only authorization.
    public int updateBinZone(String uuid, String zone) {
        validateUuid(uuid);

        if (!"Zone 1".equals(zone) && !"Zone 2".equals(zone)
                && !"unmanaged".equals(zone)) {
            throw new IllegalArgumentException("Invalid zone");
        }

        String sql = """
                UPDATE public.bins
                SET zone = ?
                WHERE uuid = ? AND deleted_at IS NULL
                """;

        return jdbcTemplate.update(sql, zone, uuid);
    }

    // Activation changes preserve all historical readings and collections.
    public int updateBinActive(String uuid, boolean active) {
        validateUuid(uuid);

        String sql = """
                UPDATE public.bins
                SET active = ?
                WHERE uuid = ? AND deleted_at IS NULL
                """;

        return jdbcTemplate.update(sql, active, uuid);
    }

    // Soft deletion preserves readings, collections and alert history.
    public int softDeleteBin(String uuid) {
        validateUuid(uuid);

        String sql = """
                UPDATE public.bins
                SET active = FALSE, deleted_at = CURRENT_TIMESTAMP
                WHERE uuid = ? AND deleted_at IS NULL
                """;

        return jdbcTemplate.update(sql, uuid);
    }

    // Record a full collection only for active bins and eligible accounts.
    public Optional<CollectionRecord> insertCollection(String uuid, String email) {
        validateUuid(uuid);

        String sql = """
                INSERT INTO public.collections (bin_uuid, collected_by)
                SELECT b.uuid, u.email
                FROM public.bins b
                CROSS JOIN public.users u
                WHERE b.uuid = ? AND b.active = TRUE
                  AND b.deleted_at IS NULL
                  AND u.email = ? AND u.deleted_at IS NULL
                  AND (u.user_type = 'administrator' OR (
                      u.user_type = 'employee'
                      AND EXISTS (
                          SELECT 1 FROM public.employee_permissions p
                          WHERE p.employee_email = u.email AND p.can_collect = TRUE
                      )
                      AND EXISTS (
                          SELECT 1 FROM public.employee_zones z
                          WHERE z.employee_email = u.email AND z.zone = b.zone
                      )
                  ))
                RETURNING collection_id, bin_uuid, collected_by, collected_at
                """;

        return jdbcTemplate.query(sql, (rs, rowNum) -> new CollectionRecord(
                rs.getLong("collection_id"),
                rs.getString("bin_uuid"),
                rs.getString("collected_by"),
                rs.getObject("collected_at", OffsetDateTime.class)
        ), uuid, email).stream().findFirst();
    }

    // A full service resolves fullness alerts, but not battery or sensor alerts.
    public int resolveCollectionAlerts(CollectionRecord collection) {
        String sql = """
                UPDATE public.alerts
                SET resolved_at = ?, resolved_by = ?
                WHERE bin_uuid = ? AND resolved_at IS NULL
                  AND alert_type IN ('nearly_full', 'overflowing')
                  AND created_at <= ?
                """;

        return jdbcTemplate.update(sql, collection.collectedAt(),
                collection.collectedBy(), collection.binUuid(), collection.collectedAt());
    }

    public record CollectionRecord(
            long collectionId,
            String binUuid,
            String collectedBy,
            OffsetDateTime collectedAt
    ) {}

    // Serialize changes to a bin with zone assignment and soft deletion.
    public Optional<BinInventory> lockBin(String uuid) {
        validateUuid(uuid);
        return jdbcTemplate.query("""
                SELECT uuid, name, description, latitude, longitude, zone,
                       sensor_uuid, last_update, active,
                       last_update AT TIME ZONE current_setting('TimeZone') AS last_update_instant
                FROM public.bins WHERE uuid = ? AND deleted_at IS NULL FOR UPDATE
                """, this::mapInventory, uuid).stream().findFirst();
    }

    // Current open alerts only, scoped to active visible bins.
    public List<AlertRecord> getOpenAlerts(String email, boolean admin) {
        return jdbcTemplate.query("""
                SELECT a.alert_id, a.bin_uuid, b.name AS bin_name, b.zone,
                       a.alert_type, a.message, a.created_at, a.acknowledged_at,
                       a.acknowledged_by, a.resolved_at, a.resolved_by
                FROM public.alerts a JOIN public.bins b ON b.uuid = a.bin_uuid
                WHERE a.resolved_at IS NULL AND b.deleted_at IS NULL AND b.active
                  AND (? OR a.alert_type <> 'missed_reading' OR a.bin_uuid IN (%s))
                  AND (? OR EXISTS (SELECT 1 FROM public.employee_zones z
                      WHERE z.employee_email = ? AND z.zone = b.zone))
                ORDER BY a.created_at DESC, a.alert_id DESC
                """.formatted(DEMO_MISSED_SQL), this::mapAlert, missedReadingEnabled, admin, email);
    }

    private AlertRecord mapAlert(ResultSet rs, int rowNum) throws SQLException {
        return new AlertRecord(rs.getLong("alert_id"), rs.getString("bin_uuid"),
                rs.getString("bin_name"), rs.getString("zone"), rs.getString("alert_type"),
                rs.getString("message"), rs.getObject("created_at", OffsetDateTime.class),
                rs.getObject("acknowledged_at", OffsetDateTime.class), rs.getString("acknowledged_by"),
                rs.getObject("resolved_at", OffsetDateTime.class), rs.getString("resolved_by"));
    }

    public int acknowledgeAlert(long id, String email) {
        return jdbcTemplate.update("""
                UPDATE public.alerts SET acknowledged_at = CURRENT_TIMESTAMP, acknowledged_by = ?
                WHERE alert_id = ? AND acknowledged_at IS NULL AND resolved_at IS NULL
                  AND EXISTS (SELECT 1 FROM public.bins b WHERE b.uuid = alerts.bin_uuid
                    AND b.deleted_at IS NULL AND b.active)
                """, email, id);
    }

    public int resolveAlert(long id, String email) {
        return jdbcTemplate.update("""
                UPDATE public.alerts SET resolved_at = CURRENT_TIMESTAMP, resolved_by = ?
                WHERE alert_id = ? AND resolved_at IS NULL
                  AND EXISTS (SELECT 1 FROM public.bins b WHERE b.uuid = alerts.bin_uuid
                    AND b.deleted_at IS NULL AND b.active)
                """, email, id);
    }

    // Pacific calendar-day collection totals. Include deleted bins for admin history only.
    public List<DailyCollections> getDailyCollections(String email, boolean admin, int days) {
        return jdbcTemplate.query("""
                WITH dates AS (
                    SELECT ((CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles')::date - n) AS day
                    FROM generate_series(0, ? - 1) AS g(n)
                ), counts AS (
                    SELECT (c.collected_at AT TIME ZONE 'America/Los_Angeles')::date AS day, count(*) AS total
                    FROM public.collections c JOIN public.bins b ON b.uuid = c.bin_uuid
                    WHERE c.collected_at >= (((CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles')::date - (? - 1))::timestamp AT TIME ZONE 'America/Los_Angeles')
                      AND ( ? OR (b.deleted_at IS NULL AND EXISTS (
                          SELECT 1 FROM public.employee_zones z WHERE z.employee_email = ? AND z.zone = b.zone)))
                    GROUP BY 1
                ) SELECT dates.day, COALESCE(counts.total, 0) AS total
                FROM dates LEFT JOIN counts USING (day) ORDER BY dates.day
                """, (rs, rowNum) -> new DailyCollections(rs.getObject("day", LocalDate.class),
                rs.getLong("total")), days, days, admin, email);
    }

    public List<CollectionRecord> getBinCollections(String uuid, int days) {
        validateUuid(uuid);
        return jdbcTemplate.query("""
                SELECT collection_id, bin_uuid, collected_by, collected_at FROM public.collections
                WHERE bin_uuid = ? AND collected_at >= CURRENT_TIMESTAMP - (? * interval '1 day')
                ORDER BY collected_at DESC, collection_id DESC LIMIT 1000
                """, (rs, rowNum) -> new CollectionRecord(rs.getLong("collection_id"),
                rs.getString("bin_uuid"), rs.getString("collected_by"),
                rs.getObject("collected_at", OffsetDateTime.class)), uuid, days);
    }

    // Daily sensor averages, not estimated waste weight or collection volume.
    public List<DailyReading> getDailyReadings(String uuid, int days) {
        validateUuid(uuid);
        String sql = """
                WITH readings AS (
                    SELECT ((reading_date + reading_time) AT TIME ZONE current_setting('TimeZone')
                           AT TIME ZONE 'America/Los_Angeles')::date AS pacific_day,
                           fill_level_l, fill_level_r, fill_level_c, battery_level
                    FROM public.readings_%s
                )
                SELECT pacific_day AS reading_date, count(*) AS samples,
                    avg(fill_level_l) / 1000.0 AS left_fill,
                    avg(fill_level_r) / 1000.0 AS right_fill,
                    avg(fill_level_c) / 1000.0 AS center_fill,
                    avg(greatest(fill_level_l, fill_level_r, fill_level_c)) / 1000.0 AS highest_fill,
                    avg(battery_level) / 1000.0 AS battery
                FROM readings
                WHERE pacific_day >= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles')::date - (? - 1)
                  AND pacific_day <= (CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles')::date
                GROUP BY pacific_day ORDER BY pacific_day
                """.formatted(uuid);
        return jdbcTemplate.query(sql, (rs, rowNum) -> new DailyReading(
                rs.getObject("reading_date", LocalDate.class), rs.getLong("samples"),
                rs.getDouble("left_fill"), rs.getDouble("right_fill"), rs.getDouble("center_fill"),
                rs.getDouble("highest_fill"), rs.getDouble("battery")), days);
    }

    public record AlertRecord(long alertId, String binUuid, String binName, String zone,
            String alertType, String message, OffsetDateTime createdAt,
            OffsetDateTime acknowledgedAt, String acknowledgedBy,
            OffsetDateTime resolvedAt, String resolvedBy) {}
    public record DailyCollections(LocalDate day, long collections) {}
    public record DailyReading(LocalDate day, long samples, double fillLeft,
            double fillRight, double fillCenter, double highestFill, double battery) {}

    // Sensor timestamps are stored without an offset. Use the database session zone
    // consistently when comparing them with timestamp-with-zone collection events.
    public String databaseTimeZone() {
        return jdbcTemplate.queryForObject("SELECT current_setting('TimeZone')", String.class);
    }

    public LocalDateTime databaseNow() {
        return jdbcTemplate.queryForObject("SELECT localtimestamp", LocalDateTime.class);
    }

    public Optional<LocalDateTime> latestCollectionTime(String uuid) {
        validateUuid(uuid);
        return Optional.ofNullable(jdbcTemplate.queryForObject("""
                SELECT max(collected_at) AT TIME ZONE current_setting('TimeZone')
                FROM public.collections WHERE bin_uuid = ?
                """, LocalDateTime.class, uuid));
    }

    public List<BinReading> recentReadings(String uuid, LocalDateTime since, LocalDateTime through) {
        validateUuid(uuid);
        String sql = """
                SELECT reading_date + reading_time AS reading_timestamp,
                       battery_level, fill_level_l, fill_level_r, fill_level_c
                FROM public.readings_%s
                WHERE (reading_date, reading_time) >= (CAST(? AS date), CAST(? AS time))
                  AND (reading_date, reading_time) <= (CAST(? AS date), CAST(? AS time))
                ORDER BY reading_date DESC, reading_time DESC LIMIT 96
                """.formatted(uuid);
        return jdbcTemplate.query(sql, (rs, rowNum) -> new BinReading(
                rs.getObject("reading_timestamp", LocalDateTime.class), rs.getInt("battery_level"),
                rs.getInt("fill_level_l"), rs.getInt("fill_level_r"), rs.getInt("fill_level_c")),
                since.toLocalDate(), since.toLocalTime(), through.toLocalDate(), through.toLocalTime());
    }

    // Do not reopen a manually resolved alert from an unchanged sensor reading.
    // The partial unique index also protects against duplicate concurrent inserts.
    public int openSensorAlert(String uuid, String type, String message, LocalDateTime observedAt) {
        validateUuid(uuid);
        return jdbcTemplate.update("""
                INSERT INTO public.alerts (bin_uuid, alert_type, message)
                SELECT ?, ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM public.alerts
                    WHERE bin_uuid = ? AND alert_type = ? AND resolved_at IS NOT NULL
                      AND resolved_at AT TIME ZONE current_setting('TimeZone') >= ?)
                ON CONFLICT (bin_uuid, alert_type) WHERE resolved_at IS NULL DO NOTHING
                """, uuid, type, message, uuid, type, observedAt);
    }

    // Automatic resolution is recorded with no human actor. Never alter history.
    public int closeSensorAlert(String uuid, String type) {
        validateUuid(uuid);
        return jdbcTemplate.update("""
                UPDATE public.alerts SET resolved_at = CURRENT_TIMESTAMP, resolved_by = NULL
                WHERE bin_uuid = ? AND alert_type = ? AND resolved_at IS NULL
                """, uuid, type);
    }

    // Explicit dashboard simulation: append a new snapshot, keeping previous history intact.
    public void insertSimulatedReading(String uuid, int battery, int left, int right, int center) {
        validateUuid(uuid);
        String sql = """
                INSERT INTO public.readings_%s
                    (reading_date, reading_time, battery_level, fill_level_l, fill_level_r, fill_level_c)
                SELECT observed::date, observed::time, ?, ?, ?, ?
                FROM (SELECT clock_timestamp() AT TIME ZONE current_setting('TimeZone') AS observed) t
                RETURNING reading_date + reading_time
                """.formatted(uuid);
        LocalDateTime observed = jdbcTemplate.queryForObject(sql, LocalDateTime.class, battery, left, right, center);
        jdbcTemplate.update("UPDATE public.bins SET last_update = ? WHERE uuid = ?", observed, uuid);
    }

    public java.util.Set<String> demoMissedReadingBins() {
        return new java.util.HashSet<>(jdbcTemplate.query(DEMO_MISSED_SQL, (rs, rowNum) -> rs.getString("uuid")));
    }

    public int closeExcessDemoMissedReadingAlerts() {
        return jdbcTemplate.update("""
                UPDATE public.alerts SET resolved_at = CURRENT_TIMESTAMP, resolved_by = NULL
                WHERE alert_type = 'missed_reading' AND resolved_at IS NULL AND bin_uuid NOT IN (%s)
                """.formatted(DEMO_MISSED_SQL));
    }

    private void validateUuid(String uuid) {
        if (uuid == null || !uuid.matches("[0-9a-f]{32}")) {
            throw new IllegalArgumentException("Invalid bin UUID");
        }
    }

    private int scaleLatitude(double latitude) {
        if (!Double.isFinite(latitude) || latitude < -90 || latitude > 90) {
            throw new IllegalArgumentException("Invalid latitude");
        }
        return (int) Math.round(latitude * 100000.0);
    }

    private int scaleLongitude(double longitude) {
        if (!Double.isFinite(longitude) || longitude < -180 || longitude > 180) {
            throw new IllegalArgumentException("Invalid longitude");
        }
        return (int) Math.round(longitude * 100000.0);
    }

    // Confirmed database fields
    public record BinInventory(
            String uuid,
            String name,
            String description,
            double lat,
            double lon,
            String zone,
            String sensorUuid,
            LocalDateTime lastUpdate,
            boolean active,
            OffsetDateTime lastUpdateInstant
    ) {
        public BinInventory(String uuid, String name, String description, double lat, double lon,
                            String zone, String sensorUuid, LocalDateTime lastUpdate, boolean active) {
            this(uuid, name, description, lat, lon, zone, sensorUuid, lastUpdate, active, null);
        }
    }

    public record BinReading(
            LocalDateTime readingTimestamp,
            int batteryLevel,
            int fillLevelLeft,
            int fillLevelRight,
            int fillLevelCenter,
            OffsetDateTime readingInstant
    ) {
        public BinReading(LocalDateTime readingTimestamp, int batteryLevel, int fillLevelLeft,
                          int fillLevelRight, int fillLevelCenter) {
            this(readingTimestamp, batteryLevel, fillLevelLeft, fillLevelRight, fillLevelCenter, null);
        }
    }
}
