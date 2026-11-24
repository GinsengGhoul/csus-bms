function toggleMenu() {
    document.getElementById("sidebar").classList.toggle("open");
}
function showPage(pageId) {
    if (!canPage(pageId)) return;
    if (pageId !== "mapPage") clearMapBinFocus();
    document.getElementById("noAccessPage")?.classList.add("hidden");
    document.querySelectorAll(".page").forEach(page => page.classList.add("hidden"));
    const target = document.getElementById(pageId);
    if (target) target.classList.remove("hidden");

    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.toggle("active", link.dataset.page === pageId);
    });

    // The map gets the entire viewport; navigation floats above it.
    document.body.classList.toggle("map-mode", pageId === "mapPage");

    document.getElementById("sidebar").classList.remove("open");

    if (pageId === "mapPage") {
        if (!mapInitialized) { if (typeof maplibregl === "undefined") { showToast("Map library unavailable. Check internet access."); return; } initializeMap(); }
        setTimeout(() => map && map.resize(), 100);
    }
    if (pageId === "binsPage") renderBinsPage();
    if (pageId === "tasksPage") renderTasks();
    if (pageId !== "mapPage" && mapSelectMode) { endMapSelect(); updateTaskControls(); }
    if (pageId !== "mapPage" && zoneDraft) cancelZoneEditing();
    if (pageId === "analyticsPage") { renderAnalytics(); loadHistory(); }
    if (pageId === "alertsPage") renderAlerts();
    if (pageId === "permissionsPage") loadUsers();
}
function renderZoneStatusDetails(status, active) {
    const target = document.getElementById(`${status}ZoneBreakdown`);
    if (!target) return;
    const group = new Map();
    active.filter(bin => getWasteStatus(bin) === status).forEach(bin => {
        const zoneName = formatBinZone(bin);
        group.set(zoneName, (group.get(zoneName) || 0) + 1);
    });
    const entries = [...group].sort((a,b) => b[1] - a[1]);
    target.innerHTML = entries.length ? entries.map(([name,count]) => `
        <span class="zone-status-item" title="${escapeHtml(name)}: ${count} bin(s)"><span>${escapeHtml(name)}</span><strong>${count}</strong></span>`).join("")
        : `<span class="zone-status-empty">No bins in this status</span>`;
}
function renderZoneControls() {
    const scopedZones = allowedZones();
    const adminList = document.getElementById("zoneAdminList");
    if (adminList && isAdmin()) {
        adminList.innerHTML = zones.length ? zones.map(zone => `
            <div class="zone-admin-item">
                <span class="zone-color-dot" style="background:${zone.color}"></span>
                <span class="zone-admin-item-label"><strong>${escapeHtml(zone.name)}</strong><small>${zone.binIds.length} bins</small></span>
                <button class="action-button" type="button" onclick="startEditZone('${zone.id}')">Edit</button>
                <button class="action-button danger" type="button" onclick="deleteZone('${zone.id}')">Clear bins</button>
            </div>`).join("") : `<p class="zone-empty-note">No zones available.</p>`;
    }
    const zoneFilters = document.getElementById("mapZoneFilterSection");
    if (zoneFilters) zoneFilters.classList.toggle("hidden", !scopedZones.length);
    const choices = document.getElementById("mapZoneChoices");
    if (choices) {
        choices.innerHTML = scopedZones.map(zone => `
            <label><input type="checkbox" data-zone-key="${zoneKey(zone)}" ${zoneVisibilityAll || visibleZoneKeys.has(zoneKey(zone)) ? "checked" : ""} onchange="toggleZoneVisibility(this.dataset.zoneKey,this.checked)">
            <i class="legend-dot" style="background:${zone.color}"></i><span>${escapeHtml(zone.name)} <small>(${zone.binIds.length})</small></span></label>`).join("") + (isAdmin() ? `
            <label><input type="checkbox" data-zone-key="unassigned" ${zoneVisibilityAll || visibleZoneKeys.has("unassigned") ? "checked" : ""} onchange="toggleZoneVisibility('unassigned',this.checked)">
            <i class="legend-dot unassigned-dot"></i><span>Unassigned <small>(${visibleBins().filter(bin => !getBinZone(bin.bin)).length})</small></span></label>` : "");
    }
    const all = document.getElementById("showAllZones");
    if (all) all.checked = zoneVisibilityAll;
    const filter = document.getElementById("binZoneFilter");
    if (filter) {
        const previous = filter.value;
        filter.classList.toggle("hidden", !scopedZones.length);
        filter.innerHTML = `<option value="all">All bins</option>` + scopedZones.map(zone => `<option value="${zoneKey(zone)}">${escapeHtml(zone.name)}</option>`).join("") + (isAdmin() ? `<option value="unassigned">Unassigned bins</option>` : "");
        filter.value = [...filter.options].some(option => option.value === previous) ? previous : "all";
    }
    if (document.getElementById("binsTableBody")) renderBinsPage();
    refreshMapData();
}
function toggleAllZoneVisibility(checked) {
    zoneVisibilityAll = checked;
    visibleZoneKeys = checked ? new Set() : new Set();
    renderZoneControls();
}
function toggleZoneVisibility(key, checked) {
    if (zoneVisibilityAll) {
        visibleZoneKeys = new Set([...allowedZones().map(zoneKey), ...(isAdmin() ? ["unassigned"] : [])]);
        zoneVisibilityAll = false;
    }
    if (checked) visibleZoneKeys.add(key);
    else visibleZoneKeys.delete(key);
    const keys = [...allowedZones().map(zoneKey), ...(isAdmin() ? ["unassigned"] : [])];
    if (keys.every(k => visibleZoneKeys.has(k))) {
        zoneVisibilityAll = true;
        visibleZoneKeys.clear();
    }
    renderZoneControls();
}
function binMatchesZoneVisibility(bin) {
    if (!zones.length || zoneVisibilityAll) return true;
    const zone = getBinZone(bin.bin);
    return visibleZoneKeys.has(zone ? zoneKey(zone) : "unassigned");
}
function toggleZoneAdminMenu() {
    if (!isAdmin() || zoneDraft) return;
    const menu = document.getElementById("zoneAdminMenu");
    menu.classList.toggle("hidden");
    document.getElementById("zoneAdminToggle").setAttribute("aria-expanded", String(!menu.classList.contains("hidden")));
}
function beginZoneEditing(zone) {
    if (!isAdmin() || zone === undefined) return;
    clearMapBinFocus();
    if(mapSelectMode)endMapSelect();
    zoneDraft = { id: zone?.id || null, selected: new Set(zone?.binIds || []) };
    document.getElementById("zoneAdminMenu").classList.add("hidden");
    document.getElementById("zoneAdminToggle").setAttribute("aria-expanded", "false");
    document.getElementById("zoneAdminToggle").disabled = true;
    document.getElementById("zoneEditorTitle").textContent = zone ? `Editing ${zone.name}` : "Create Zone";
    document.getElementById("zoneEditor").classList.remove("hidden");
    document.getElementById("filterMenu").classList.add("collapsed");
    if (activePopup) { activePopup.remove(); activePopup = null; }
    syncMapSelectionInput();
    updateZoneEditorUI();
    refreshMapData();
}
function updateZoneEditorUI() {
    const count = zoneDraft?.selected.size || 0;
    const selected = zoneDraft ? [...zoneDraft.selected] : [];
    const moving = selected.filter(id => {
        const other = getBinZone(id);
        return other && other.id !== zoneDraft.id;
    }).length;
    document.getElementById("zoneSelectedCount").textContent = `${count} bin${count === 1 ? "" : "s"} selected${moving ? ` · ${moving} currently in other zones` : ""}`;
    document.getElementById("zoneCompleteButton").disabled = !zoneDraft;
}
function toggleDraftBin(binNumber) {
    if (!zoneDraft) return;
    if (zoneDraft.selected.has(binNumber)) zoneDraft.selected.delete(binNumber);
    else zoneDraft.selected.add(binNumber);
    updateZoneEditorUI();
    refreshMapData();
}
function addDraftBinsFromRectangle(start, end) {
    if (!zoneDraft || !map) return;
    const xmin = Math.min(start.x, end.x), xmax = Math.max(start.x, end.x);
    const ymin = Math.min(start.y, end.y), ymax = Math.max(start.y, end.y);
    bins.forEach(bin => {
        const point = map.project([bin.lon, bin.lat]);
        if (point.x >= xmin && point.x <= xmax && point.y >= ymin && point.y <= ymax) zoneDraft.selected.add(bin.bin);
    });
    updateZoneEditorUI();
    refreshMapData();
}
function cancelZoneEditing() {
    zoneDraft = null;
    document.getElementById("zoneEditor").classList.add("hidden");
    document.getElementById("zoneSelectionRectangle").classList.add("hidden");
    document.getElementById("zoneAdminToggle").disabled = false;
    syncMapSelectionInput();
    refreshMapData();
}
function buildBinGeoJSON() {
    // A table-to-map jump reveals only its target, without changing existing filters.
    const focus = getFocusedMapBin();
    const candidates = zoneDraft && isAdmin() ? bins : activeBins();
    const shown = focus && !candidates.some(b => b.uuid === focus.uuid) ? [...candidates, focus] : candidates;
    const features = shown
        .filter(bin => zoneDraft || bin.uuid === focus?.uuid || binMatchesZoneVisibility(bin))
        // Low-battery mode overrides only fullness; zone filtering still applies.
        .filter(bin => zoneDraft || bin.uuid === focus?.uuid || (lowBatteryOnly
            ? isLowBattery(bin)
            : mapFilterState[getWasteStatus(bin)]))
        .map(bin => {
            const zone = getBinZone(bin.bin);
            return ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [bin.lon, bin.lat] },
            properties: {
                bin: bin.bin,
                status: getWasteStatus(bin),
                color: bin.active ? statusColor(getWasteStatus(bin)) : "#94a3b8",
                strokeColor: (!zoneDraft && taskSelected.has(bin.uuid)) ? "#fde68a" : isLowBattery(bin) && bin.active ? "#2563eb" : "#0f172a",
                strokeWidth: (!zoneDraft && taskSelected.has(bin.uuid)) ? 5 : isLowBattery(bin) && bin.active ? 4 : 2,
                zoneColor: zone?.color || "#64748b",
                ringOpacity: zones.length ? (zone ? 0.95 : 0.35) : 0,
                selected: !!zoneDraft?.selected.has(bin.bin) || (!zoneDraft && taskSelected.has(bin.uuid))
            }
        });
        });
    return { type: "FeatureCollection", features };
}
function hideBaseMapWasteIcons(target) {
    const wasteTypes = ["waste_basket", "waste_disposal", "waste_dump_site", "recycling", "waste", "trash", "trash_can"];
    for (const layer of target.getStyle()?.layers || []) {
        if (layer.type !== "symbol" || layer["source-layer"] !== "poi") continue;
        const exclude = ["all", ...["class", "subclass", "amenity"].map(key => ["!", ["in", ["coalesce", ["get", key], ""], ["literal", wasteTypes]]])];
        target.setFilter(layer.id, layer.filter ? ["all", layer.filter, exclude] : exclude);
    }
}
function initializeMap() {
    map = new maplibregl.Map({
        container: "map",
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [-121.4250, 38.5613],
        zoom: 16,
        maxZoom: 20
    });
    map.addControl(new maplibregl.NavigationControl(), "bottom-right");
    map.addControl(new maplibregl.FullscreenControl(), "bottom-right");
    map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true, showUserHeading: true }), "bottom-right");

    map.on("load", () => {
        hideBaseMapWasteIcons(map);
        map.addSource("task-route", {type:"geojson",data:taskRouteGeoJSON()});
        map.addLayer({id:"task-route-casing",type:"line",source:"task-route",filter:["==",["get","kind"],"network"],layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#ffffff","line-width":8,"line-opacity":0.9}});
        map.addLayer({id:"task-route-line",type:"line",source:"task-route",filter:["==",["get","kind"],"network"],layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#0284c7","line-width":5,"line-opacity":0.95}});
        map.addLayer({id:"task-route-connector",type:"line",source:"task-route",filter:["==",["get","kind"],"connector"],paint:{"line-color":"#64748b","line-width":3,"line-dasharray":[1,2]}});
        map.addSource("bins", { type: "geojson", data: buildBinGeoJSON() });
        map.addLayer({
            id: "zone-selected-ring", type: "circle", source: "bins",
            paint: {
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 12, 17, 19, 20, 22],
                "circle-color": "#fde68a",
                "circle-opacity": ["case", ["get", "selected"], 0.95, 0]
            }
        });
        map.addLayer({
            id: "zone-membership-ring", type: "circle", source: "bins",
            paint: {
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 9, 17, 14, 20, 17],
                "circle-color": ["get", "zoneColor"],
                "circle-opacity": ["get", "ringOpacity"]
            }
        });
        map.addLayer({
            id: "bin-points", type: "circle", source: "bins",
            paint: {
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 5, 17, 8, 20, 11],
                "circle-color": ["get", "color"],
                "circle-stroke-width": ["get", "strokeWidth"],
                "circle-stroke-color": ["get", "strokeColor"],
                "circle-opacity": 0.95
            }
        });
        map.addLayer({id:"task-route-stop",type:"circle",source:"task-route",filter:["==",["geometry-type"],"Point"],paint:{"circle-radius":12,"circle-color":["case",["get","unreachable"],"#64748b","#0369a1"],"circle-stroke-color":["case",["get","selected"],"#fde68a","#ffffff"],"circle-stroke-width":["case",["get","selected"],5,2]}});
        map.addLayer({id:"task-route-number",type:"symbol",source:"task-route",filter:["==",["geometry-type"],"Point"],layout:{"text-field":["get","number"],"text-size":12,"text-font":["Noto Sans Regular"],"text-allow-overlap":true,"text-ignore-placement":true},paint:{"text-color":"#ffffff","text-halo-color":"#0f172a","text-halo-width":0.7}});
        map.on("click","task-route-stop",event=>{const b=activeBins().find(b=>b.uuid===event.features?.[0]?.properties?.uuid);if(!b||Date.now()<suppressMapClickUntil||zoneDraft)return;if(mapSelectMode){toggleTask(b.uuid);return;}if(activePopup)activePopup.remove();activePopup=new maplibregl.Popup({offset:14,maxWidth:"330px"}).setLngLat([b.lon,b.lat]).setHTML(createPopup(b)).addTo(map);});
        updateLocationMarker();
        map.on("mouseenter", "bin-points", () => map.getCanvas().style.cursor = zoneDraft || mapSelectMode ? "crosshair" : "pointer");
        map.on("mouseleave", "bin-points", () => map.getCanvas().style.cursor = zoneDraft || mapSelectMode ? "crosshair" : "");
        installMapSelectionInput(map);
        map.on("click", "bin-points", event => {
            const feature = event.features?.[0];
            if (!feature || (!zoneDraft && map.queryRenderedFeatures(event.point,{layers:["task-route-stop"]}).length)) return;
            const bin = bins.find(item => item.bin === Number(feature.properties.bin));
            if (!canSeeBin(bin) || Date.now() < suppressMapClickUntil) return;
            if (zoneDraft) { toggleDraftBin(bin.bin); return; }
            if (mapSelectMode && canAction("collect")) { toggleTask(bin.uuid); return; }
            if (activePopup) activePopup.remove();
            activePopup = new maplibregl.Popup({ offset: 12, maxWidth: "330px" })
                .setLngLat(feature.geometry.coordinates)
                .setHTML(createPopup(bin))
                .addTo(map);
        });
        const bounds = new maplibregl.LngLatBounds();
        activeBins().forEach(bin => bounds.extend([bin.lon, bin.lat]));
        if (getFocusedMapBin()) finishMapBinFocus();
        else if(routeIds.length)fitTaskRoute(); else if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 17, duration: 0 });
    });
    mapInitialized = true;
}
function toggleLowBatteryOnly() {
    lowBatteryOnly = document.getElementById("lowBatteryOnly").checked;

    // Preserve the user's fullness selections, but visually disable them while
    // low-battery-only mode is active because battery mode overrides them.
    document.querySelectorAll(".fullness-filter input").forEach(input => {
        input.disabled = lowBatteryOnly;
    });
    document.querySelectorAll(".fullness-filter").forEach(label => {
        label.classList.toggle("filter-disabled", lowBatteryOnly);
    });

    refreshMapData();
}
function refreshMapData() {
    if (!map) return;
    const routeSource=map.getSource("task-route"); if(routeSource)routeSource.setData(taskRouteGeoJSON());
    scheduleRouteRefresh();
    const source = map.getSource("bins");
    if (source) source.setData(buildBinGeoJSON());
}
function getFocusedMapBin() {
    if (!focusedMapBinUuid || zoneDraft || !canPage("mapPage") || !document.body.classList.contains("map-mode")) return null;
    return visibleBins().find(b => b.uuid === focusedMapBinUuid && Number.isFinite(b.lat) && Number.isFinite(b.lon)) || null;
}
function clearMapBinFocus() {
    if (!focusedMapBinUuid) return;
    focusedMapBinUuid = null;
    if (activePopup) { activePopup.remove(); activePopup = null; }
    refreshMapData();
}
function finishMapBinFocus() {
    const bin = getFocusedMapBin();
    if (!bin || !map || !map.getSource("bins")) return;
    map.resize();
    refreshMapData();
    if (activePopup) activePopup.remove();
    const center = [bin.lon, bin.lat];
    map.easeTo({ center, zoom: 19, duration: 450 });
    activePopup = new maplibregl.Popup({ offset: 12, maxWidth: "330px" })
        .setLngLat(center).setHTML(createPopup(bin)).addTo(map);
}
function goToBinPin(id) {
    if (!canPage("binsPage") || !canPage("mapPage")) return;
    const bin = visibleBins().find(b => b.bin === id);
    if (!bin || !Number.isFinite(bin.lat) || !Number.isFinite(bin.lon)) {
        showToast("This bin does not have a valid map location.");
        return;
    }
    if (typeof maplibregl === "undefined") { showToast("Map library unavailable. Check internet access."); return; }
    if (zoneDraft) cancelZoneEditing();
    if (mapSelectMode) { endMapSelect(); updateTaskControls(); }
    focusedMapBinUuid = bin.uuid;
    const version = sessionVersion;
    showPage("mapPage");
    // First visit is handled by the map load callback; an existing map just needs a resize.
    if (map?.getSource("bins")) {
        setTimeout(() => {
            if (sessionVersion === version && focusedMapBinUuid === bin.uuid) finishMapBinFocus();
        }, 120);
    }
}
function renderBinsPage() {
    const search = (document.getElementById("binSearch")?.value || "").trim().toLowerCase();
    const filter = document.getElementById("binStatusFilter")?.value || "all";
    const zoneFilter = document.getElementById("binZoneFilter")?.value || "all";
    let list = visibleBins().filter(bin => bin.name.toLowerCase().includes(search) || bin.uuid.includes(search) || bin.description.toLowerCase().includes(search));
    list = list.filter(bin => zoneFilter === "all" || (zoneFilter === "unassigned"
        ? !getBinZone(bin.bin)
        : zoneKey(getBinZone(bin.bin) || {id:""}) === zoneFilter));
    list = list.filter(bin => {
        if (filter === "all") return true;
        if (filter === "inactive") return !bin.active;
        if (!bin.active) return false;
        if (filter === "service") return needsCollection(bin);
        return getWasteStatus(bin) === filter;
    });
    document.getElementById("binResultsCount").textContent = `${list.length} bin${list.length === 1 ? "" : "s"}`;
    document.getElementById("binsTableBody").innerHTML = list.map(bin => {
        const status = bin.active ? getWasteStatus(bin) : "inactive";
        return `<tr>
            <td><strong>${escapeHtml(bin.name)}</strong></td><td>${escapeHtml(bin.description)}</td>
            <td><span class="zone-table-label">${getBinZone(bin.bin) ? `<i class="zone-color-dot" style="background:${getBinZone(bin.bin).color}"></i>${escapeHtml(getBinZone(bin.bin).name)}` : "Unassigned"}</span></td>
            <td><span class="status-pill ${status}">${statusLabel(status)}</span></td>
            <td>${pct(bin.battery)}${isLowBattery(bin) ? " · Low" : ""}</td>
            <td>${formatReading(bin)}</td>
            <td class="audit-cell"><strong>${escapeHtml(bin.lastAction || "Sensor update")}</strong>${bin.lastModifiedAt ? `${formatAuditTime(bin)}` : "—"}</td>
            <td>${bin.active ? "Active" : "Inactive"}</td>
            <td>
                ${canAction("edit") ? `<button class="action-button" onclick="openEditBin(${bin.bin})">Edit</button>` : ""}
                ${canPage("mapPage") ? `<button type="button" class="action-button" title="Show ${escapeHtml(bin.name)} on the map" onclick="goToBinPin(${bin.bin})">Go to pin</button>` : ""}
                ${canAction("relocate") ? `<button class="action-button" onclick="openEditBin(${bin.bin}, true)">Relocate</button>` : ""}
                ${canAction("deactivate") ? `<button class="action-button ${bin.active ? "danger" : ""}" onclick="toggleBinActive(${bin.bin})">${bin.active ? "Deactivate" : "Activate"}</button>` : ""}
                ${canAction("delete") ? `<button class="action-button danger" onclick="deleteBin(${bin.bin})">Delete</button>` : ""}
                ${!canPage("mapPage") && !["add","edit","relocate","deactivate","delete"].some(canAction) ? `<span class="muted-text">View only</span>` : ""}
            </td></tr>`;
    }).join("") || `<tr><td colspan="9">No bins match these filters.</td></tr>`;
}
function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add("hidden"), 2600);
}
function renderOverview() {
    const active = activeBins();
    const counts = { empty: 0, partial: 0, nearly: 0, overflow: 0 };
    active.forEach(bin => { const status=getWasteStatus(bin); if (status in counts) counts[status]++; });

    document.getElementById("emptyCount").textContent = counts.empty;
    document.getElementById("partialCount").textContent = counts.partial;
    document.getElementById("nearlyCount").textContent = counts.nearly;
    document.getElementById("overflowCount").textContent = counts.overflow;
    ["empty", "partial", "nearly", "overflow"].forEach(status => renderZoneStatusDetails(status, active));
    document.getElementById("needsCollectionCount").textContent = active.filter(needsCollection).length;
    document.getElementById("lowBatteryCount").textContent = active.filter(isLowBattery).length;
    document.getElementById("offlineCount").textContent = alerts===null && !priorityLoaded ? "—" : active.filter(hasMissedReading).length;
    document.getElementById("activeBinCount").textContent = `${active.length} active bins · ${active.filter(b => b.status === "NO_READING").length} without readings`;
    document.getElementById("lastUpdated").textContent = `Updated ${new Date().toLocaleTimeString("en-US", {timeZone:"America/Los_Angeles", hour: "numeric", minute: "2-digit", timeZoneName:"short"})}`;

    ["landfill", "recycling", "compost"].forEach(type => {
        const average = calculateAverage(type, active);
        document.getElementById(`${type}Average`).textContent = pct(average);
        document.getElementById(`${type}Bar`).style.width = `${average ?? 0}%`;
    });

    const predictions = [...active]
        .filter(bin => Number.isFinite(predictedHoursUntilFull(bin)))
        .sort((a,b) => predictedHoursUntilFull(a) - predictedHoursUntilFull(b))
        .slice(0, 5);
    document.getElementById("predictionList").innerHTML = predictions.length ? predictions.map(bin => `
        <div class="compact-item">
            <div><strong>${escapeHtml(bin.name)}</strong><small>${escapeHtml(bin.description)}</small></div>
            <div class="compact-item-right"><strong>${predictionText(bin)}</strong><small>${pct(getHighestFill(bin))} full</small></div>
        </div>`).join("") : `<div class="compact-item"><span>No reliable prediction data available.</span></div>`;

    const priority = [...active]
        .filter(needsCollection)
        .sort((a,b) => collectionRank(a)-collectionRank(b) || (getHighestFill(b)??-1)-(getHighestFill(a)??-1) || a.priorityIndex-b.priorityIndex)
        .slice(0, 8);
    document.getElementById("priorityBinsBody").innerHTML = priority.length ? priority.map(bin => `
        <tr>
            <td><strong>${escapeHtml(bin.name)}</strong></td>
            <td>${escapeHtml(bin.description)}</td>
            <td><span class="status-pill ${getWasteStatus(bin)}">${pct(getHighestFill(bin))} · ${statusLabel(getWasteStatus(bin))}</span></td>
            <td>${pct(bin.battery)}${isLowBattery(bin) ? " · Low" : ""}</td>
            <td class="${hasMissedReading(bin) ? "sensor-offline" : "sensor-online"}">${sensorLabel(bin)}</td>
            <td>${predictionText(bin)}</td>
            <td><span class="zone-table-label">${escapeHtml(formatBinZone(bin))}</span></td>
        </tr>`).join("") : `<tr><td colspan="7">No bins currently recommended for collection.</td></tr>`;
}

