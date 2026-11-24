package com.csc131.binbackend.bins;

import com.csc131.binbackend.users.UserRepository;
import java.util.List;
import java.util.TreeSet;
import java.util.ArrayList;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.function.Predicate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class DashboardAccessService {
    private final BinRepository bins;
    private final BinService service;
    private final UserRepository users;

    public DashboardAccessService(BinRepository bins, BinService service, UserRepository users) {
        this.bins = bins;
        this.service = service;
        this.users = users;
    }

    // The same user-row lock is used by account and permission updates.
    private Access access(String email) {
        UserRepository.LoginAccount account = users.lockLoginAccount(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account unavailable"));
        if ("administrator".equals(account.userType())) return new Access(email, true, null);
        if (!"employee".equals(account.userType())) throw forbidden();
        return new Access(email, false, users.getEmployeeAccess(email).orElseThrow(this::forbidden));
    }

    private record Access(String email, boolean admin, UserRepository.EmployeeAccess permissions) {
        boolean sees(String zone) { return admin || permissions.zones().contains(zone); }
        boolean allows(Predicate<UserRepository.EmployeeAccess> check) {
            return admin || check.test(permissions);
        }
    }

    private ResponseStatusException forbidden() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, "Permission or zone access denied");
    }

    private ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Bin not found");
    }

    private void require(Access access, Predicate<UserRepository.EmployeeAccess> permission) {
        if (!access.allows(permission)) throw forbidden();
    }

    private void requirePage(Access a, String... pages) {
        if (!a.admin() && java.util.Arrays.stream(pages).noneMatch(a.permissions().pages()::contains)) throw forbidden();
    }

    public void requireAnalytics(String email) { requirePage(access(email), "analytics"); }
    public void requirePriority(String email) { requirePage(access(email), "overview", "map", "tasks", "analytics"); }
    public void requireRoute(String email) { requirePage(access(email), "map", "tasks", "analytics"); }

    public List<BinService.DashboardBin> analyticsBins(String email) {
        Access a = access(email);
        requirePage(a, "analytics");
        return visibleBins(a);
    }

    private BinRepository.BinInventory visibleBin(String uuid, Access access, boolean lock) {
        BinRepository.BinInventory bin = (lock ? bins.lockBin(uuid) : bins.getBinByUuid(uuid))
                .orElseThrow(this::missing);
        // Hide existence of out-of-zone bins.
        if (!access.sees(bin.zone())) throw missing();
        return bin;
    }

    private List<BinService.DashboardBin> visibleBins(Access access) {
        return bins.getAllBins().stream().filter(b -> access.sees(b.zone()))
                .map(service::toDashboardBin).toList();
    }

    public List<BinService.DashboardBin> list(String email) {
        Access a = access(email);
        requirePage(a, "overview", "map", "bins", "analytics", "tasks");
        return visibleBins(a);
    }

    public BinService.DashboardBin get(String uuid, String email) {
        Access a = access(email);
        requirePage(a, "overview", "map", "bins", "analytics", "tasks");
        return service.toDashboardBin(visibleBin(uuid, a, false));
    }

    public BinService.DashboardBin add(Bin bin, String zone, String email) {
        Access a = access(email);
        requirePage(a, "bins");
        require(a, UserRepository.EmployeeAccess::canAdd);
        String target = zone == null ? "unmanaged" : zone;
        if (!List.of("Zone 1", "Zone 2", "unmanaged").contains(target)) {
            throw new IllegalArgumentException("Invalid zone");
        }
        if (!a.sees(target)) throw forbidden();
        BinService.DashboardBin created = service.addDatabaseBin(bin);
        return "unmanaged".equals(target) ? created : service.assignDatabaseBinZone(created.uuid(), target);
    }

    public BinService.DashboardBin edit(String uuid, String name, String description, String sensorUuid, String email) {
        Access a = access(email);
        requirePage(a, "bins");
        require(a, UserRepository.EmployeeAccess::canEdit);
        visibleBin(uuid, a, true);
        return service.updateDatabaseBin(uuid, name, description, sensorUuid);
    }

    public BinService.DashboardBin setActive(String uuid, boolean active, String email) {
        Access a = access(email);
        requirePage(a, "bins");
        require(a, UserRepository.EmployeeAccess::canDeactivate);
        visibleBin(uuid, a, true);
        return service.setDatabaseBinActive(uuid, active);
    }

    public BinService.DashboardBin relocate(String uuid, String description, double lat, double lon, String email) {
        Access a = access(email);
        requirePage(a, "bins");
        require(a, UserRepository.EmployeeAccess::canRelocate);
        visibleBin(uuid, a, true);
        return service.relocateDatabaseBin(uuid, description, lat, lon);
    }

    public BinService.DashboardBin assignZone(String uuid, String zone, String email) {
        Access a = access(email);
        if (!a.admin()) throw forbidden();
        visibleBin(uuid, a, true);
        return service.assignDatabaseBinZone(uuid, zone);
    }

    public BinService.DashboardBin resetBattery(String uuid, String email) {
        Access a = access(email);
        requirePage(a, "bins");
        require(a, UserRepository.EmployeeAccess::canEdit);
        if (!visibleBin(uuid, a, true).active()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Bin is inactive");
        }
        return service.resetDatabaseBattery(uuid);
    }

    public void delete(String uuid, String email) {
        Access a = access(email);
        requirePage(a, "bins");
        require(a, UserRepository.EmployeeAccess::canDelete);
        visibleBin(uuid, a, true);
        if (!service.deleteDatabaseBin(uuid)) throw missing();
    }

    public BinRepository.CollectionRecord collect(String uuid, String email) {
        Access a = access(email);
        requirePage(a, "map", "tasks");
        require(a, UserRepository.EmployeeAccess::canCollect);
        if (!visibleBin(uuid, a, true).active()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Bin is inactive");
        }
        return service.collectDatabaseBin(uuid, email);
    }

    // All or nothing. Lock in UUID order to avoid conflicting group operations.
    public List<BinRepository.CollectionRecord> collectGroup(List<String> uuids, String email) {
        Access a = access(email);
        requirePage(a, "tasks", "map");
        require(a, UserRepository.EmployeeAccess::canCollect);
        if (uuids == null || uuids.isEmpty() || uuids.size() > 250 ||
                uuids.stream().anyMatch(u -> u == null || !u.matches("[0-9a-f]{32}"))) {
            throw new IllegalArgumentException("Select between 1 and 250 valid bins");
        }
        TreeSet<String> ordered = new TreeSet<>(uuids);
        for (String uuid : ordered) {
            if (!visibleBin(uuid, a, true).active()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "A selected bin is inactive");
            }
        }
        List<BinRepository.CollectionRecord> result = new ArrayList<>();
        for (String uuid : ordered) result.add(service.collectDatabaseBin(uuid, email));
        return List.copyOf(result);
    }

    public List<BinRepository.AlertRecord> alerts(String email) {
        Access a = access(email);
        requirePage(a, "alerts");
        return bins.getOpenAlerts(a.email(), a.admin());
    }

    public void acknowledge(long id, String email) {
        Access a = access(email);
        if (!a.admin()) throw forbidden();
        if (bins.acknowledgeAlert(id, email) != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Alert is unavailable or already acknowledged");
        }
    }

    public void resolve(long id, String email) {
        Access a = access(email);
        if (!a.admin()) throw forbidden();
        if (bins.resolveAlert(id, email) != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Alert is unavailable or already resolved");
        }
    }

    private int validDays(int days) {
        if (days < 1 || days > 365) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Days must be between 1 and 365");
        }
        return days;
    }

    public List<BinRepository.DailyReading> history(String uuid, int days, String email) {
        Access a = access(email);
        requirePage(a, "analytics");
        visibleBin(uuid, a, false);
        return bins.getDailyReadings(uuid, validDays(days));
    }

    public List<BinRepository.CollectionRecord> collectionHistory(String uuid, int days, String email) {
        Access a = access(email);
        requirePage(a, "analytics");
        visibleBin(uuid, a, false);
        return bins.getBinCollections(uuid, validDays(days));
    }

    public List<BinRepository.DailyCollections> dailyCollections(int days, String email) {
        Access a = access(email);
        requirePage(a, "analytics");
        return bins.getDailyCollections(email, a.admin(), validDays(days));
    }

    public Summary summary(String email) {
        Access a = access(email);
        requirePage(a, "overview", "analytics");
        List<BinService.DashboardBin> visible = visibleBins(a);
        Map<String, Counts> zones = new LinkedHashMap<>();
        for (String zone : List.of("Zone 1", "Zone 2", "unmanaged")) {
            List<BinService.DashboardBin> group = visible.stream().filter(b -> zone.equals(b.zone())).toList();
            if (!group.isEmpty()) zones.put(zone, counts(group));
        }
        return new Summary(counts(visible), zones);
    }

    private Counts counts(List<BinService.DashboardBin> list) {
        return new Counts(list.size(), count(list,"EMPTY"), count(list,"PARTIALLY_FULL"),
                count(list,"NEAR_FULL"), count(list,"FULL"), count(list,"INACTIVE"), count(list,"NO_READING"),
                list.stream().filter(b -> b.active() && b.battery() != null && b.battery() <= 20).count(),
                list.stream().filter(b -> b.active() && b.highestFill() != null)
                    .mapToDouble(BinService.DashboardBin::highestFill).average().stream().boxed().findFirst().orElse(null));
    }

    private long count(List<BinService.DashboardBin> list, String status) {
        return list.stream().filter(b -> status.equals(b.status())).count();
    }

    public record Counts(long total, long empty, long partiallyFull, long nearFull, long full,
            long inactive, long noReading, long lowBattery, Double averageHighestFill) {}
    public record Summary(Counts overall, Map<String, Counts> zones) {}
}
