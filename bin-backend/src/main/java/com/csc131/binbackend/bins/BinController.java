package com.csc131.binbackend.bins;

import java.time.Instant;
import java.security.Principal;
import org.springframework.web.bind.annotation.DeleteMapping;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/bins")
public class BinController {

    private final BinService binService;
    private final DashboardAccessService dashboard;

    public BinController(BinService binService, DashboardAccessService dashboard) {
        this.binService = binService;
        this.dashboard = dashboard;
    }

    // PostgreSQL-backed dashboard endpoints. Identity always comes from the session.
    @GetMapping("/database")
    public List<BinRepository.BinInventory> getDatabaseBins() {
        return binService.getDatabaseBins();
    }

    @GetMapping("/dashboard")
    public List<BinService.DashboardBin> getDashboardBins(Principal principal) {
        return dashboard.list(principal.getName());
    }

    @GetMapping("/dashboard/{uuid}")
    public BinService.DashboardBin getDashboardBin(@PathVariable("uuid") String uuid, Principal principal) {
        return dashboard.get(uuid, principal.getName());
    }

    @PostMapping("/dashboard")
    @ResponseStatus(HttpStatus.CREATED)
    public BinService.DashboardBin addDashboardBin(@RequestBody DashboardAddRequest request, Principal principal) {
        validateCoordinates(request.lat(), request.lon());
        Bin bin = new Bin();
        bin.setName(request.name());
        bin.setDescription(request.description());
        bin.setLat(request.lat());
        bin.setLon(request.lon());
        bin.setSensorUuid(request.sensorUuid());
        return dashboard.add(bin, request.zone(), principal.getName());
    }

    @PutMapping("/dashboard/{uuid}")
    public BinService.DashboardBin updateDashboardBin(@PathVariable("uuid") String uuid,
            @RequestBody DashboardEditRequest request, Principal principal) {
        return dashboard.edit(uuid, request.name(), request.description(), request.sensorUuid(), principal.getName());
    }

    @PatchMapping("/dashboard/{uuid}/active")
    public BinService.DashboardBin setDashboardBinActive(@PathVariable("uuid") String uuid,
            @RequestBody ActiveRequest request, Principal principal) {
        if (request.active() == null) throw new IllegalArgumentException("Active status is required");
        return dashboard.setActive(uuid, request.active(), principal.getName());
    }

    @PatchMapping("/dashboard/{uuid}/location")
    public BinService.DashboardBin relocateDashboardBin(@PathVariable("uuid") String uuid,
            @RequestBody LocationRequest request, Principal principal) {
        validateCoordinates(request.lat(), request.lon());
        return dashboard.relocate(uuid, request.description(), request.lat(), request.lon(), principal.getName());
    }

    @PatchMapping("/dashboard/{uuid}/zone")
    public BinService.DashboardBin assignDashboardBinZone(@PathVariable("uuid") String uuid,
            @RequestBody ZoneRequest request, Principal principal) {
        return dashboard.assignZone(uuid, request.zone(), principal.getName());
    }

    @PostMapping("/dashboard/{uuid}/battery/reset")
    public BinService.DashboardBin resetDashboardBattery(@PathVariable("uuid") String uuid, Principal principal) {
        return dashboard.resetBattery(uuid, principal.getName());
    }

    @DeleteMapping("/dashboard/{uuid}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteDashboardBin(@PathVariable("uuid") String uuid, Principal principal) {
        dashboard.delete(uuid, principal.getName());
    }

    @PostMapping("/dashboard/collect-group")
    @ResponseStatus(HttpStatus.CREATED)
    public List<BinRepository.CollectionRecord> collectGroup(@RequestBody GroupCollectionRequest request,
            Principal principal) {
        return dashboard.collectGroup(request.uuids(), principal.getName());
    }

    public record GroupCollectionRequest(List<String> uuids) {}

    @PostMapping("/dashboard/{uuid}/collect")
    @ResponseStatus(HttpStatus.CREATED)
    public BinRepository.CollectionRecord collectDashboardBin(@PathVariable("uuid") String uuid,
            Principal principal) {
        return dashboard.collect(uuid, principal.getName());
    }

    @GetMapping("/dashboard/{uuid}/history")
    public List<BinRepository.DailyReading> getHistory(@PathVariable("uuid") String uuid,
            @RequestParam(value="days", defaultValue="30") int days, Principal principal) {
        return dashboard.history(uuid, days, principal.getName());
    }

    @GetMapping("/dashboard/{uuid}/collections")
    public List<BinRepository.CollectionRecord> getCollectionHistory(@PathVariable("uuid") String uuid,
            @RequestParam(value="days", defaultValue="30") int days, Principal principal) {
        return dashboard.collectionHistory(uuid, days, principal.getName());
    }

    public record DashboardAddRequest(String name, String description, Double lat,
            Double lon, String sensorUuid, String zone) {}
    public record DashboardEditRequest(String name, String description, String sensorUuid) {}
    public record ZoneRequest(String zone) {}

    // =========================
    // BIN RETRIEVAL
    // =========================

    @GetMapping
    public List<Bin> getAllBins() {
        return binService.getAllBins();
    }