// Live same-origin API. The server, not the browser, determines permissions.
const $ = id => document.getElementById(id);
const bins = [];
let currentUser = null, csrf = null, sessionVersion = 0, refreshRunning = false, busy = false;
let employeePermissions = {actions:{}, zoneIds:[]};
const actionFields = {collect:'canCollect',add:'canAdd',edit:'canEdit',relocate:'canRelocate',deactivate:'canDeactivate',delete:'canDelete'};
const zoneDefinitions = [{id:'z1',name:'Zone 1',color:'#c084fc'},{id:'z2',name:'Zone 2',color:'#f59e0b'}];
let zones = [], zoneDraft = null, zoneVisibilityAll = true, visibleZoneKeys = new Set(), suppressMapClickUntil = 0;
let map, mapInitialized = false, activePopup = null, lowBatteryOnly = false;
let focusedMapBinUuid = null;
const mapFilterState = {overflow:true,nearly:true,partial:true,empty:true,unknown:true};
let toastTimer, binFormAction='add', alerts = null, priorityLoaded=false, dailyCollections=null, users=[], accessDraft=null, accessEmail=null, accessVersion=0;
let analyticsRange='month', historyVersion=0, historyRows=null;
const ids = new Map(); let nextId=1;
function isAdmin(){return currentUser?.role==='admin';}
const pageFields={overviewPage:'overview',mapPage:'map',binsPage:'bins',analyticsPage:'analytics',alertsPage:'alerts',tasksPage:'tasks'};
const pageLabels={overview:'Overview',map:'Map',bins:'Bins',analytics:'Analytics',alerts:'Alerts',tasks:'Collection Checklist'};
function canPage(page){return !!currentUser && (page==='permissionsPage'?isAdmin():!!pageFields[page]&&(isAdmin()||(employeePermissions.pages||[]).includes(pageFields[page])));}
function canLoadBins(){return ['overviewPage','mapPage','binsPage','analyticsPage','tasksPage'].some(canPage);}
function defaultPage(){return (isAdmin()?['overviewPage','tasksPage','mapPage','binsPage','alertsPage','analyticsPage']:['tasksPage','mapPage','overviewPage','binsPage','alertsPage','analyticsPage']).find(canPage);}
function ensurePage(initial=false){const active=document.querySelector('.page:not(.hidden)');if(!initial&&active&&canPage(active.id))return;const target=defaultPage();if(target){showPage(target);return;}document.querySelectorAll('.page').forEach(p=>p.classList.add('hidden'));$('noAccessPage').classList.remove('hidden');document.body.classList.remove('map-mode');}
function canAction(action){return !!currentUser && (isAdmin()||(employeePermissions.actions[action]===true && (action==='collect'?(canPage('mapPage')||canPage('tasksPage')):canPage('binsPage'))));}
function allowedZones(){return isAdmin()?zones:zones.filter(z=>employeePermissions.zoneIds.includes(z.id));}
function canSeeBin(b){return !!currentUser && !!b && (isAdmin()||allowedZones().some(z=>z.name===b.zone));}
function visibleBins(){return bins.filter(canSeeBin);}
function activeBins(){return visibleBins().filter(b=>b.active);}
function zoneKey(z){return `zone:${z.id}`;}
function getBinZone(id){return zones.find(z=>z.binIds.includes(Number(id)))||null;}
function formatBinZone(b){return getBinZone(b.bin)?.name||'Unassigned';}
function escapeHtml(v){return String(v??'').replace(/[&<>'"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'})[ch]);}
function pct(n){return n==null||!Number.isFinite(n)?'—':`${Math.round(n*10)/10}%`;}
function getHighestFill(b){return b.highestFill;}
function needsCollection(b){return !!b.active && b.highestFill!=null && b.highestFill>=80;}
function collectionRank(b){return b.highestFill>=95?0:b.highestFill>=80?1:2;}
function getWasteStatus(b){return ({EMPTY:'empty',PARTIALLY_FULL:'partial',NEAR_FULL:'nearly',FULL:'overflow',INACTIVE:'inactive',NO_READING:'unknown'})[b.status]||'unknown';}
function statusLabel(s){return ({overflow:'Full / urgent',nearly:'Nearly Full',partial:'Partially Full',empty:'Empty',inactive:'Inactive',unknown:'No reading'})[s]||s;}
function statusColor(s){return ({overflow:'#fb7185',nearly:'#fbbf24',partial:'#38bdf8',empty:'#4ade80'})[s]||'#94a3b8';}
function isLowBattery(b){return b.battery!=null&&b.battery<=20;}
function hasMissedReading(b){return b.priority?.sensorStatus==='STALE'||(alerts||[]).some(a=>a.binUuid===b.uuid&&a.alertType==='missed_reading');}
function sensorLabel(b){if(!b.sensorUuid)return 'No sensor assigned'; if(hasMissedReading(b))return 'Missed reading'; if(!b.lastReading)return 'No reading'; return b.priority?.sensorStatus==='CURRENT'?'On schedule':b.priority?.sensorStatus==='LAST_KNOWN'?'Last known reading':(b.priority?.sensorStatus||'Reading available').replaceAll('_',' ').toLowerCase();}
function calculateAverage(type,list=activeBins()){const vals=list.map(b=>b.waste[type]).filter(Number.isFinite);return vals.length?Math.round(vals.reduce((a,b)=>a+b,0)/vals.length):null;}
function predictedHoursUntilFull(b){return b.highestFill>=95?0:(b.priority?.prediction?.hoursUntilFull??Infinity);}
function predictionText(b){const hours=predictedHoursUntilFull(b);if(!Number.isFinite(hours))return b.priority?.prediction?.state==='AWAITING_READING_AFTER_COLLECTION'?'Awaiting reading':'Unavailable';if(hours<=0)return 'Full now';if(hours<1)return `${Math.max(1,Math.round(hours*60))} min`;if(hours<24)return `~${Math.round(hours)} hr`;return `~${Math.round(hours/24)} d`;}
// Only format timestamps that include a UTC offset. The API supplies these separately.
const pacificFormatter=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
function formatPacific(value){if(!value)return '—';if(typeof value==='string'&&!/(?:Z|[+-]\d{2}:\d{2})$/i.test(value))return 'Time unavailable';const date=new Date(value);return Number.isFinite(date.getTime())?pacificFormatter.format(date):'Time unavailable';}
function formatReading(b){return b.lastReading?escapeHtml(formatPacific(b.lastReadingInstant)):'No reading';}
function formatAuditTime(b){return b.lastUpdate?escapeHtml(formatPacific(b.lastUpdateInstant)):'—';}
function getStatusClass(n){return n==null?'status-blue':n>=95?'status-red':n>=80?'status-yellow':n>0?'status-blue':'status-green';}
function applyAccess(a){employeePermissions={actions:Object.fromEntries(Object.entries(actionFields).map(([k,v])=>[k,!!a[v]])),zoneIds:zoneDefinitions.filter(z=>(a.zones||[]).includes(z.name)).map(z=>z.id),pages:a.pages||[]};}
async function getCsrf(){const r=await fetch('/api/auth/csrf',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Cannot obtain security token (HTTP '+r.status+'). Check API proxy.');csrf=await r.json();return csrf;}
class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
async function api(path,{method='GET',body,form=false,allow401=false,blob=false}={}){
 const headers={Accept:blob?'text/csv':'application/json'};if(!['GET','HEAD'].includes(method)){if(!csrf)await getCsrf();headers[csrf.headerName]=csrf.token;}
 if(body!==undefined)headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json';
 const r=await fetch(path,{method,headers,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(45000),body:body===undefined?undefined:form?new URLSearchParams(body):JSON.stringify(body)});
 if(!r.ok){let msg='HTTP '+r.status;try{const j=await r.json();msg=j.message||j.error||msg;}catch(_){}if(r.status===401&&!allow401&&currentUser)clearSession();throw new ApiError(r.status,r.status===403?'Access denied or security token expired. Refresh and retry.':msg);}
 if(r.status===204)return null;if(blob)return r.blob();const type=r.headers.get('content-type')||'';if(!type.includes('json'))throw Error('Expected JSON from API. Check the reverse proxy for '+path);return r.json();
}
function clearSession(){focusedMapBinUuid=null;resetFieldWorkflow();sessionVersion++;historyVersion++;accessVersion++;currentUser=null;csrf=null;bins.length=0;ids.clear();nextId=1;zones=[];alerts=null;priorityLoaded=false;dailyCollections=null;users=[];accessDraft=null;accessEmail=null;employeePermissions={actions:{},zoneIds:[]};historyRows=null;zoneDraft=null;zoneVisibilityAll=true;visibleZoneKeys.clear();if(activePopup){activePopup.remove();activePopup=null;}['binModal','zoneNameModal','userModal','profileModal','passwordModal','zoneEditor'].forEach(hideModal);document.querySelectorAll('.page').forEach(el=>el.classList.add('hidden'));document.body.classList.remove('map-mode');if(map){map.remove();map=null;mapInitialized=false;}['binsTableBody','priorityBinsBody','predictionList','activeAlertsList','fillHistoryChart','collectionDaily','routeList','usersTable','permissionsList','employeeZonePermissions','employeePicker','pagePermissionsList','taskList','taskCompletedList'].forEach(id=>{if($(id))$(id).replaceChildren();});['userForm','profileForm','emailForm','passwordForm','binForm'].forEach(id=>$(id)?.reset());applyRoleUI();}
function applyRoleUI(){const name=$('currentUserName');name.textContent=currentUser?.displayName||'';name.classList.toggle('hidden',!currentUser?.displayName); $('currentUserEmail').textContent=currentUser?.email||'Not signed in';$('currentUserRole').textContent=!currentUser?'Not signed in':isAdmin()?'Administrator · Full access':'Employee · Assigned zones only';$('loginScreen').classList.toggle('hidden',!!currentUser);document.body.classList.toggle('auth-locked',!currentUser);document.querySelectorAll('.nav-link[data-page]').forEach(el=>el.classList.toggle('hidden',!canPage(el.dataset.page)));$('zoneAdminCard').classList.toggle('hidden',!isAdmin());$('addBinButton').classList.toggle('hidden',!canAction('add'));document.body.classList.toggle('employee-mode',!!currentUser&&!isAdmin());updateTaskControls();$('viewScopeNote').textContent=isAdmin()?'All campus bins · All zones':`Assigned zones: ${allowedZones().map(z=>z.name).join(', ')||'None'}`;}
function adapt(b,rank,index){if(!ids.has(b.uuid))ids.set(b.uuid,nextId++);return {...b,bin:ids.get(b.uuid),name:b.name,description:b.description||'',waste:{landfill:b.fillLeft,recycling:b.fillRight,compost:b.fillCenter},priority:rank||null,priorityIndex:index??Infinity,lastModifiedAt:b.lastUpdate,lastAction:b.lastUpdate?'Sensor update':'No sensor update'};}
function rebuildZones(){zones=zoneDefinitions.map(z=>({...z,binIds:bins.filter(b=>b.zone===z.name).map(b=>b.bin)}));}
async function refreshData({initial=false}={}){if(!currentUser)return;while(refreshRunning){await new Promise(r=>setTimeout(r,100));if(!currentUser)return;}const version=sessionVersion;refreshRunning=true;try{
 const access=await api('/api/auth/access');if(version!==sessionVersion)return;
 const previousZones=employeePermissions.zoneIds.join(',');applyAccess(access);const raw=canLoadBins()?await api('/api/bins/dashboard'):[];if(version!==sessionVersion)return;if(previousZones!==employeePermissions.zoneIds.join(','))$('routeList').replaceChildren();bins.splice(0,bins.length,...raw.map(b=>adapt(b)).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true})));rebuildZones();applyRoleUI();
 const wantPriority=['overviewPage','mapPage','tasksPage','analyticsPage'].some(canPage),wantAlerts=canPage('alertsPage'),wantAnalytics=canPage('analyticsPage');
 const [p,a,c]=await Promise.allSettled([wantPriority?api('/api/analytics/priority'):Promise.resolve([]),wantAlerts?api('/api/alerts'):Promise.resolve([]),wantAnalytics?api('/api/analytics/collections?days=30'):Promise.resolve([])]);if(version!==sessionVersion)return;
 priorityLoaded=p.status==='fulfilled';if(priorityLoaded){const index=new Map(p.value.map((v,i)=>[v.uuid,[v,i]]));bins.forEach(b=>{const pair=index.get(b.uuid);if(pair){b.priority=pair[0];b.priorityIndex=pair[1];}});}
 alerts=a.status==='fulfilled'?a.value:null;dailyCollections=c.status==='fulfilled'?c.value:null;
 renderZoneControls();renderAll();renderBinsPage();refreshMapData();if(activePopup){activePopup.remove();activePopup=null;}
 pruneTasks();renderTasks();refreshMapData();ensurePage(initial);if(canPage('analyticsPage')&&!$('analyticsPage').classList.contains('hidden'))renderAnalytics();
 if((wantPriority&&!priorityLoaded)||(wantAlerts&&alerts===null)||(wantAnalytics&&dailyCollections===null))showToast('Some report data could not be loaded. Unavailable values are shown as —.');
 }catch(e){if(version===sessionVersion){bins.length=0;alerts=null;dailyCollections=null;priorityLoaded=false;rebuildZones();if(currentUser){renderZoneControls();renderAll();refreshMapData();for(const id of ["emptyCount","partialCount","nearlyCount","overflowCount","lowBatteryCount","offlineCount","needsCollectionCount"])$(id).textContent="—";$("lastUpdated").textContent="Data unavailable";$("activeBinCount").textContent="Bin data unavailable";$("binsTableBody").innerHTML='<tr><td colspan="9">Bin data unavailable. Retry or check the backend.</td></tr>';}if(initial)throw e;showToast('Refresh failed: '+e.message);}}finally{refreshRunning=false;}}
