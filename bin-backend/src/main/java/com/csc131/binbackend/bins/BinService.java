

package com.csc131.binbackend.bins;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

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

    // TODO: Update readings from a sensor
    public Bin updateSensorReading(
            int id,
            Bin.Waste waste,
            int battery,
            Instant readingTime) {

        throw new UnsupportedOperationException(
                "updateSensorReading not implemented"
        );
    }

    // TODO: Record a battery replacement
    public Bin replaceBattery(int id) {
        throw new UnsupportedOperationException(
                "replaceBattery not implemented"
        );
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

    // TODO: Determine fullness status
    public String getBinStatus(int id) {
        throw new UnsupportedOperationException(
                "getBinStatus not implemented"
        );
    }

    // TODO: Find bins needing collection
    public List<Bin> getBinsNeedingCollection() {
        throw new UnsupportedOperationException(
                "getBinsNeedingCollection not implemented"
        );
    }

    // TODO: Find bins with low batteries
    public List<Bin> getLowBatteryBins() {
        throw new UnsupportedOperationException(
                "getLowBatteryBins not implemented"
        );
    }

    // TODO: Find bins with missed readings
    public List<Bin> getMissedReadingBins() {
        throw new UnsupportedOperationException(
                "getMissedReadingBins not implemented"
        );
    }


    // =========================
    // ANALYTICS AND PREDICTIONS
    // =========================

    // TODO: Calculate average compartment fullness
    public double getAverageFill(String wasteType) {
        throw new UnsupportedOperationException(
                "getAverageFill not implemented"
        );
    }

    // TODO: Predict hours until a bin is full
    public double getPredictedHoursUntilFull(int id) {
        throw new UnsupportedOperationException(
                "getPredictedHoursUntilFull not implemented"
        );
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

