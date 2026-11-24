package com.csc131.binbackend.bins;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.dao.DuplicateKeyException;

@Service
public class BinService {

    private static final double NEAR_FULL_THRESHOLD = 80.0;
    private static final double FULL_THRESHOLD = 95.0;

    private final BinRepository binRepository;

    public BinService(BinRepository binRepository) {
        this.binRepository = binRepository;
    }

    // Legacy in-memory endpoints only; dashboard operations below use PostgreSQL.
    private final Map<String, Bin> bins =
            new ConcurrentHashMap<>();


    // =========================
    // BIN RETRIEVAL
    // =========================

    // Retrieve actual bin data from PostgreSQL
    public List<BinRepository.BinInventory> getDatabaseBins() {
        return binRepository.getAllBins();
    }

    // Retrieve database-backed dashboard data without changing the old in-memory methods.
    public List<DashboardBin> getDatabaseDashboardBins() {
        List<DashboardBin> result = new ArrayList<>();

        for (BinRepository.BinInventory bin : binRepository.getAllBins()) {
            result.add(toDashboardBin(bin));
        }

        return result;
    }

    DashboardBin toDashboardBin(BinRepository.BinInventory bin) {
        Optional<BinRepository.BinReading> latest =
                binRepository.getLatestReading(bin.uuid());

        Double battery = null;
        Double fillLeft = null;
        Double fillRight = null;
        Double fillCenter = null;
        Double averageFill = null;
        Double highestFill = null;
        LocalDateTime lastReading = null;
        OffsetDateTime lastReadingInstant = null;

        if (latest.isPresent()) {
            BinRepository.BinReading reading = latest.get();

            battery = reading.batteryLevel() / 1000.0;
            fillLeft = reading.fillLevelLeft() / 1000.0;
            fillRight = reading.fillLevelRight() / 1000.0;
            fillCenter = reading.fillLevelCenter() / 1000.0;
            averageFill = (fillLeft + fillRight + fillCenter) / 3.0;
            highestFill = Math.max(fillLeft, Math.max(fillRight, fillCenter));
            lastReading = reading.readingTimestamp();
            lastReadingInstant = reading.readingInstant();
        }

        return new DashboardBin(
                bin.uuid(), bin.name(), bin.description(),
                bin.lat(), bin.lon(), bin.zone(), bin.sensorUuid(),
                bin.active(), battery, fillLeft, fillRight, fillCenter,
                averageFill, highestFill, lastReading, bin.lastUpdate(),
                lastReadingInstant, bin.lastUpdateInstant(),
                !bin.active() ? "INACTIVE" : highestFill == null ? "NO_READING" : fillStatus(highestFill)
        );
    }

    // Database timestamps have no time zone. Missing readings remain null.
    public record DashboardBin(
            String uuid,
            String name,
            String description,
            double lat,
            double lon,
            String zone,
            String sensorUuid,
            boolean active,
            Double battery,
            Double fillLeft,
            Double fillRight,
            Double fillCenter,
            Double averageFill,
            Double highestFill,
            LocalDateTime lastReading,
            LocalDateTime lastUpdate,
            OffsetDateTime lastReadingInstant,
            OffsetDateTime lastUpdateInstant,
            String status
    ) {}

    // COMPLETED: Return all bins
    public List<Bin> getAllBins() {
        List<Bin> result = new ArrayList<>(bins.values());

        result.sort(Comparator.comparing(Bin::getName).thenComparing(Bin::getUuid));

        return result;
    }

    // COMPLETED: Find a bin by its UUID
    public Optional<Bin> getBinById(String uuid) {
        validateUuid(uuid);
        return Optional.ofNullable(bins.get(uuid));
    }


    // =========================
    // DATABASE BIN MANAGEMENT
    // =========================

    public Optional<DashboardBin> getDatabaseDashboardBin(String uuid) {
        validateUuid(uuid);
        return binRepository.getBinByUuid(uuid).map(this::toDashboardBin);
    }

    @Transactional
    public DashboardBin addDatabaseBin(Bin bin) {
        if (bin == null || bin.getName() == null || bin.getName().isBlank()) {
            throw new IllegalArgumentException("Bin name is required");
        }
        if (bin.getUuid() == null) {
            bin.setUuid(UUID.randomUUID().toString().replace("-", ""));
        }
        validateUuid(bin.getUuid());
        try {
            binRepository.insertBin(bin);
        } catch (DuplicateKeyException e) {
            throw new IllegalArgumentException("Bin UUID or sensor UUID already exists");
        }
        return requireDatabaseDashboardBin(bin.getUuid());
    }