async function loadSession(){const me=await api('/api/auth/me',{allow401:true});currentUser={email:me.email,role:me.roles.includes('ROLE_ADMIN')?'admin':'employee'};sessionVersion++;try{const profile=await api('/api/auth/profile');applyProfile(profile);}catch(e){if(!currentUser)throw e;showToast('Profile unavailable: '+e.message);}await refreshData({initial:true});}
function loginError(message){$('loginError').textContent=message;$('loginError').classList.remove('hidden');}
async function handleLogin(e){e.preventDefault();if(busy)return;busy=true;const button=e.target.querySelector('button[type=submit]');button.disabled=true;try{$('loginError').classList.add('hidden');await getCsrf();await api('/api/auth/login',{method:'POST',form:true,body:{email:$('loginEmail').value.trim().toLowerCase(),password:$('loginPassword').value},allow401:true});csrf=null;await loadSession();}catch(err){clearSession();loginError(err.status===401?'Invalid email or password.':'Sign-in failed: '+err.message);}finally{$('loginPassword').value='';button.disabled=false;busy=false;}}
async function logoutUser(){if(busy)return;busy=true;try{await getCsrf();await api('/api/auth/logout',{method:'POST',allow401:true});clearSession();$('loginError').classList.add('hidden');}catch(e){if(e.status===401)clearSession();else showToast('Logout failed: '+e.message);}finally{busy=false;}}
function renderAll(){renderOverview();renderAnalytics();renderAlerts();}
function hideModal(id){$(id)?.classList.add('hidden');}
function showModal(id){$(id)?.classList.remove('hidden');}
async function changeEmail(e){e.preventDefault();if(!currentUser||busy)return;busy=true;try{const body=Object.fromEntries(new FormData(e.target));body.newEmail=body.newEmail.trim().toLowerCase();if(body.newEmail===currentUser.email){showToast('Enter a different email.');return;}await getCsrf();await api('/api/auth/email',{method:'POST',body});clearSession();$('loginEmail').value=body.newEmail;loginError('Email changed. Sign in with your new email.');}catch(err){showToast(err.message);}finally{e.target.reset();busy=false;}}
function applyProfile(profile){if(!currentUser||profile.email!==currentUser.email)return;currentUser.displayName=profile.nickname||[profile.firstName,profile.lastName].filter(Boolean).join(' ');applyRoleUI();}
async function openProfileDialog(){if(!currentUser||busy)return;busy=true;const version=sessionVersion;try{const profile=await api('/api/auth/profile');if(version!==sessionVersion)return;const form=$('profileForm');form.reset();$('emailForm').reset();$('profileEmail').value=profile.email;for(const key of ['firstName','lastName','nickname','phone','phone2'])form.elements.namedItem(key).value=profile[key]||'';applyProfile(profile);showModal('profileModal');}catch(e){showToast(e.message);}finally{busy=false;}}
async function saveProfile(e){e.preventDefault();if(!currentUser||busy)return;busy=true;const version=sessionVersion;try{const body=Object.fromEntries(new FormData(e.target));await getCsrf();const profile=await api('/api/auth/profile',{method:'PUT',body});if(version!==sessionVersion)return;applyProfile(profile);document.dispatchEvent(new Event('profileContactSaved'));hideModal('profileModal');showToast('Profile saved.');if(isAdmin()&&!$('permissionsPage').classList.contains('hidden'))await loadUsers();}catch(e){showToast(e.message);}finally{busy=false;}}
function openPasswordDialog(){$('passwordForm').reset();showModal('passwordModal');}
async function changePassword(e){e.preventDefault();if(busy)return;busy=true;try{const {currentPassword,newPassword,confirmPassword}=Object.fromEntries(new FormData(e.target));if(newPassword!==confirmPassword){showToast('New passwords do not match.');return;}await getCsrf();await api('/api/auth/password',{method:'POST',body:{currentPassword,newPassword}});clearSession();loginError('Password changed. Sign in with your new password.');}catch(err){showToast(err.message);}finally{e.target.reset();busy=false;}}
function setBinStatusFilter(value){$('binStatusFilter').value=value;renderBinsPage();}
function updateStatusFilter(status,checked){mapFilterState[status]=checked;refreshMapData();}
function toggleFilterMenu(){$('filterMenu').classList.toggle('collapsed');}
function startEditZone(id){beginZoneEditing(zones.find(z=>z.id===id));}
function finishZoneSelection(){if(!zoneDraft)return;const z=zones.find(z=>z.id===zoneDraft.id);$('zoneNameTitle').textContent='Confirm zone assignments';$('zoneNameInput').value=z.name;$('zoneMoveWarning').classList.remove('hidden');$('zoneMoveWarning').textContent=`Save ${zoneDraft.selected.size} selected bins to ${z.name}. Removed members become unassigned; selected bins in the other zone move here.`;showModal('zoneNameModal');}
function closeZoneNameModal(){hideModal('zoneNameModal');}
function closeZoneNameModalFromBackdrop(e){if(e.target.id==='zoneNameModal')closeZoneNameModal();}
async function applyZoneChanges(zone,selected){const changes=bins.filter(b=>selected.has(b.bin)?b.zone!==zone.name:b.zone===zone.name);let done=0;try{await getCsrf();for(const b of changes){await api(`/api/bins/dashboard/${b.uuid}/zone`,{method:'PATCH',body:{zone:selected.has(b.bin)?zone.name:'unmanaged'}});done++;}showToast(`${done} zone assignments saved.`);}catch(e){showToast(`${done} of ${changes.length} changes saved. ${e.message}`);}finally{closeZoneNameModal();cancelZoneEditing();await refreshData();}}
async function saveZone(e){e.preventDefault();if(!isAdmin()||!zoneDraft||busy)return;busy=true;try{await applyZoneChanges(zones.find(z=>z.id===zoneDraft.id),new Set(zoneDraft.selected));}finally{busy=false;}}
async function deleteZone(id){if(!isAdmin()||busy)return;const z=zones.find(z=>z.id===id);if(!z||!confirm(`Unassign all bins from ${z.name}? The zone itself stays available.`))return;busy=true;try{await applyZoneChanges(z,new Set());}finally{busy=false;}}
function createPopup(b){return `<div class="bin-popup"><div class="popup-title">${escapeHtml(b.name)}</div><div class="popup-location">${escapeHtml(b.description)}</div>${b.active?"":'<div class="last-reading">Inactive bin</div>'}<div class="last-reading">Zone: ${escapeHtml(formatBinZone(b))}</div><div class="last-reading">Last reading: ${escapeHtml(formatReading(b))}</div>${[['Landfill',b.fillLeft,'🗑️'],['Recycling',b.fillRight,'♻️'],['Compost',b.fillCenter,'🌱'],['Battery',b.battery,'🔋']].map(([label,n,icon])=>`<div class="waste-row"><div class="waste-icon ${label==='Battery'?'status-blue':getStatusClass(n)}">${icon}</div><div>${label}</div><strong>${pct(n)}</strong></div>`).join('')}<div class="waste-row"><div>⏱</div><div>Predicted full</div><strong>${predictionText(b)}</strong></div>${canAction('collect')&&b.active?`<button class="update-button" onclick="collectBin(${b.bin})">Simulate Collection</button>${canPage("tasksPage")?`<button class="secondary-button" onclick="toggleTask('${b.uuid}')">${taskSelected.has(b.uuid)?"Remove from checklist selection":"Select for group collection"}</button>`:""}`:''}</div>`;}
async function mutate(path,method,body,message,onSuccess){if(busy)return false;busy=true;try{await getCsrf();const response=await api(path,{method,body});if(onSuccess)onSuccess(response);showToast(message);await refreshData();if(path.endsWith('/collect')||path.endsWith('/battery/reset')){if($('routeList')?.textContent.trim())$('routeList').replaceChildren();if(!$('analyticsPage').classList.contains('hidden'))await loadHistory();}return true;}catch(e){showToast(e.message);return false;}finally{busy=false;}}
async function collectBin(id){const b=bins.find(x=>x.bin===id);if(!canAction('collect')||!canSeeBin(b)||!b.active||!confirm(`Simulate collection for ${b.name}? All three compartments will reset to 0%.`))return;const wasOpen=!!activePopup;if(await mutate(`/api/bins/dashboard/${b.uuid}/collect`,'POST',undefined,'Collection recorded. All compartments reset to 0%.',c=>{taskCompleted.set(b.uuid,{name:b.name,at:c?.collectedAt||new Date().toISOString()});taskSelected.delete(b.uuid);routeIds=routeIds.filter(id=>id!==b.uuid);})){const updated=bins.find(x=>x.uuid===b.uuid);if(wasOpen&&updated&&map&&document.body.classList.contains('map-mode')){if(activePopup)activePopup.remove();activePopup=new maplibregl.Popup({offset:12,maxWidth:'330px'}).setLngLat([updated.lon,updated.lat]).setHTML(createPopup(updated)).addTo(map);}}}
function updateBinZoneSelect(b){const select=$('binAssignZone');select.innerHTML=(isAdmin()?'<option value="">Unassigned</option>':'')+allowedZones().map(z=>`<option value="${z.id}">${escapeHtml(z.name)}</option>`).join('');select.value=b?getBinZone(b.bin)?.id||'':isAdmin()?'':allowedZones()[0]?.id||'';select.disabled=binFormAction==='relocate'||(binFormAction==='edit'&&!isAdmin());}
function openAddBin(){if(!canAction('add'))return;if(!isAdmin()&&!allowedZones().length){showToast('No zones assigned.');return;}binFormAction='add';$('binForm').reset();$('editingBinOriginal').value='';$('binModalTitle').textContent='Add Bin';$('binNumberInput').disabled=false;$('binLatInput').disabled=false;$('binLonInput').disabled=false;$('sensorIdField').classList.remove('hidden');$('binSensorInput').disabled=false;updateBinZoneSelect(null);hideModal('sensorMaintenanceSection');hideModal('binAuditMeta');showModal('binModal');}
function openEditBin(id,relocateOnly=false){const b=bins.find(x=>x.bin===id);binFormAction=relocateOnly?'relocate':'edit';if(!canAction(binFormAction)||!canSeeBin(b))return;$('binForm').reset();$('editingBinOriginal').value=id;$('binModalTitle').textContent=(relocateOnly?'Relocate ':'Edit ')+b.name;$('binNumberInput').value=b.name;$('binNumberInput').disabled=relocateOnly;$('binLocationInput').value=b.description;$('binLatInput').value=b.lat;$('binLonInput').value=b.lon;$('binLatInput').disabled=!relocateOnly;$('binLonInput').disabled=!relocateOnly;$('binSensorInput').value=b.sensorUuid||'';$('binSensorInput').disabled=relocateOnly;$('sensorIdField').classList.toggle('hidden',relocateOnly);updateBinZoneSelect(b);$('editBatteryLevel').textContent=pct(b.battery);$('editLastReading').textContent=formatReading(b);$('editSensorHealth').textContent=sensorLabel(b);$('binAuditMeta').textContent='Last update: '+formatAuditTime(b);showModal('binAuditMeta');$('sensorMaintenanceSection').classList.toggle('hidden',relocateOnly);showModal('binModal');}
async function replaceEditingBinBattery(){const b=bins.find(x=>x.bin===Number($('editingBinOriginal').value));if(!canAction('edit')||!canSeeBin(b)||!b.active||!confirm(`Reset the battery for ${b.name} to 100%?`))return;if(await mutate(`/api/bins/dashboard/${b.uuid}/battery/reset`,'POST',undefined,'Battery reset to 100%.')){$('editBatteryLevel').textContent=pct(bins.find(x=>x.uuid===b.uuid)?.battery);$('editLastReading').textContent=formatReading(bins.find(x=>x.uuid===b.uuid)||b);}}
function closeBinModal(){hideModal('binModal');}
function closeModalFromBackdrop(e){if(e.target.id==='binModal')closeBinModal();}
async function saveBinForm(e){e.preventDefault();if(busy||!canAction(binFormAction))return;const b=bins.find(x=>x.bin===Number($('editingBinOriginal').value)), name=$('binNumberInput').value.trim(),description=$('binLocationInput').value.trim(),lat=Number($('binLatInput').value),lon=Number($('binLonInput').value),sensorUuid=$('binSensorInput').value.trim()||null,zone=zones.find(z=>z.id===$('binAssignZone').value)?.name||'unmanaged';if(binFormAction!=='add'&&!canSeeBin(b))return;if(binFormAction==='add'){if(await mutate('/api/bins/dashboard','POST',{name,description,lat,lon,sensorUuid,zone},'Bin added.'))closeBinModal();return;}if(binFormAction==='relocate'){if(await mutate(`/api/bins/dashboard/${b.uuid}/location`,'PATCH',{description,lat,lon},'Bin relocated.'))closeBinModal();return;}
 busy=true;let metadataSaved=false;try{await getCsrf();await api(`/api/bins/dashboard/${b.uuid}`,{method:'PUT',body:{name,description,sensorUuid}});metadataSaved=true;if(isAdmin()&&zone!==b.zone)await api(`/api/bins/dashboard/${b.uuid}/zone`,{method:'PATCH',body:{zone}});showToast('Bin updated.');closeBinModal();}catch(err){showToast((metadataSaved?'Metadata saved; zone update failed: ':'')+err.message);}finally{await refreshData();busy=false;}}
