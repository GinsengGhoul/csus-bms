package com.csc131.binbackend.bins;

import java.time.Instant;

public class Bin {

    // =========================
    // BIN IDENTIFICATION
    // =========================

    private String uuid;
    private String name;
    private String zone = "unmanaged";
    private String sensorUuid;
    private String description = "";
    private double lat;
    private double lon;

    // =========================
    // SENSOR INFORMATION
    // =========================

    private Waste waste;
    private int battery;
    private Instant lastReading;
    private boolean active;

    // =========================
    // MONITORING AND COLLECTION
    // =========================

    private double fillRate;
    private int averageReadingIntervalMinutes;
    private int weeklyPickups;

    // =========================
    // AUDIT INFORMATION
    // =========================

    private Instant lastModifiedAt;
    private String lastModifiedBy;
    private String lastAction;

    // =========================
    // CONSTRUCTORS
    // =========================

    // Empty constructor
    public Bin() {
        this.waste = new Waste(0, 0, 0);
        this.battery = 100;
        this.active = true;
        this.fillRate = 2.5;
        this.averageReadingIntervalMinutes = 60;
        this.weeklyPickups = 7;
    }

    // Constructor with identification and location
    public Bin(String uuid, String name, String description, double lat, double lon) {
        this();

        setUuid(uuid);
        setName(name);
        setDescription(description);
        setLat(lat);
        setLon(lon);
    }

    // =========================
    // WASTE COMPARTMENTS
    // =========================

    public record Waste(
            int landfill,
            int recycling,
            int compost
    ) {
        public Waste {
            if (landfill < 0 || landfill > 100 ||
                    recycling < 0 || recycling > 100 ||
                    compost < 0 || compost > 100) {

                throw new IllegalArgumentException(
                        "Waste percentages must be between 0 and 100"
                );
            }
        }
    }

    // =========================
    // BIN GETTERS AND SETTERS
    // =========================

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        if (!isValidUuid(uuid)) {
            throw new IllegalArgumentException(
                    "Bin UUID must contain 32 lowercase hexadecimal characters");
        }
        if (this.uuid != null && !this.uuid.equals(uuid)) {
            throw new IllegalArgumentException("Bin UUID cannot be changed");
        }
        this.uuid = uuid;
    }

    public static boolean isValidUuid(String uuid) {
        return uuid != null && uuid.matches("[0-9a-f]{32}");
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        if (name == null || name.isBlank() || name.trim().length() > 64) {
            throw new IllegalArgumentException("Bin name must contain 1 to 64 characters");
        }
        this.name = name.trim();
    }

    public String getZone() {
        return zone;
    }

    public void setZone(String zone) {
        if (zone == null || zone.isBlank() || zone.trim().length() > 64) {
            throw new IllegalArgumentException("Zone must contain 1 to 64 characters");
        }
        this.zone = zone.trim();
    }

    public String getSensorUuid() {
        return sensorUuid;
    }

    public void setSensorUuid(String sensorUuid) {
        if (sensorUuid != null && !isValidUuid(sensorUuid)) {
            throw new IllegalArgumentException(
                    "Sensor UUID must contain 32 lowercase hexadecimal characters");
        }
        this.sensorUuid = sensorUuid;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        if (description == null) {
            throw new IllegalArgumentException(
                    "Description cannot be null"
            );
        }
        this.description = description.trim();
    }

    public double getLat() {
        return lat;
    }

    public void setLat(double lat) {
        if (!Double.isFinite(lat) || lat < -90 || lat > 90) {
            throw new IllegalArgumentException(
                    "Latitude must be between -90 and 90"
            );
        }
        this.lat = lat;
    }

    public double getLon() {
        return lon;
    }

    public void setLon(double lon) {
        if (!Double.isFinite(lon) || lon < -180 || lon > 180) {
            throw new IllegalArgumentException(
                    "Longitude must be between -180 and 180"
            );
        }
        this.lon = lon;
    }

    // =========================
    // SENSOR GETTERS AND SETTERS
    // =========================

    public Waste getWaste() {
        return waste;
    }

    public void setWaste(Waste waste) {
        if (waste == null) {
            throw new IllegalArgumentException(
                    "Waste data cannot be null"
            );
        }
        this.waste = waste;
    }

    public int getBattery() {
        return battery;
    }

    public void setBattery(int battery) {
        if (battery < 0 || battery > 100) {
            throw new IllegalArgumentException(
                    "Battery must be between 0 and 100"
            );
        }
        this.battery = battery;
    }

    public Instant getLastReading() {
        return lastReading;
    }

    public void setLastReading(Instant lastReading) {
        this.lastReading = lastReading;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    // =========================
    // MONITORING GETTERS AND SETTERS
    // =========================

    public double getFillRate() {
        return fillRate;
    }

    public void setFillRate(double fillRate) {
        if (!Double.isFinite(fillRate) || fillRate < 0) {
            throw new IllegalArgumentException(
                    "Fill rate cannot be negative or non-finite"
            );
        }
        this.fillRate = fillRate;
    }

    public int getAverageReadingIntervalMinutes() {
        return averageReadingIntervalMinutes;
    }

    public void setAverageReadingIntervalMinutes(
            int averageReadingIntervalMinutes) {

        if (averageReadingIntervalMinutes <= 0) {
            throw new IllegalArgumentException(
                    "Reading interval must be greater than 0"
            );
        }

        this.averageReadingIntervalMinutes =
                averageReadingIntervalMinutes;
    }

    public int getWeeklyPickups() {
        return weeklyPickups;
    }

    public void setWeeklyPickups(int weeklyPickups) {
        if (weeklyPickups < 0) {
            throw new IllegalArgumentException(
                    "Weekly pickups cannot be negative"
            );
        }
        this.weeklyPickups = weeklyPickups;
    }


    public Instant getLastModifiedAt() {
        return lastModifiedAt;
    }

    public void setLastModifiedAt(Instant lastModifiedAt) {
        this.lastModifiedAt = lastModifiedAt;
    }

    public String getLastModifiedBy() {
        return lastModifiedBy;
    }

    public void setLastModifiedBy(String lastModifiedBy) {
        this.lastModifiedBy = lastModifiedBy;
    }

    public String getLastAction() {
        return lastAction;
    }

    public void setLastAction(String lastAction) {
        this.lastAction = lastAction;
    }
}

