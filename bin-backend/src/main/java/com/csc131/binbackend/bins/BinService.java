

package com.csc131.binbackend.bins;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;

@Service
public class BinService {

    // =========================
    // TEMPORARY DATA STORAGE
    // =========================

    // Will eventually be replaced by PostgreSQL
    private final Map<Integer, Bin> bins =
            new ConcurrentHashMap<>();


    // =========================
    // BIN RETRIEVAL
    // =========================

    // COMPLETED: Return all bins
    public List<Bin> getAllBins() {
        List<Bin> result = new ArrayList<>(bins.values());

        result.sort(Comparator.comparingInt(Bin::getBin));

        return result;
    }

    // COMPLETED: Find a bin by its number
    public Optional<Bin> getBinById(int id) {
        return Optional.ofNullable(bins.get(id));
    }


    // =========================
    // BIN MANAGEMENT
    // =========================

    // COMPLETED: Add a new bin
    public Bin addBin(Bin bin) {

        if (bin == null ||
                bin.getBin() <= 0 ||
                bin.getDescription() == null ||
                bin.getDescription().isBlank() ||
                bin.getWaste() == null) {

            throw new IllegalArgumentException("Invalid bin");
        }

        if (bins.putIfAbsent(bin.getBin(), bin) != null) {
            throw new IllegalArgumentException(
                    "Bin already exists"
            );
        }

        return bin;
    }

    // DOne: Update an existing bin
    public Bin updateBin(int id, Bin updatedBin) {
        Bin existing = requireBin(id);

        if (updatedBin == null) {
            throw new IllegalArgumentException(
                    "Updated bin cannot be null"
            );
        }

        if (updatedBin.getBin() != id) {
            throw new IllegalArgumentException(
                    "Updated bin number must match the requested ID"
            );
        }
        //Make sure only one thread can modify a bin at a time
        synchronized (existing) {
            existing.setDescription(updatedBin.getDescription());
            existing.setLat(updatedBin.getLat());
            existing.setLon(updatedBin.getLon());

            recordAction(existing, "updateBin");
        }

        return existing;
    }

    // Done: Activate or deactivate a bin
    public Bin setBinActive(int id, boolean active) {
        Bin existing = requireBin(id);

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
            int id,
            String description,
            double lat,
            double lon) {

        Bin existing = requireBin(id);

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
        int id,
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
    Bin existing = requireBin(id);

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
    public Bin replaceBattery(int id) {

    // Find the bin or throw an exception if it does not exist.
    Bin existing = requireBin(id);

    // Use the same lock as other bin modification methods.
    synchronized (existing) {
        existing.setBattery(100);

        // Update the bin's audit information.
        recordAction(existing, "replaceBattery");
    }

    return existing;
}

    // TODO: Request a sensor test
    public Bin testSensor(int id) {
        throw new UnsupportedOperationException(
                "testSensor not implemented"
        );
    }


    // =========================
    // BIN STATUS AND MONITORING
    // =========================

    // Determines a bin's status using its fullest waste compartment.
    public String getBinStatus(int id) {
    Bin existing = requireBin(id);
    Bin.Waste waste = existing.getWaste();

    // Find the highest percentage among the three compartments.
    int highestFill = Math.max(
            waste.landfill(),
            Math.max(waste.recycling(), waste.compost())
    );

    // Proposed thresholds; confirm these rules with the team.

    // Any compartment at 100% makes the bin full.
    if (highestFill == 100) return "FULL";

    // Any compartment from 80% through 99% makes it nearly full.
    if (highestFill >= 80) return "NEAR_FULL";

    // A maximum of 0% means all compartments are empty.
    if (highestFill == 0) return "EMPTY";

    // Otherwise, the fullest compartment is between 1% and 79%.
    return "PARTIALLY_FULL";
}

    // TODO: Find bins needing collection
    
public List<Bin> getBinsNeedingCollection() {
    List<Bin> result = new ArrayList<>();

    for (Bin bin : bins.values()) {
        Bin.Waste waste = bin.getWaste();

        if (bin.isActive() && waste != null) {
            int highestFill = Math.max(
                waste.landfill(),
                Math.max(waste.recycling(), waste.compost())
            );

            if (highestFill >= 80) {
                result.add(bin);
            }
        }
    }

    result.sort(Comparator.comparingInt(Bin::getBin));
    return result;
}

    // Returns bins with low batteries, sorted by bin number.
    public List<Bin> getLowBatteryBins() {
    List<Bin> result = new ArrayList<>();

    // Proposed low-battery threshold: 20% or below.
    for (Bin bin : bins.values()) {
        if (bin.getBattery() <= 20) {
            result.add(bin);
        }
    }

    // Keep the results in ascending order by bin number.
    result.sort(Comparator.comparingInt(Bin::getBin));

    return result;
}

    // TODO: Find bins with missed readings
    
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

    result.sort(Comparator.comparingInt(Bin::getBin));
    return result;
}



    // =========================
    // ANALYTICS AND PREDICTIONS
    // =========================

    // TODO: Calculate average compartment fullness
    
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


    // TODO: Predict hours until a bin is full
    
public double getPredictedHoursUntilFull(int id) {
    Bin bin = requireBin(id);
    Bin.Waste waste = bin.getWaste();

    if (waste == null) {
        throw new IllegalStateException(
            "Bin has no waste reading: " + id
        );
    }

    int highestFill = Math.max(
        waste.landfill(),
        Math.max(waste.recycling(), waste.compost())
    );

    if (highestFill >= 100) {
        return 0.0;
    }

    double fillRate = bin.getFillRate();

    if (fillRate <= 0.0) {
        return Double.POSITIVE_INFINITY;
    }

    return (100.0 - highestFill) / fillRate;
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

    //Makes sure that  bin to be modified actually exists
    private Bin requireBin(int id) {
        if (id <= 0) {
            throw new IllegalArgumentException(
                    "Bin ID must be greater than 0"
            );
        }
        Bin existing = bins.get(id);
        if (existing == null) {
            throw new IllegalArgumentException(
                    "Bin not found: " + id
            );
        }
        return existing;
    }

}