async function toggleBinActive(id){const b=bins.find(x=>x.bin===id);if(canSeeBin(b)&&canAction('deactivate'))await mutate(`/api/bins/dashboard/${b.uuid}/active`,'PATCH',{active:!b.active},b.active?'Bin deactivated.':'Bin activated.');}
async function deleteBin(id){const b=bins.find(x=>x.bin===id);if(canSeeBin(b)&&canAction('delete')&&confirm(`Delete ${b.name}? Historical records will be retained.`))await mutate(`/api/bins/dashboard/${b.uuid}`,'DELETE',undefined,'Bin deleted.');}
function renderAnalytics(){const active=activeBins();$('collectionFrequency').textContent=dailyCollections===null?'—':dailyCollections.reduce((n,r)=>n+r.collections,0);$('collectionDaily').innerHTML=dailyCollections===null?'<p class="settings-note">Collection totals unavailable.</p>':dailyCollections.length?dailyCollections.map(r=>`<div class="compact-item"><span>${escapeHtml(r.day)}</span><strong>${r.collections}</strong></div>`).join(''):'<p class="settings-note">No collections in this period.</p>';const total=active.length; $('distributionBars').innerHTML=['empty','partial','nearly','overflow','unknown'].map(s=>{const n=active.filter(b=>getWasteStatus(b)===s).length,per=total?Math.round(n/total*100):0;return `<div class="distribution-row"><span>${statusLabel(s)}</span><div class="distribution-track"><i style="width:${per}%;background:${statusColor(s)}"></i></div><strong>${per}% (${n})</strong></div>`;}).join('');const select=$('historyMonthSelect'),previous=select.value;select.replaceChildren(...visibleBins().map(b=>new Option(b.name+' · '+formatBinZone(b),b.uuid)));if([...select.options].some(o=>o.value===previous))select.value=previous;else{historyRows=null;historyVersion++;drawHistory();if(previous&&select.value&&!$('analyticsPage').classList.contains('hidden'))loadHistory();}if(!select.options.length)drawHistory();}
function setAnalyticsRange(range){analyticsRange=range==='year'?'year':'month';$('monthRangeButton').classList.toggle('active',analyticsRange==='month');$('yearRangeButton').classList.toggle('active',analyticsRange==='year');loadHistory();}
async function loadHistory(){const uuid=$('historyMonthSelect').value,days=analyticsRange==='year'?365:30,version=++historyVersion;historyRows=null;drawHistory();if(!uuid||!currentUser)return;try{const rows=await api(`/api/bins/dashboard/${uuid}/history?days=${days}`);if(version!==historyVersion)return;historyRows=rows;drawHistory();}catch(e){if(version===historyVersion&&currentUser)$('historyAvailabilityNote').textContent='History unavailable: '+e.message;}}
function drawHistory(){const days=analyticsRange==='year'?365:30; $('historyRangeLabel').textContent=`Last ${days} days`;$('historyDaysCount').textContent=historyRows===null?'—':historyRows.length;const chart=$('fillHistoryChart');if(!historyRows?.length){chart.innerHTML='';$('historyAvailabilityNote').textContent=historyRows===null?'Select a bin to load stored sensor history.':'No readings in this period.';return;}
 const rows=[...historyRows].sort((a,b)=>a.day.localeCompare(b.day));const first=Date.parse(rows[0].day+'T00:00:00Z'),last=Date.parse(rows.at(-1).day+'T00:00:00Z'),span=Math.max(86400000,last-first);const x=r=>60+(Date.parse(r.day+'T00:00:00Z')-first)/span*900,y=n=>25+(100-Math.max(0,Math.min(100,n)))*2.6;const grids=[0,25,50,75,100].map(n=>`<line class="chart-grid-line" x1="60" y1="${y(n)}" x2="960" y2="${y(n)}"/><text class="chart-y-label" x="48" y="${y(n)+4}" text-anchor="end">${n}%</text>`).join('');const series=[['fillLeft','line-landfill','Landfill'],['fillRight','line-recycling','Recycling'],['fillCenter','line-compost','Compost']].map(([key,cls,label])=>{let paths=[],run=[];for(const r of rows){if(!Number.isFinite(r[key])){if(run.length)paths.push(run);run=[];continue;}if(run.length&&Date.parse(r.day)-Date.parse(run.at(-1).day)>86400000){paths.push(run);run=[];}run.push(r);}if(run.length)paths.push(run);return paths.map(points=>`<polyline class="chart-series ${cls}" points="${points.map(r=>`${x(r)},${y(r[key])}`).join(' ')}"/>${points.map(r=>`<circle class="chart-point ${cls}" cx="${x(r)}" cy="${y(r[key])}" r="${days>30?2:4}"><title>${escapeHtml(r.day)} · ${label}: ${pct(r[key])}</title></circle>`).join('')}`).join('');}).join('');const labels=rows.filter((_,i)=>i===0||i===rows.length-1||i%Math.max(1,Math.ceil(rows.length/6))===0).map(r=>`<text class="chart-x-label" x="${x(r)}" y="315" text-anchor="middle">${escapeHtml(r.day.slice(5))}</text>`).join('');chart.innerHTML=`<svg viewBox="0 0 1000 340" class="history-svg" aria-hidden="true">${grids}${series}${labels}</svg>`;$('historyAvailabilityNote').textContent=`${rows.length} days with readings, ${rows.reduce((n,r)=>n+r.samples,0)} samples. Gaps indicate no recorded data. Dates use Pacific time.`;}