    @GetMapping("/{uuid}")
    public Bin getBinById(@PathVariable("uuid") String uuid) {
        return binService.getBinById(uuid)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Bin not found"));
    }

    // =========================
    // BIN MANAGEMENT
    // =========================

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Bin addBin(@RequestBody Bin bin) {
        return binService.addBin(bin);
    }

    // Replace bin metadata. Sensor readings and active status are unchanged.
    @PutMapping("/{uuid}")
    public Bin updateBin(
            @PathVariable("uuid") String uuid,
            @RequestBody BinUpdateRequest request) {

        Bin existing = getBinById(uuid);
        validateCoordinates(request.lat(), request.lon());
        Bin updatedBin = new Bin(uuid, request.name(),
                request.description(), request.lat(), request.lon());
        updatedBin.setZone(request.zone() == null ? existing.getZone() : request.zone());
        updatedBin.setSensorUuid(request.sensorUuid());

        return binService.updateBin(uuid, updatedBin);
    }

    @PatchMapping("/{uuid}/active")
    public Bin setBinActive(
            @PathVariable("uuid") String uuid,
            @RequestBody ActiveRequest request) {

        getBinById(uuid);
        if (request.active() == null) {
            throw new IllegalArgumentException("Active status is required");
        }
        return binService.setBinActive(uuid, request.active());
    }

    @PatchMapping("/{uuid}/location")
    public Bin relocateBin(
            @PathVariable("uuid") String uuid,
            @RequestBody LocationRequest request) {

        Bin existing = getBinById(uuid);
        validateCoordinates(request.lat(), request.lon());
        Bin updatedBin = new Bin(uuid, existing.getName(),
                request.description(), request.lat(), request.lon());
        return binService.relocateBin(uuid, updatedBin.getDescription(),
                updatedBin.getLat(), updatedBin.getLon());
    }

    // =========================
    // SENSOR MANAGEMENT
    // =========================

    @PostMapping("/{uuid}/readings")
    public Bin updateSensorReading(
            @PathVariable("uuid") String uuid,
            @RequestBody SensorReadingRequest request) {

        getBinById(uuid);
        if (request.battery() == null) {
            throw new IllegalArgumentException("Battery level is required");
        }
        return binService.updateSensorReading(uuid, request.waste(),
                request.battery(), request.readingTime());
    }

    @PatchMapping("/{uuid}/battery")
    public Bin replaceBattery(@PathVariable("uuid") String uuid) {
        getBinById(uuid);
        return binService.replaceBattery(uuid);
    }

    // TODO: Complete testSensor in BinService
    @PostMapping("/{uuid}/sensor-test")
    public Bin testSensor(@PathVariable("uuid") String uuid) {
        getBinById(uuid);
        return binService.testSensor(uuid);
    }

    // =========================
    // BIN STATUS AND MONITORING
    // =========================

    @GetMapping("/{uuid}/status")
    public Map<String, String> getBinStatus(@PathVariable("uuid") String uuid) {
        getBinById(uuid);
        return Map.of("status", binService.getBinStatus(uuid));
    }

    @GetMapping("/collection")
    public List<Bin> getBinsNeedingCollection() {
        return binService.getBinsNeedingCollection();
    }

    @GetMapping("/low-battery")
    public List<Bin> getLowBatteryBins() {
        return binService.getLowBatteryBins();
    }

    @GetMapping("/missed-readings")
    public List<Bin> getMissedReadingBins() {
        return binService.getMissedReadingBins();
    }

    // =========================
    // ANALYTICS AND PREDICTIONS
    // =========================

    @GetMapping("/average-fill")
    public Map<String, Double> getAverageFill(
            @RequestParam("wasteType") String wasteType) {
        return Map.of("averageFill", binService.getAverageFill(wasteType));
    }

    @GetMapping("/{uuid}/prediction")
    public PredictionResponse getPredictedHoursUntilFull(
            @PathVariable("uuid") String uuid) {
        getBinById(uuid);
        double hours = binService.getPredictedHoursUntilFull(uuid);
        return new PredictionResponse(Double.isFinite(hours) ? hours : null);
    }

    // =========================
    // REQUEST AND RESPONSE OBJECTS
    // =========================

    public record ActiveRequest(Boolean active) {}

    public record LocationRequest(String description, Double lat, Double lon) {}

    // PUT includes full metadata; null sensorUuid clears the sensor assignment.
    public record BinUpdateRequest(String name, String description,
                                   Double lat, Double lon, String zone,
                                   String sensorUuid) {}

    public record SensorReadingRequest(Bin.Waste waste, Integer battery,
                                       Instant readingTime) {}

    public record PredictionResponse(Double hoursUntilFull) {}

    // =========================
    // HELPER FUNCTIONS
    // =========================

    private void validateCoordinates(Double lat, Double lon) {
        if (lat == null || lon == null) {
            throw new IllegalArgumentException("Latitude and longitude are required");
        }
    }

    // =========================
    // ERROR HANDLING
    // =========================

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleInvalidRequest(
            IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(UnsupportedOperationException.class)
    public ResponseEntity<Map<String, String>> handleUnsupported(
            UnsupportedOperationException e) {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED)
                .body(Map.of("error", e.getMessage()));
    }
}