    // Metadata edits never change coordinates, zone, activation or readings.
    @Transactional
    public DashboardBin updateDatabaseBin(String uuid, String name,
                                           String description, String sensorUuid) {
        validateUuid(uuid);
        Bin validated = new Bin();
        validated.setName(name);
        validated.setDescription(description);
        validated.setSensorUuid(sensorUuid);
        try {
            requireDatabaseUpdate(binRepository.updateBinMetadata(uuid,
                    validated.getName(), validated.getDescription(),
                    validated.getSensorUuid()), uuid);
        } catch (DuplicateKeyException e) {
            throw new IllegalArgumentException("Sensor UUID already exists");
        }
        return requireDatabaseDashboardBin(uuid);
    }

    @Transactional
    public DashboardBin setDatabaseBinActive(String uuid, boolean active) {
        validateUuid(uuid);
        requireDatabaseUpdate(binRepository.updateBinActive(uuid, active), uuid);
        return requireDatabaseDashboardBin(uuid);
    }

    @Transactional
    public DashboardBin relocateDatabaseBin(String uuid, String description,
                                             double lat, double lon) {
        validateUuid(uuid);
        Bin validated = new Bin();
        validated.setDescription(description);
        validated.setLat(lat);
        validated.setLon(lon);
        requireDatabaseUpdate(binRepository.relocateBin(uuid,
                validated.getDescription(), validated.getLat(), validated.getLon()), uuid);
        return requireDatabaseDashboardBin(uuid);
    }

    // Keep zone assignment separate for administrator-only authorization.
    @Transactional
    public DashboardBin assignDatabaseBinZone(String uuid, String zone) {
        validateUuid(uuid);
        requireDatabaseUpdate(binRepository.updateBinZone(uuid, zone), uuid);
        return requireDatabaseDashboardBin(uuid);
    }

    // Return false when the bin is missing or has already been deleted.
    @Transactional
    public boolean deleteDatabaseBin(String uuid) {
        validateUuid(uuid);
        return binRepository.softDeleteBin(uuid) == 1;
    }

    // The caller identity must come from authentication before deployment.
    @Transactional
    public BinRepository.CollectionRecord collectDatabaseBin(String uuid, String email) {
        validateUuid(uuid);
        if (email == null || email.isBlank() || email.length() > 254) {
            throw new IllegalArgumentException("Collector email is required");
        }

        BinRepository.CollectionRecord collection = binRepository.insertCollection(uuid, email)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Collection not allowed: check bin activation, account and permissions"));

        // Simulation empties all three compartments now, not on the next sensor report.
        // Existing battery is preserved; a bin with no readings starts at the demo baseline of 100%.
        int battery = binRepository.getLatestReading(uuid).map(BinRepository.BinReading::batteryLevel)
                .orElse(100000);
        binRepository.insertSimulatedReading(uuid, battery, 0, 0, 0);
        binRepository.closeSensorAlert(uuid, "missed_reading");
        binRepository.resolveCollectionAlerts(collection);
        return collection;
    }

    @Transactional
    public DashboardBin resetDatabaseBattery(String uuid) {
        validateUuid(uuid);
        var reading = binRepository.getLatestReading(uuid).orElseThrow(() ->
                new IllegalArgumentException("No reading exists; simulate collection first or wait for a sensor reading"));
        binRepository.insertSimulatedReading(uuid, 100000, reading.fillLevelLeft(),
                reading.fillLevelRight(), reading.fillLevelCenter());
        binRepository.closeSensorAlert(uuid, "low_battery");
        binRepository.closeSensorAlert(uuid, "missed_reading");
        return requireDatabaseDashboardBin(uuid);
    }

    private void requireDatabaseUpdate(int rows, String uuid) {
        if (rows != 1) {
            throw new IllegalArgumentException("Bin not found: " + uuid);
        }
    }

    private DashboardBin requireDatabaseDashboardBin(String uuid) {
        return getDatabaseDashboardBin(uuid).orElseThrow(() ->
                new IllegalArgumentException("Bin not found: " + uuid));
    }

    // =========================
    // BIN MANAGEMENT
    // =========================

    // COMPLETED: Add a new bin
    public Bin addBin(Bin bin) {

        if (bin == null ||
                bin.getName() == null ||
                bin.getName().isBlank() ||
                bin.getDescription() == null ||
                bin.getWaste() == null) {

            throw new IllegalArgumentException("Invalid bin");
        }

        if (bin.getUuid() == null) {
            bin.setUuid(UUID.randomUUID().toString().replace("-", ""));
        }

        if (bins.putIfAbsent(bin.getUuid(), bin) != null) {
            throw new IllegalArgumentException(
                    "Bin already exists"
            );
        }

        return bin;
    }