async function loadRoute(){if(!canPage('analyticsPage'))return;const version=sessionVersion,stops=orderedTasks(activeBins().filter(b=>needsCollection(b)||b.priority?.canRecommendCollection),'priority').slice(0,20);if(!stops.length){$('routeList').innerHTML='<p class="settings-note">No recommended collection stops.</p>';return;}const target=$('routeList');target.textContent='Loading campus paths…';try{const data=await CampusRouting.load();if(version!==sessionVersion||!canPage('analyticsPage'))return;const stillAllowed=new Map(activeBins().map(b=>[b.uuid,b]));const available=stops.map(b=>stillAllowed.get(b.uuid)).filter(Boolean);const plan=CampusRouting.plan(data,fieldLocation,available.map(b=>({...b,rank:collectionRank(b)})),'priority');target.innerHTML=`<p class="settings-note">${plan.connected} connected stops · ${(plan.total/1000).toFixed(2)} km walking-path estimate</p>`+plan.ids.map((id,i)=>{const b=stillAllowed.get(id);return `<div class="compact-item"><div><strong>${i+1}. ${escapeHtml(b.name)}</strong><small>${escapeHtml(b.zone)} · ${pct(b.highestFill)} full</small></div><span>${plan.unreachable.includes(id)?'Not connected':'Mapped path'}</span></div>`;}).join('');}catch(e){if(version===sessionVersion&&canPage('analyticsPage'))target.textContent='Campus path data unavailable. Retry in 30 seconds.';}}

async function exportData(kind='bins'){if(!currentUser)return;const uuid=$('historyMonthSelect').value,days=analyticsRange==='year'?365:30;if(kind==='readings'&&!uuid){showToast('Select a bin first.');return;}try{const path=kind==='readings'?`readings/${uuid}?days=${days}`:kind==='collections'?'collections?days=30':kind;const data=await api('/api/analytics/export/'+path,{blob:true});const url=URL.createObjectURL(data),a=document.createElement('a');a.href=url;a.download=`csus-${kind}-${new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}.csv`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){showToast(e.message);}}
function renderAlerts(){const list=alerts||[],collection=list.filter(a=>['nearly_full','overflowing'].includes(a.alertType)),battery=list.filter(a=>a.alertType==='low_battery'),offline=list.filter(a=>a.alertType==='missed_reading');$('alertOverflowCount').textContent=alerts===null?'—':collection.length;$('alertBatteryCount').textContent=alerts===null?'—':battery.length;$('alertOfflineCount').textContent=alerts===null?'—':offline.length;$('activeAlertsList').innerHTML=alerts===null?'<p class="settings-note">Alerts unavailable.</p>':list.length?list.map(a=>`<div class="alert-item"><i style="background:${a.alertType==='low_battery'?'#fbbf24':'#fb7185'}"></i><div><strong>${escapeHtml(a.binName)} · ${escapeHtml(a.alertType.replaceAll('_',' '))}</strong><small>${escapeHtml(a.message)} · ${escapeHtml(a.zone)}</small><small>${escapeHtml(formatPacific(a.createdAt))}${a.acknowledgedAt?' · Acknowledged':''}</small>${isAdmin()?`<div class="live-actions">${a.acknowledgedAt?'':`<button class="action-button" onclick="alertAction(${a.alertId},'acknowledge')">Acknowledge</button>`}<button class="action-button" onclick="alertAction(${a.alertId},'resolve')">Resolve</button></div>`:''}</div></div>`).join(''):'<p class="settings-note">No active alerts.</p>';}
async function alertAction(id,action){if(isAdmin()&&['acknowledge','resolve'].includes(action))await mutate(`/api/alerts/${id}/${action}`,'PATCH',undefined,`Alert ${action==='resolve'?'resolved':'acknowledged'}.`);}
async function loadUsers(){if(!isAdmin())return;const v=sessionVersion;try{const result=await api('/api/users');if(v!==sessionVersion)return;users=result;const table=$('usersTable');table.replaceChildren(...users.map((u,i)=>{const tr=document.createElement('tr');for(const val of [u.email,[u.firstName,u.lastName].filter(Boolean).join(' '),u.userType,u.phone||'—',u.phone2||'—']){const td=document.createElement('td');td.textContent=val;tr.append(td);}const td=document.createElement('td');if(u.email!==currentUser.email){const b=document.createElement('button');b.className='action-button danger';b.textContent='Delete';b.onclick=()=>removeUser(u.email);td.append(b);}else td.textContent='Current account';tr.append(td);return tr;}));const select=$('employeePicker'),prev=select.value;select.replaceChildren(new Option('Select an employee',''),...users.filter(u=>u.userType==='employee').map(u=>new Option(u.email,u.email)));if([...select.options].some(o=>o.value===prev))select.value=prev;await loadSelectedAccess();}catch(e){showToast(e.message);}}
async function loadSelectedAccess(){const email=$('employeePicker').value,v=++accessVersion;accessDraft=null;accessEmail=null;renderPermissionsPage();if(!email||!isAdmin())return;try{const a=await api(`/api/users/${encodeURIComponent(email)}/access`);if(v!==accessVersion)return;accessDraft=a;accessEmail=email;renderPermissionsPage();}catch(e){showToast(e.message);}}
function renderPermissionsPage(){if(!isAdmin())return;const list=$('permissionsList'),zoneList=$('employeeZonePermissions'),pageList=$('pagePermissionsList');list.replaceChildren();zoneList.replaceChildren();pageList.replaceChildren();$('saveAccessButton').disabled=!accessDraft;if(!accessDraft){list.textContent='Select an employee to manage access.';return;}for(const [key,title] of Object.entries(pageLabels)){const label=document.createElement('label');label.className='permission-row';const span=document.createElement('span');span.textContent=title;const input=document.createElement('input');input.type='checkbox';input.checked=(accessDraft.pages||[]).includes(key);input.onchange=()=>{if(!accessDraft)return;const set=new Set(accessDraft.pages||[]);input.checked?set.add(key):set.delete(key);accessDraft.pages=[...set];};label.append(span,input);pageList.append(label);}const labels={collect:'Allow collection',add:'Add bin',edit:'Edit bin',relocate:'Relocate bin',deactivate:'Deactivate / activate bin',delete:'Delete bin'};for(const [action,field] of Object.entries(actionFields)){const label=document.createElement('label');label.className='permission-row';const span=document.createElement('span');span.textContent=labels[action];const input=document.createElement('input');input.type='checkbox';input.checked=!!accessDraft[field];input.onchange=()=>{if(accessDraft)accessDraft[field]=input.checked;};label.append(span,input);list.append(label);}for(const z of zoneDefinitions){const label=document.createElement('label');label.className='permission-zone-option';const span=document.createElement('span');span.textContent=z.name;const input=document.createElement('input');input.type='checkbox';input.checked=accessDraft.zones.includes(z.name);input.onchange=()=>{if(!accessDraft)return;const set=new Set(accessDraft.zones);input.checked?set.add(z.name):set.delete(z.name);accessDraft.zones=[...set];};label.append(span,input);zoneList.append(label);}}
async function saveAccess(){if(!isAdmin()||!accessDraft||!accessEmail||busy)return;const email=accessEmail;const data=Object.fromEntries(Object.values(actionFields).map(f=>[f,!!accessDraft[f]]));data.zones=[...accessDraft.zones];data.pages=[...(accessDraft.pages||[])];if(await mutate(`/api/users/${encodeURIComponent(email)}/access`,'PUT',data,'Employee access saved.'))await loadSelectedAccess();}
function openUserDialog(){if(!isAdmin())return;$('userForm').reset();showModal('userModal');}
async function createUser(e){e.preventDefault();if(!isAdmin()||busy)return;const body=Object.fromEntries(new FormData(e.target));body.email=body.email.trim().toLowerCase();body.nickname=body.nickname.trim()||null;body.phone2=null;if(await mutate('/api/users','POST',body,'Account created.')){e.target.reset();hideModal('userModal');await loadUsers();}}
async function removeUser(email){if(!isAdmin()||email===currentUser.email||!confirm(`Delete ${email}? This revokes account access and preserves historical records.`))return;if(await mutate(`/api/users/${encodeURIComponent(email)}`,'DELETE',undefined,'Account deleted.'))await loadUsers();}
document.addEventListener('DOMContentLoaded',async()=>{clearSession();try{await loadSession();}catch(e){clearSession();if(e.status!==401)loginError('Unable to connect to backend: '+e.message);}setInterval(()=>{if(currentUser&&!busy&&!zoneDraft&&document.visibilityState==='visible')refreshData();},60000);});