    // Done: Update an existing bin
    public Bin updateBin(String uuid, Bin updatedBin) {
        Bin existing = requireBin(uuid);

        if (updatedBin == null) {
            throw new IllegalArgumentException(
                    "Updated bin cannot be null"
            );
        }

        if (!uuid.equals(updatedBin.getUuid())) {
            throw new IllegalArgumentException(
                    "Updated bin UUID must match the requested UUID"
            );
        }
        //Make sure only one thread can modify a bin at a time
        synchronized (existing) {
            existing.setName(updatedBin.getName());
            existing.setZone(updatedBin.getZone());
            existing.setSensorUuid(updatedBin.getSensorUuid());
            existing.setDescription(updatedBin.getDescription());
            existing.setLat(updatedBin.getLat());
            existing.setLon(updatedBin.getLon());

            recordAction(existing, "updateBin");
        }

        return existing;
    }

    // Done: Activate or deactivate a bin
    public Bin setBinActive(String uuid, boolean active) {
        Bin existing = requireBin(uuid);

        //Make sure only one thread can modify a bin at a time
        synchronized (existing) {
            existing.setActive(active);

            recordAction(
                    existing,
                    active ? "activateBin" : "deactivateBin"
            );
        }

        return existing;
    }


    // Done: Relocate a bin
    public Bin relocateBin(
            String uuid,
            String description,
            double lat,
            double lon) {

        Bin existing = requireBin(uuid);

        //Make sure only one thread can modify a bin at a time
        synchronized (existing) {
            existing.setDescription(description);
            existing.setLat(lat);
            existing.setLon(lon);

            recordAction(existing, "relocateBin");
        }

        return existing;
    }


    // =========================
    // SENSOR MANAGEMENT
    // =========================

    // Updates a bin's sensor readings, battery level, and reading time.
    public Bin updateSensorReading(
        String uuid,
        Bin.Waste waste,
        int battery,
        Instant readingTime) {

    // A sensor reading must include waste compartment levels.
    if (waste == null) {
        throw new IllegalArgumentException(
                "Waste reading cannot be null"
        );
    }

    // Battery percentage must be between 0 and 100.
    if (battery < 0 || battery > 100) {
        throw new IllegalArgumentException(
                "Battery must be between 0 and 100"
        );
    }

    // Reject missing timestamps and readings dated in the future.
    if (readingTime == null ||
            readingTime.isAfter(Instant.now())) {
        throw new IllegalArgumentException(
                "Reading time must be present and not in the future"
        );
    }

    // Find the bin or throw an exception if it does not exist.
    Bin existing = requireBin(uuid);

    // Allow only one thread holding this bin's lock to modify it at a time.
    synchronized (existing) {

        // Prevent older readings from replacing more recent data.
        if (existing.getLastReading() != null &&
                readingTime.isBefore(existing.getLastReading())) {
            throw new IllegalArgumentException(
                    "Reading cannot be older than the previous reading"
            );
        }

        // Save the sensor data and record the modification.
        existing.setWaste(waste);
        existing.setBattery(battery);
        existing.setLastReading(readingTime);
        recordAction(existing, "updateSensorReading");
    }

    return existing;
}

    // Records a battery replacement by resetting its level to 100%.
    public Bin replaceBattery(String uuid) {

    // Find the bin or throw an exception if it does not exist.
    Bin existing = requireBin(uuid);

    // Use the same lock as other bin modification methods.
    synchronized (existing) {
        existing.setBattery(100);

        // Update the bin's audit information.
        recordAction(existing, "replaceBattery");
    }

    return existing;
}

    // TODO: Request a sensor test
    public Bin testSensor(String uuid) {
        throw new UnsupportedOperationException(
                "testSensor not implemented"
        );
    }


    // =========================
    // BIN STATUS AND MONITORING
    // =========================

    // Determines a bin's status using its fullest waste compartment.
    public String getBinStatus(String uuid) {
    Bin existing = requireBin(uuid);
    Bin.Waste waste = existing.getWaste();

    // Find the highest percentage among the three compartments.
    int highestFill = Math.max(
            waste.landfill(),
            Math.max(waste.recycling(), waste.compost())
    );

    return fillStatus(highestFill);
}

    // Operational fullness uses the highest compartment, not the average.
    private String fillStatus(double highestFill) {
        if (highestFill >= FULL_THRESHOLD) return "FULL";
        if (highestFill >= NEAR_FULL_THRESHOLD) return "NEAR_FULL";
        if (highestFill == 0) return "EMPTY";
        return "PARTIALLY_FULL";
    }