// Field workflow: local-only position and checklist; only confirmed collections are persisted.
const DEMO_LOCATION={lat:38.55305700158236,lon:-121.41942400693388};
let fieldLocation={...DEMO_LOCATION},gpsWatch=null,gpsGeneration=0,locationMode='demo',locationMarker=null,mapSelectMode=false;
const taskSelected=new Set(),taskCompleted=new Map();
let routeIds=[],taskCollectPending=false;
let pathPlan=null,routeGeneration=0,routeTimer=null,routePlanning=false,routeOrigin=null,routeSignature="",routeAttempt="",routeStatus="",routeMode="priority",routePathsEnabled=false;
function resetFieldWorkflow(){clearTaskRoute(false);stopGPS(false);locationMarker?.remove();locationMarker=null;taskSelected.clear();taskCompleted.clear();routeIds=[];mapSelectMode=false;syncMapSelectionInput();taskCollectPending=false;}
function locationText(){return locationMode==='live'?'Live GPS'+(fieldLocation.accuracy!=null?` · ±${Math.round(fieldLocation.accuracy)} m`:''):locationMode==='pending'?'Waiting for GPS · Modoc Hall':'Demo · Modoc Hall';}
function updateLocationMarker(){if(!map||!currentUser||!canPage('mapPage'))return;if(!locationMarker){const el=document.createElement('div');el.className='field-location-marker';el.setAttribute('aria-label','Your location');el.innerHTML='<span class="location-pulse"></span><span class="location-dot"></span><span class="location-you">You</span>';locationMarker=new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([fieldLocation.lon,fieldLocation.lat]).addTo(map);}else locationMarker.setLngLat([fieldLocation.lon,fieldLocation.lat]);locationMarker.getElement().title=locationText();}
function updateLocationUI(){for(const id of ['mapLocationStatus','taskLocationStatus'])if($(id))$(id).textContent=locationText();for(const id of ['gpsToggle','taskGpsToggle'])if($(id))$(id).textContent=gpsWatch!==null?'Use demo location':'Use live GPS';updateLocationMarker();}
function stopGPS(update=true){gpsGeneration++;if(gpsWatch!==null&&navigator.geolocation)navigator.geolocation.clearWatch(gpsWatch);gpsWatch=null;fieldLocation={...DEMO_LOCATION};locationMode='demo';if(update){updateLocationUI();renderTasks();refreshMapData();}}
function toggleGPS(){if(!currentUser)return;if(gpsWatch!==null){stopGPS();return;}if(!window.isSecureContext||!navigator.geolocation){showToast('GPS requires HTTPS or localhost and browser location permission. Using Modoc Hall demo location.');return;}locationMode='pending';const generation=++gpsGeneration;gpsWatch=navigator.geolocation.watchPosition(p=>{if(!currentUser||generation!==gpsGeneration)return;fieldLocation={lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy};locationMode='live';updateLocationUI();if(!$('tasksPage').classList.contains('hidden'))renderTasks();refreshMapData();},error=>{if(generation!==gpsGeneration)return;stopGPS();showToast('GPS unavailable. Using Modoc Hall demo location.');},{enableHighAccuracy:true,maximumAge:10000,timeout:20000});updateLocationUI();}
function centerOnMe(){clearMapBinFocus();if(map){updateLocationMarker();map.easeTo({center:[fieldLocation.lon,fieldLocation.lat],zoom:Math.max(map.getZoom(),17),duration:350});}}
function distanceTo(a,b){const rad=Math.PI/180,dlat=(b.lat-a.lat)*rad,dlon=(b.lon-a.lon)*rad;const x=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlon/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));}
function eligibleTasks(){return activeBins().filter(b=>!taskCompleted.has(b.uuid));}
function orderedTasks(list,mode='priority'){const pending=[...list],result=[];let from=fieldLocation;if(mode==='name')return pending.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));while(pending.length){pending.sort((a,b)=>(mode==='priority'?collectionRank(a)-collectionRank(b):0)||distanceTo(from,a)-distanceTo(from,b)||a.name.localeCompare(b.name,'en',{numeric:true}));const next=pending.shift();result.push(next);from=next;}return result;}
function visibleTasks(){const filter=$('taskFilter')?.value||'all',search=($('taskSearch')?.value||'').trim().toLowerCase();const list=eligibleTasks().filter(b=>(filter==='all'||filter==='attention'&&needsCollection(b)||filter==='urgent'&&b.highestFill>=95||filter==='selected'&&taskSelected.has(b.uuid))&&(!search||`${b.name} ${b.description} ${b.zone}`.toLowerCase().includes(search)));const order=orderedTasks(list,$('taskSort')?.value||'priority');if(routeIds.length){const rank=new Map(routeIds.map((id,i)=>[id,i]));order.sort((a,b)=>(rank.get(a.uuid)??Infinity)-(rank.get(b.uuid)??Infinity));}return order;}
function pruneTasks(){if(mapSelectMode&&!canAction('collect'))endMapSelect();if(!canPage('analyticsPage')){historyRows=null;historyVersion++;$('routeList').replaceChildren();drawHistory();}const available=new Set(activeBins().map(b=>b.uuid));for(const id of taskSelected)if(!available.has(id)||taskCompleted.has(id)||!canAction('collect'))taskSelected.delete(id);for(const id of taskCompleted.keys())if(!available.has(id))taskCompleted.delete(id);routeIds=routeIds.filter(id=>available.has(id)&&!taskCompleted.has(id));if(!canPage('mapPage')){if(mapSelectMode)endMapSelect();clearTaskRoute(false);}else if(routeIds.length===0&&routeStatus)clearTaskRoute(false);else if(routeIds.length&&!routePathsEnabled)routeMessage(`${routeIds.length} numbered stops · Suggested collection order`);else if(pathPlan&&routeSignature!==routeKey())scheduleRouteRefresh();}
function toggleTask(uuid){if(!canAction('collect')||busy||taskCollectPending||!eligibleTasks().some(b=>b.uuid===uuid))return;taskSelected.has(uuid)?taskSelected.delete(uuid):taskSelected.add(uuid);renderTasks();refreshMapData();if(activePopup){activePopup.remove();activePopup=null;}}
function selectAllTasks(){if(!canAction('collect')||busy||taskCollectPending)return;for(const b of visibleTasks())taskSelected.add(b.uuid);renderTasks();refreshMapData();}
function clearTaskSelection(){if(taskCollectPending||busy||!canAction('collect'))return;taskSelected.clear();if(activePopup){activePopup.remove();activePopup=null;}renderTasks();refreshMapData();}
function updateTaskControls(){if(!$('taskCollectButton'))return;const allowed=canAction('collect'),count=taskSelected.size,disabled=!allowed||taskCollectPending;$('taskCollectButton').disabled=disabled||!count;$('taskCollectButton').textContent=taskCollectPending?'Collecting…':`Group collect${count?` (${count})`:''}`;$('taskSelectAll').disabled=disabled;$('taskSelectedCount').textContent=`${count} selected`;$('taskMapButton').classList.toggle('hidden',!canPage('mapPage'));$('taskRouteButton').classList.toggle('hidden',!canPage('mapPage'));$('mapChecklistButton').classList.toggle('hidden',!canPage('tasksPage'));$('mapSelectButton').classList.toggle('hidden',!allowed);$('mapSelectButton').textContent=mapSelectMode?'Done selecting':'Select bins on map';$('mapGroupButton').classList.toggle('hidden',!allowed||!count);$('mapGroupButton').disabled=disabled||!count;$('mapGroupButton').textContent=`Group collect (${count})`;$('mapClearSelection').classList.toggle('hidden',!allowed||(!mapSelectMode&&!count));$('mapClearSelection').disabled=disabled||!count;updateLocationUI();}
function renderTasks(){if(!$('taskList'))return;const list=canPage('tasksPage')?visibleTasks():[];const allow=canAction('collect');$('taskList').innerHTML=list.length?list.map((b,i)=>`<label class="task-row ${taskSelected.has(b.uuid)?'task-row-selected':''}"><span class="task-order">${i+1}</span><span class="task-bin"><strong>${escapeHtml(b.name)}</strong><small>${escapeHtml(b.description||formatBinZone(b))} · ${escapeHtml(formatBinZone(b))}</small></span><span class="task-fill"><span class="status-pill ${getWasteStatus(b)}">${statusLabel(getWasteStatus(b))}</span><strong>${pct(b.highestFill)}</strong></span><input type="checkbox" aria-label="Select ${escapeHtml(b.name)}" ${taskSelected.has(b.uuid)?'checked':''} ${!allow||taskCollectPending?'disabled':''} onchange="toggleTask('${b.uuid}')"></label>`).join(''):'<p class="settings-note">No bins match. Check assigned zones or change the filter.</p>';$('taskCompletedCount').textContent=taskCompleted.size;$('taskProgress').textContent=`${taskCompleted.size} collected this session`;$('taskCompletedList').innerHTML=[...taskCompleted.values()].map(b=>`<div class="task-done">✓ <strong>${escapeHtml(b.name)}</strong><span>Collected · ${escapeHtml(formatPacific(b.at))}</span></div>`).join('')||'<p class="settings-note">No collections recorded in this session.</p>';updateTaskControls();}
// A selection gesture owns the pointer only in explicit selection mode.
// Coordinates are CSS pixels, matching MapLibre project/queryRenderedFeatures.
let selectionInput = null;
function syncMapSelectionInput() {
    if (selectionInput) selectionInput.sync();
}
function installMapSelectionInput(target) {
    const container = target.getCanvasContainer();
    const canvas = target.getCanvas();
    const rectangle = $('zoneSelectionRectangle');
    const handlers = ['dragPan','boxZoom','dragRotate','touchZoomRotate','touchPitch','doubleClickZoom','scrollZoom'];
    let active = false, gesture = null, saved = null;
    const mode = () => !!zoneDraft || (mapSelectMode && canAction('collect'));
    const point = e => {
        const r = canvas.getBoundingClientRect();
        return {x:Math.max(0,Math.min(canvas.clientWidth,(e.clientX-r.left)*canvas.clientWidth/(r.width||1))),
                y:Math.max(0,Math.min(canvas.clientHeight,(e.clientY-r.top)*canvas.clientHeight/(r.height||1)))};
    };
    function cancel() {
        const previous = gesture;
        gesture = null;
        rectangle.classList.add('hidden');
        if (previous && container.hasPointerCapture(previous.id)) {
            try { container.releasePointerCapture(previous.id); } catch (_) {}
        }
    }
    function sync() {
        const wanted = mode();
        if (wanted === active) return;
        active = wanted;
        if (active) {
            target.stop?.();
            saved = {containerTouch:container.style.touchAction,canvasTouch:canvas.style.touchAction,
                cursor:canvas.style.cursor,handlers:handlers.map(name=>[name,target[name]?.isEnabled?.()])};
            for (const [name,enabled] of saved.handlers) if(enabled) target[name].disable();
            container.style.touchAction = 'none';
            canvas.style.touchAction = 'none';
            canvas.style.cursor = 'crosshair';
        } else {
            cancel();
            if (saved) {
                for (const [name,enabled] of saved.handlers) if(enabled) target[name].enable();
                container.style.touchAction = saved.containerTouch;
                canvas.style.touchAction = saved.canvasTouch;
                canvas.style.cursor = '';
                saved = null;
            }
        }
    }
    function consume(e) { if(e.cancelable)e.preventDefault(); e.stopImmediatePropagation(); }
    function down(e) {
        if (!active || !mode() || e.target !== canvas) return;
        consume(e);
        if (gesture || !e.isPrimary || e.button !== 0 || busy || taskCollectPending) return;
        gesture = {id:e.pointerId,start:point(e),dragged:false};
        try { container.setPointerCapture(e.pointerId); } catch (_) {}
    }
    function move(e) {
        if (!gesture || gesture.id !== e.pointerId) return;
        consume(e);
        const start = gesture.start, end = point(e);
        if (Math.hypot(end.x-start.x,end.y-start.y)>=5) gesture.dragged=true;
        if (!gesture.dragged) return;
        const c = canvas.getBoundingClientRect(), parent = rectangle.offsetParent || rectangle.parentElement;
        const p = parent.getBoundingClientRect();
        const sx = c.width/(canvas.clientWidth||1), sy = c.height/(canvas.clientHeight||1);
        Object.assign(rectangle.style,{left:`${c.left-p.left+Math.min(start.x,end.x)*sx}px`,top:`${c.top-p.top+Math.min(start.y,end.y)*sy}px`,width:`${Math.abs(end.x-start.x)*sx}px`,height:`${Math.abs(end.y-start.y)*sy}px`});
        rectangle.classList.remove('hidden');
    }
    function up(e) {
        if (!gesture || gesture.id !== e.pointerId) return;
        consume(e);
        const {start,dragged} = gesture, end = point(e);
        cancel();
        suppressMapClickUntil = Date.now()+450;
        if (!active || !mode() || busy || taskCollectPending) return;
        if (dragged || Math.hypot(end.x-start.x,end.y-start.y)>=5) {
            if (zoneDraft) { addDraftBinsFromRectangle(start,end); return; }
            const a=[Math.min(start.x,end.x),Math.min(start.y,end.y)],b=[Math.max(start.x,end.x),Math.max(start.y,end.y)];
            const eligible=eligibleTasks(), byNumber=new Map(eligible.map(bin=>[bin.bin,bin])), byUuid=new Map(eligible.map(bin=>[bin.uuid,bin]));
            for (const feature of target.queryRenderedFeatures([a,b],{layers:['bin-points','task-route-stop']})) {
                const bin=feature.properties.uuid?byUuid.get(feature.properties.uuid):byNumber.get(Number(feature.properties.bin));
                if(bin)taskSelected.add(bin.uuid);
            }
            renderTasks();refreshMapData();
        } else {
            // Handle taps ourselves to avoid synthetic touch/mouse clicks toggling twice.
            const xy=[end.x,end.y];
            const layers=zoneDraft?['bin-points']:['task-route-stop','bin-points'];
            const hits=target.queryRenderedFeatures(xy,{layers});
            const feature=hits.find(f=>!zoneDraft&&f.properties.uuid)||hits[0];
            if(!feature)return;
            const bin=bins.find(b=>feature.properties.uuid?b.uuid===feature.properties.uuid:b.bin===Number(feature.properties.bin));
            if(!canSeeBin(bin))return;
            if(zoneDraft)toggleDraftBin(bin.bin);else toggleTask(bin.uuid);
        }
    }
    function cancelled(e) {
        if(gesture?.id===e.pointerId){consume(e);cancel();suppressMapClickUntil=Date.now()+450;}
    }
    function blockMapClick(e) { if(active && e.target===canvas)consume(e); }
    const events=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',cancelled],['lostpointercapture',cancelled],['click',blockMapClick],['dblclick',blockMapClick],['contextmenu',blockMapClick]];
    for(const [name,fn] of events)container.addEventListener(name,fn,{capture:true,passive:false});
    window.addEventListener('blur',cancel);
    selectionInput={sync};
    target.on('remove',()=>{
        cancel();window.removeEventListener('blur',cancel);
        for(const [name,fn] of events)container.removeEventListener(name,fn,true);
        selectionInput=null;
    });
    sync();
}
function endMapSelect(){mapSelectMode=false;syncMapSelectionInput();$('zoneSelectionRectangle')?.classList.add('hidden');}
function toggleMapSelect(){if(!canPage('mapPage')||!canAction('collect')||zoneDraft||taskCollectPending)return;if(mapSelectMode)endMapSelect();else{clearMapBinFocus();mapSelectMode=true;syncMapSelectionInput();}if(activePopup){activePopup.remove();activePopup=null;}updateTaskControls();if(mapSelectMode)showToast('Tap markers or drag a rectangle with your finger or mouse. Tap Done selecting to move the map.');}
function routeRows(){const available=new Map(eligibleTasks().map(b=>[b.uuid,b]));return routeIds.map(id=>available.get(id)).filter(b=>b&&Number.isFinite(b.lat)&&Number.isFinite(b.lon));}
function routeKey(){return routeRows().map(b=>`${b.uuid}:${b.lat}:${b.lon}`).join('|');}
function routeMessage(message){routeStatus=message;for(const id of ['mapRouteStatus','taskRouteStatus']){const el=$(id);if(el){el.textContent=message;el.classList.toggle('hidden',!message);}}const clear=$('mapClearRoute');if(clear)clear.classList.toggle('hidden',!routeIds.length&&!message);const paths=$('mapPathToggle');if(paths){paths.classList.toggle('hidden',!routeIds.length);paths.textContent=routePathsEnabled?'Hide walking paths':'Show walking paths';paths.setAttribute('aria-pressed',String(routePathsEnabled));}}
function clearTaskRoute(update=true){routeGeneration++;clearTimeout(routeTimer);routeTimer=null;routePlanning=false;routePathsEnabled=false;routeIds=[];pathPlan=null;routeOrigin=null;routeSignature='';routeAttempt='';routeMessage('');if(update){renderTasks();refreshMapData();}}
function taskRouteGeoJSON(){if(zoneDraft||!canPage('mapPage'))return {type:'FeatureCollection',features:[]};const rows=routeRows(),valid=routePathsEnabled&&pathPlan&&routeSignature===routeKey(),features=valid?[...pathPlan.features]:[];rows.forEach((b,i)=>features.push({type:'Feature',geometry:{type:'Point',coordinates:[b.lon,b.lat]},properties:{uuid:b.uuid,number:String(i+1),selected:taskSelected.has(b.uuid),unreachable:!!valid&&pathPlan.unreachable.includes(b.uuid)}}));return {type:'FeatureCollection',features};}
function fitTaskRoute(){if(getFocusedMapBin()||!map||!routeIds.length||!document.body.classList.contains("map-mode"))return;const bounds=new maplibregl.LngLatBounds();bounds.extend([fieldLocation.lon,fieldLocation.lat]);for(const b of routeRows())bounds.extend([b.lon,b.lat]);if(pathPlan&&routeSignature===routeKey())for(const f of pathPlan.features)for(const p of f.geometry.coordinates)bounds.extend(p);if(!bounds.isEmpty()){const w=map.getContainer().clientWidth,h=map.getContainer().clientHeight;map.fitBounds(bounds,{padding:{top:Math.min(75,h*.15),bottom:Math.min(180,h*.3),left:Math.min(w*.23, w>850?100:35),right:Math.min(w*.22,75)},maxZoom:18,duration:400});}}
function scheduleRouteRefresh(){if(!routePathsEnabled||!currentUser||!canPage('mapPage')||!routeIds.length||routePlanning)return;const key=routeKey(),moved=routeOrigin&&distanceTo(routeOrigin,fieldLocation)>30;if((routeSignature===key&&!moved)||routeAttempt===key&&!moved)return;if(routeTimer!==null)return;routeTimer=setTimeout(()=>{routeTimer=null;if(routePathsEnabled&&routeIds.length&&currentUser&&canPage('mapPage'))calculateTaskRoute(false,false);},250);}
async function calculateTaskRoute(reorder=false,fit=false){const rows=routeRows();if(!rows.length){clearTaskRoute();return;}const version=++routeGeneration,session=sessionVersion,origin={...fieldLocation},key=routeKey();routePlanning=true;routeAttempt=key;routeOrigin=origin;pathPlan=null;routeSignature='';routeMessage('Loading mapped campus paths…');refreshMapData();try{const data=await CampusRouting.load();if(version!==routeGeneration||session!==sessionVersion||!canPage('mapPage'))return;if(key!==routeKey()){routePlanning=false;routeAttempt='';scheduleRouteRefresh();return;}const result=CampusRouting.plan(data,origin,rows.map(b=>({...b,rank:collectionRank(b)})),reorder?routeMode:'fixed');if(reorder)routeIds=result.ids;pathPlan=result;routeSignature=routeKey();routeAttempt=routeSignature;const count=result.unreachable.length;routeMessage(result.connected?`${result.connected} routed stops · ${(result.total/1000).toFixed(2)} km · ${count?count+' not connected · ':''}Walking-path guide`:'No connected mapped path to these stops. Numbered stops only.');}catch(e){if(version!==routeGeneration||session!==sessionVersion)return;routeMessage('Campus path data unavailable. Numbered stops only. Toggle walking paths to retry.');}finally{if(version===routeGeneration&&session===sessionVersion){routePlanning=false;renderTasks();refreshMapData();if(fit)fitTaskRoute();}}}
function planTaskRoute(){if(!canPage('mapPage'))return;clearMapBinFocus();const chosen=taskSelected.size?eligibleTasks().filter(b=>taskSelected.has(b.uuid)):canPage('tasksPage')?visibleTasks():eligibleTasks();if(!chosen.length){showToast('No stops to plan. Check your selection or assigned zones.');return;}clearTaskRoute(false);routeMode=$('taskSort')?.value||'priority';routeIds=orderedTasks(chosen,routeMode).map(b=>b.uuid);if(mapSelectMode)endMapSelect();showPage('mapPage');refreshMapData();routeMessage(`${routeIds.length} numbered stops · Suggested collection order`);if(map?.loaded())fitTaskRoute();}
function toggleRoutePaths(){if(!canPage('mapPage')||!routeIds.length)return;clearMapBinFocus();routePathsEnabled=!routePathsEnabled;if(routePathsEnabled){calculateTaskRoute(false,true);}else{routeGeneration++;clearTimeout(routeTimer);routeTimer=null;routePlanning=false;pathPlan=null;routeOrigin=null;routeSignature='';routeAttempt='';routeMessage(`${routeIds.length} numbered stops · Suggested collection order`);refreshMapData();}}
async function collectSelected(){if(!canAction('collect')||busy||taskCollectPending||!taskSelected.size)return;const selected=eligibleTasks().filter(b=>taskSelected.has(b.uuid));if(!selected.length)return;if(selected.length>250){showToast('Select at most 250 bins at a time.');return;}if(!confirm(`Simulate collection for ${selected.length} bin${selected.length===1?'':'s'}? All three compartments of each selected bin will reset to 0%.`))return;const version=sessionVersion;taskCollectPending=true;busy=true;updateTaskControls();try{await getCsrf();const result=await api('/api/bins/dashboard/collect-group',{method:'POST',body:{uuids:selected.map(b=>b.uuid)}});if(version!==sessionVersion)return;for(const c of result){const b=selected.find(b=>b.uuid===c.binUuid);if(b){taskCompleted.set(b.uuid,{name:b.name,at:c.collectedAt});taskSelected.delete(b.uuid);}}routeIds=routeIds.filter(id=>!taskCompleted.has(id));endMapSelect();await refreshData();if(version===sessionVersion)showToast(`${result.length} bins collected. All compartments reset to 0%.`);}catch(e){if(version===sessionVersion){showToast('Group collection could not be confirmed. Refresh before retrying: '+e.message);await refreshData();}}finally{taskCollectPending=false;busy=false;if(version===sessionVersion){renderTasks();refreshMapData();}}}