    // Find bins needing collection
    
public List<Bin> getBinsNeedingCollection() {
    List<Bin> result = new ArrayList<>();

    for (Bin bin : bins.values()) {
        Bin.Waste waste = bin.getWaste();

        if (bin.isActive() && waste != null) {
            int highestFill = Math.max(
                waste.landfill(),
                Math.max(waste.recycling(), waste.compost())
            );

            if (highestFill >= NEAR_FULL_THRESHOLD) {
                result.add(bin);
            }
        }
    }

    result.sort(Comparator.comparing(Bin::getName).thenComparing(Bin::getUuid));
    return result;
}

    // Returns bins with low batteries, sorted by bin name.
    public List<Bin> getLowBatteryBins() {
    List<Bin> result = new ArrayList<>();

    // Proposed low-battery threshold: 20% or below.
    for (Bin bin : bins.values()) {
        if (bin.getBattery() <= 20) {
            result.add(bin);
        }
    }

    // Keep the results in ascending order by bin name.
    result.sort(Comparator.comparing(Bin::getName).thenComparing(Bin::getUuid));

    return result;
}

    // Find bins with missed readings
    
public List<Bin> getMissedReadingBins() {
    List<Bin> result = new ArrayList<>();
    Instant now = Instant.now();

    for (Bin bin : bins.values()) {
        if (!bin.isActive()) {
            continue;
        }

        Instant lastReading = bin.getLastReading();

        long allowedMinutes =
            2L * bin.getAverageReadingIntervalMinutes();

        if (lastReading == null ||
            lastReading.plusSeconds(
                allowedMinutes * 60L).isBefore(now)) {
            result.add(bin);
        }
    }

    result.sort(Comparator.comparing(Bin::getName).thenComparing(Bin::getUuid));
    return result;
}



    // =========================
    // ANALYTICS AND PREDICTIONS
    // =========================

    // Calculate average compartment fullness
    
public double getAverageFill(String wasteType) {
    if (wasteType == null) {
        throw new IllegalArgumentException(
            "Waste type cannot be null"
        );
    }

    String type = wasteType.trim().toLowerCase(
        java.util.Locale.ROOT
    );

    if (!type.equals("landfill") &&
        !type.equals("recycling") &&
        !type.equals("compost")) {
        throw new IllegalArgumentException(
            "Unknown waste type: " + wasteType
        );
    }

    long total = 0;
    int count = 0;

    for (Bin bin : bins.values()) {
        if (!bin.isActive()) {
            continue;
        }

        Bin.Waste waste = bin.getWaste();

        if (waste == null) {
            continue;
        }

        switch (type) {
            case "landfill" -> total += waste.landfill();
            case "recycling" -> total += waste.recycling();
            case "compost" -> total += waste.compost();
        }

        count++;
    }

    return count == 0 ? 0.0 : (double) total / count;
}


    // Predict hours until a bin reaches the operational full threshold (95%).
    
public double getPredictedHoursUntilFull(String uuid) {
    Bin bin = requireBin(uuid);
    Bin.Waste waste = bin.getWaste();

    if (waste == null) {
        throw new IllegalStateException(
            "Bin has no waste reading: " + uuid
        );
    }

    int highestFill = Math.max(
        waste.landfill(),
        Math.max(waste.recycling(), waste.compost())
    );

    if (highestFill >= FULL_THRESHOLD) {
        return 0.0;
    }

    double fillRate = bin.getFillRate();

    if (fillRate <= 0.0) {
        return Double.POSITIVE_INFINITY;
    }

    return (FULL_THRESHOLD - highestFill) / fillRate;
}

    // ================
    // Helper Functions
    // ================

    //Records bin modifications
    private void recordAction(Bin bin, String action) {
        bin.setLastModifiedAt(Instant.now());
        bin.setLastModifiedBy("BinService");
        bin.setLastAction(action);
    }

    private void validateUuid(String uuid) {
        if (!Bin.isValidUuid(uuid)) {
            throw new IllegalArgumentException(
                    "Bin UUID must contain 32 lowercase hexadecimal characters");
        }
    }

    //Makes sure that  bin to be modified actually exists
    private Bin requireBin(String uuid) {
        validateUuid(uuid);
        Bin existing = bins.get(uuid);
        if (existing == null) {
            throw new IllegalArgumentException(
                    "Bin not found: " + uuid
            );
        }
        return existing;
    }

}