// Backend notification preferences.
(() => {
    const originalRenderAlerts = renderAlerts;
    const originalClearSession = clearSession;
    let panel, emailBox, smsBox, saveButton, status;
    let loadedKey = null;
    let generation = 0;
    function setDisabled(disabled) {
        emailBox.disabled = disabled;
        smsBox.disabled = disabled;
        saveButton.disabled = disabled;
    }
    function accountKey() {
        return currentUser && canPage('alertsPage')
            ? sessionVersion + ':' + currentUser.email : null;
    }
    async function loadPreferences(key) {
        const request = ++generation;
        loadedKey = key;
        emailBox.checked = smsBox.checked = false;
        setDisabled(true);
        status.textContent = 'Loading notification preferences...';
        try {
            const prefs = await api('/api/auth/notifications');
            if (request !== generation || accountKey() !== key) return;
            emailBox.checked = !!prefs.email;
            smsBox.checked = !!prefs.sms;
            status.textContent = 'Alerts are limited to your authorized bins and zones.';
            setDisabled(false);
        } catch (e) {
            if (request !== generation || accountKey() !== key) return;
            loadedKey = null;
            status.textContent = 'Preferences unavailable: ' + e.message + '. Reopen Alerts to retry.';
        }
    }
    function createPanel(target) {
        panel = document.createElement('section');
        panel.id = 'backendNotificationSettings';
        panel.style.cssText = 'padding:14px 0;display:grid;gap:10px;';
        panel.innerHTML = `
            <h3>Notification preferences</h3>
            <label><input type="checkbox" id="backendEmailNotifications"> Email alerts</label>
            <label><input type="checkbox" id="backendSmsNotifications"> SMS alerts</label>
            <div><button type="button" class="action-button" id="backendSaveNotifications">Save preferences</button></div>
            <small class="settings-note" id="backendNotificationStatus" aria-live="polite"></small>`;
        // Mount the controls in the existing Delivery card, not the active-alerts list.
        const alertsPage = document.getElementById('alertsPage');
        const oldNote = alertsPage && [...alertsPage.querySelectorAll('p, small, div')].find(el =>
            el.children.length === 0 && el.textContent.includes('In-dashboard alerts are live') &&
            el.textContent.includes('not connected'));
        if (oldNote) {
            oldNote.textContent = 'In-dashboard alerts are live. Email and SMS preferences are saved to your account. External delivery requires configured email/SMS providers; browser push is not supported.';
            panel.querySelector('h3').remove();
            oldNote.insertAdjacentElement('afterend', panel);
        } else {
            const heading = alertsPage && [...alertsPage.querySelectorAll('h1,h2,h3,h4')].find(el =>
                el.textContent.trim().toLowerCase() === 'notification preferences');
            if (heading) {
                panel.querySelector('h3').remove();
                heading.insertAdjacentElement('afterend', panel);
            } else {
                target.insertAdjacentElement('beforebegin', panel);
            }
        }
        emailBox = panel.querySelector('#backendEmailNotifications');
        smsBox = panel.querySelector('#backendSmsNotifications');
        saveButton = panel.querySelector('#backendSaveNotifications');
        status = panel.querySelector('#backendNotificationStatus');
        setDisabled(true);
        saveButton.addEventListener('click', async () => {
            const key = accountKey();
            if (!key || loadedKey !== key || saveButton.disabled) return;
            const request = ++generation;
            const body = {email: emailBox.checked, sms: smsBox.checked};
            setDisabled(true);
            try {
                await getCsrf();
                if (request !== generation || accountKey() !== key) return;
                const prefs = await api('/api/auth/notifications', {method:'PUT', body});
                if (request !== generation || accountKey() !== key) return;
                emailBox.checked = !!prefs.email;
                smsBox.checked = !!prefs.sms;
                status.textContent = 'Notification preferences saved.';
                showToast('Notification preferences saved.');
            } catch (e) {
                if (request !== generation || accountKey() !== key) return;
                status.textContent = 'Could not save preferences: ' + e.message;
            } finally {
                if (request === generation && accountKey() === key) setDisabled(false);
            }
        });
    }
    function resetNotificationPanel() {
        generation++;
        loadedKey = null;
        if (panel) {
            panel.style.display = 'none';
            emailBox.checked = smsBox.checked = false;
            status.textContent = '';
            setDisabled(true);
        }
    }
    document.addEventListener('profileContactSaved', () => {
        resetNotificationPanel();
        if (accountKey()) renderAlerts();
    });
    clearSession = function (...args) {
        resetNotificationPanel();
        return originalClearSession.apply(this, args);
    };
    renderAlerts = function (...args) {
        const result = originalRenderAlerts.apply(this, args);
        const key = accountKey();
        if (!key) {
            resetNotificationPanel();
            return result;
        }
        const target = document.getElementById('activeAlertsList') || document.getElementById('alertsPage');
        if (!target) return result;
        if (!panel || !panel.isConnected) {
            createPanel(target);
            loadedKey = null;
        }
        panel.style.display = 'grid';
        if (loadedKey !== key) void loadPreferences(key);
        return result;
    };
})();
