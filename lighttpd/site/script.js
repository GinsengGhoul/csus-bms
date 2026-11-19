// ===============================
// PRESENTATION-ONLY ACCOUNTS + LOCAL PERMISSIONS
// Not secure authentication; the backend must enforce permissions in production.
// ===============================
const DEMO_ACCOUNTS = {
    "admin@csus.edu": {password: "123", role: "admin"},
    "employee1@csus.edu": {password: "123", role: "employee"}
};
const EMPLOYEE_PERMISSIONS_KEY = "csusEmployeePermissionsV1";
const EMPLOYEE_DEFAULTS = {
    pages: {overviewPage:true, mapPage:true, binsPage:true, analyticsPage:true, alertsPage:true},
    actions: {collect:false, add:false, edit:false, relocate:false, deactivate:false, delete:false},
    zoneIds: []
};
let employeePermissions = JSON.parse(JSON.stringify(EMPLOYEE_DEFAULTS));
let currentUser = null;
let binFormAction = "add";

function isAdmin() { return currentUser?.role === "admin"; }
function canPage(page) {
    if (!currentUser || !["overviewPage", "mapPage", "binsPage", "analyticsPage", "alertsPage", "permissionsPage"].includes(page)) return false;
    if (isAdmin()) return true;
    if (page === "permissionsPage") return false;
    return employeePermissions.pages[page] === true;
}
function canAction(action) {
    if (!currentUser || !["collect", "add", "edit", "relocate", "deactivate", "delete"].includes(action)) return false;
    if (isAdmin()) return true;
    const page = action === "collect" ? "mapPage" : "binsPage";
    return canPage(page) && employeePermissions.actions[action] === true;
}
function allowedZones() {
    return isAdmin() ? zones : zones.filter(zone => employeePermissions.zoneIds.includes(zone.id));
}
function canSeeBin(bin) {
    if (!bin || !currentUser) return false;
    if (isAdmin()) return true;
    const zone = getBinZone(bin.bin);
    return !!zone && employeePermissions.zoneIds.includes(zone.id);
}
function visibleBins() { return bins.filter(canSeeBin); }
function loadEmployeePermissions() {
    try {
        const saved = JSON.parse(localStorage.getItem(EMPLOYEE_PERMISSIONS_KEY) || "null");
        if (saved && typeof saved === "object") {
            for (const key of Object.keys(EMPLOYEE_DEFAULTS.pages)) {
                if (typeof saved.pages?.[key] === "boolean") employeePermissions.pages[key] = saved.pages[key];
            }
            for (const key of Object.keys(EMPLOYEE_DEFAULTS.actions)) {
                if (typeof saved.actions?.[key] === "boolean") employeePermissions.actions[key] = saved.actions[key];
            }
            if (Array.isArray(saved.zoneIds)) employeePermissions.zoneIds = saved.zoneIds.filter(id => typeof id === "string");
        }
    } catch (_) { /* Keep demo defaults. */ }
}
function saveEmployeePermissions() {
    try { localStorage.setItem(EMPLOYEE_PERMISSIONS_KEY, JSON.stringify(employeePermissions)); }
    catch (_) { showToast("Changes are active for this session but browser storage is unavailable."); }
    renderPermissionsPage();
}
function setEmployeePagePermission(page, enabled) {
    if (!isAdmin() || !(page in EMPLOYEE_DEFAULTS.pages)) return;
    employeePermissions.pages[page] = enabled;
    saveEmployeePermissions();
}
function setEmployeeActionPermission(action, enabled) {
    if (!isAdmin() || !(action in EMPLOYEE_DEFAULTS.actions)) return;
    employeePermissions.actions[action] = enabled;
    saveEmployeePermissions();
}
function setEmployeeZonePermission(zoneId, enabled) {
    if (!isAdmin() || !zones.some(zone => zone.id === zoneId)) return;
    const ids = new Set(employeePermissions.zoneIds);
    if (enabled) ids.add(zoneId); else ids.delete(zoneId);
    employeePermissions.zoneIds = [...ids];
    saveEmployeePermissions();
}
function renderPermissionsPage() {
    if (!isAdmin()) return;
    const list = document.getElementById("permissionsList");
    const options = [
        {page:"overviewPage", label:"Overview", actions:[]},
        {page:"mapPage", label:"Map", actions:[["collect", "Allow collection"]]},
        {page:"binsPage", label:"Bins", actions:[["add", "Add bin"], ["edit", "Edit / maintain bin"], ["relocate", "Relocate bin"], ["deactivate", "Deactivate / activate bin"], ["delete", "Delete bin"]]},
        {page:"analyticsPage", label:"Analytics", actions:[]},
        {page:"alertsPage", label:"Alerts", actions:[]}
    ];
    if (list) list.innerHTML = options.map(({page,label,actions}) => `
        <div class="permission-card">
            <label class="permission-row"><span>${label}</span><input type="checkbox" ${employeePermissions.pages[page] ? "checked" : ""} onchange="setEmployeePagePermission('${page}',this.checked)"></label>
            ${actions.length ? `<div class="permission-sublist" aria-label="${label} actions">${actions.map(([action,name]) => `
                <label class="permission-row"><span>${name}</span><input type="checkbox" ${employeePermissions.actions[action] ? "checked" : ""} ${!employeePermissions.pages[page] ? "disabled" : ""} onchange="setEmployeeActionPermission('${action}',this.checked)"></label>`).join("")}</div>` : ""}
        </div>`).join("");
    const zoneList = document.getElementById("employeeZonePermissions");
    if (zoneList) zoneList.innerHTML = zones.length ? zones.map(zone => `
        <label class="permission-zone-option"><span><i class="zone-color-dot" style="background:${zone.color}"></i>${escapeHtml(zone.name)} <small>(${zone.binIds.length} bins)</small></span>
        <input type="checkbox" ${employeePermissions.zoneIds.includes(zone.id) ? "checked" : ""} onchange="setEmployeeZonePermission('${zone.id}',this.checked)"></label>`).join("") : `<p class="zone-empty-note">No zones created yet. Go to Map → Manage Zones first.</p>`;
}
function applyRoleUI() {
    const userLabel = document.getElementById("currentUserEmail");
    const roleLabel = document.getElementById("currentUserRole");
    if (userLabel) userLabel.textContent = currentUser?.email || "Not signed in";
    if (roleLabel) roleLabel.textContent = isAdmin() ? "Demo administrator · Full access" : "Demo employee · Assigned zones only";
    document.getElementById("loginScreen")?.classList.toggle("hidden", !!currentUser);
    document.body.classList.toggle("auth-locked", !currentUser);
    document.querySelectorAll(".nav-link[data-page]").forEach(link => {
        link.classList.toggle("hidden", !canPage(link.dataset.page));
    });
    document.getElementById("zoneAdminCard")?.classList.toggle("hidden", !isAdmin());
    document.getElementById("addBinButton")?.classList.toggle("hidden", !canAction("add"));
    const note = document.getElementById("viewScopeNote");
    if (note) note.textContent = isAdmin() ? "All campus bins · All zones" : employeePermissions.zoneIds.length
        ? `Your assigned zones: ${allowedZones().map(z => z.name).join(", ") || "None available"}`
        : "No zones assigned yet. Ask an administrator to assign a zone in Permissions.";
}
function refreshAccountViews() {
    zoneVisibilityAll = true;
    visibleZoneKeys.clear();
    if (activePopup) { activePopup.remove(); activePopup = null; }
    if (zoneDraft) cancelZoneEditing();
    applyRoleUI();
    renderZoneControls();
    renderPermissionsPage();
    renderAll();
    renderBinsPage();
    refreshMapData();
    const first = [...document.querySelectorAll(".nav-link[data-page]")]
        .find(link => canPage(link.dataset.page))?.dataset.page;
    const activePage = document.querySelector(".page:not(.hidden)")?.id;
    document.querySelectorAll(".page").forEach(page => {
        if (!canPage(page.id)) page.classList.add("hidden");
    });
    const noAccess = document.getElementById("noAccessPage");
    if (noAccess) noAccess.classList.toggle("hidden", !!first || !currentUser);
    if (currentUser && first) showPage(canPage(activePage) ? activePage : first);
    if (map && map.getSource("bins")) {
        const bounds = new maplibregl.LngLatBounds();
        activeBins().forEach(bin => bounds.extend([bin.lon, bin.lat]));
        if (!bounds.isEmpty()) map.fitBounds(bounds, {padding:60, maxZoom:17, duration:0});
    }
}
function setAuthenticatedUser(user) {
    currentUser = user;
    applyRoleUI();
}
function handleLogin(event) {
    event.preventDefault();
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;
    const account = DEMO_ACCOUNTS[email];
    if (!account || account.password !== password) {
        document.getElementById("loginError")?.classList.remove("hidden");
        return;
    }
    const user = {email, role: account.role};
    sessionStorage.setItem("csusDemoUser", JSON.stringify({email}));
    document.getElementById("loginError")?.classList.add("hidden");
    document.getElementById("loginPassword").value = "";
    setAuthenticatedUser(user);
    loadNotificationSettings();
    refreshAccountViews();
}
function logoutUser() {
    sessionStorage.removeItem("csusDemoUser");
    setAuthenticatedUser(null);
    document.getElementById("loginPassword").value = "";
    document.getElementById("loginEmail").value = "admin@csus.edu";
    document.getElementById("loginError")?.classList.add("hidden");
    if (activePopup) { activePopup.remove(); activePopup = null; }
    document.getElementById("binModal")?.classList.add("hidden");
    document.getElementById("zoneNameModal")?.classList.add("hidden");
    if (zoneDraft) cancelZoneEditing();
    refreshMapData();
}
function loadDemoSession() {
    try {
        const saved = JSON.parse(sessionStorage.getItem("csusDemoUser"));
        const account = DEMO_ACCOUNTS[saved?.email];
        if (account) { setAuthenticatedUser({email:saved.email, role:account.role}); return; }
    } catch (_) {}
    setAuthenticatedUser(null);
    document.getElementById("loginEmail").value = "admin@csus.edu";
}

function recordBinUpdate(bin, action) {
    if (!bin) return;
    bin.lastModifiedAt = new Date();
    bin.lastModifiedBy = currentUser?.email || "System";
    bin.lastAction = action;
}

function formatAuditTime(bin) {
    if (!bin?.lastModifiedAt) return "No manual updates yet";
    const when = bin.lastModifiedAt instanceof Date ? bin.lastModifiedAt : new Date(bin.lastModifiedAt);
    return when.toLocaleString([], {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
}

function auditText(bin) {
    if (!bin?.lastModifiedAt) return "No manual updates yet";
    return `${bin.lastAction || "Updated"} · ${bin.lastModifiedBy || "Unknown user"} · ${formatAuditTime(bin)}`;
}

// ===============================
// NAVIGATION
// ===============================
function toggleMenu() {
    document.getElementById("sidebar").classList.toggle("open");
}

function showPage(pageId) {
    if (!canPage(pageId)) return;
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
        if (!mapInitialized) initializeMap();
        setTimeout(() => map && map.resize(), 100);
    }
    if (pageId === "binsPage") renderBinsPage();
    if (pageId === "analyticsPage") renderAnalytics();
    if (pageId === "alertsPage") renderAlerts();
    if (pageId === "permissionsPage") renderPermissionsPage();
}

// Compatibility wrappers from the previous version.
function showHome() { showPage("overviewPage"); }
function showMap() { showPage("mapPage"); }
function showDashboard() { showPage("overviewPage"); }

// ===============================
// BIN LOCATIONS
// ===============================
const bins = [{"bin": 2, "description": "Modoc Hall Back Door", "lat": 38.55323, "lon": -121.419},
    {"bin": 3, "description": "Test Bin", "lat": 38.55378, "lon": -121.42},
    {"bin": 4, "description": "Modoc Hall back patio", "lat": 38.55336, "lon": -121.419},
    {"bin": 5, "description": "Test", "lat": 38.55376, "lon": -121.419},
    {"bin": 6, "description": "No location description provided", "lat": 38.5528, "lon": -121.42},
    {"bin": 7, "description": "In front of doorway of Modoc Hall", "lat": 38.55296, "lon": -121.419},
    {
        "bin": 8,
        "description": "Behind the welcome center and near the parking structure 5.",
        "lat": 38.56471,
        "lon": -121.428
    },
    {"bin": 9, "description": "Near Utaps entrance and near parking structure 5.", "lat": 38.56447, "lon": -121.428},
    {"bin": 10, "description": "Infront of welcome center", "lat": 38.56448, "lon": -121.428},
    {"bin": 11, "description": "outside of parking structure 5.", "lat": 38.56428, "lon": -121.427},
    {"bin": 12, "description": "near parking lot near parking structure 5.", "lat": 38.56424, "lon": -121.427},
    {"bin": 13, "description": "Infront of athletic center", "lat": 38.56341, "lon": -121.428},
    {"bin": 14, "description": "in between two trees .", "lat": 38.56481, "lon": -121.429},
    {"bin": 15, "description": "Near apothecary garden", "lat": 38.56507, "lon": -121.428},
    {"bin": 16, "description": "On the side of Facilities main entrance.", "lat": 38.56344, "lon": -121.43},
    {"bin": 17, "description": "Near IM fields, and behind yosemite hall.", "lat": 38.5627, "lon": -121.428},
    {
        "bin": 18,
        "description": "Near IM fields more near yosemite and rockclimbing wall.",
        "lat": 38.56189,
        "lon": -121.427
    },
    {"bin": 19, "description": "Near elevator near solano hall.", "lat": 38.56195, "lon": -121.426},
    {"bin": 20, "description": "Near tennis courts and near some bunches.", "lat": 38.56126, "lon": -121.427},
    {"bin": 21, "description": "Infront of Yosemite hall nad near benches", "lat": 38.56288, "lon": -121.427},
    {"bin": 22, "description": "Infront of yosemite hall, best solanao halls stairs", "lat": 38.5623, "lon": -121.427},
    {"bin": 23, "description": "Located near west corner of sacramento hall", "lat": 38.56334, "lon": -121.427},
    {"bin": 24, "description": "Located near front door of sacramento hall", "lat": 38.56372, "lon": -121.426},
    {"bin": 25, "description": "Located between Sacramento hall and Lasen hall", "lat": 38.56327, "lon": -121.426},
    {"bin": 26, "description": "Located near main quad", "lat": 38.56324, "lon": -121.426},
    {"bin": 27, "description": "Located near sacramento hall going towards bus stop", "lat": 38.56391, "lon": -121.426},
    {"bin": 28, "description": "Located infront of bus stops near dorms", "lat": 38.56445, "lon": -121.426},
    {"bin": 29, "description": "Near hornet sign and bus stop", "lat": 38.56422, "lon": -121.426},
    {"bin": 30, "description": "North Main quad near bus stop", "lat": 38.56406, "lon": -121.425},
    {"bin": 31, "description": "north main quad near bus stop", "lat": 38.56383, "lon": -121.425},
    {"bin": 32, "description": "East main quad near shasta hall", "lat": 38.56417, "lon": -121.425},
    {"bin": 33, "description": "East main quad near riverfront center", "lat": 38.56378, "lon": -121.424},
    {"bin": 34, "description": "East of main quad near riverfront", "lat": 38.56349, "lon": -121.424},
    {"bin": 35, "description": "Near riverfront and mendocino hall", "lat": 38.56309, "lon": -121.424},
    {"bin": 36, "description": "located near entrance of lassen hall", "lat": 38.56287, "lon": -121.426},
    {"bin": 37, "description": "located behind lasssen and kaderma hall", "lat": 38.56242, "lon": -121.426},
    {"bin": 38, "description": "Located between lassen, kadema and java city", "lat": 38.56255, "lon": -121.425},
    {"bin": 39, "description": "located outside java city", "lat": 38.56286, "lon": -121.425},
    {"bin": 40, "description": "Located infront of douglas hall", "lat": 38.56275, "lon": -121.425},
    {"bin": 41, "description": "infront of shasta hall", "lat": 38.56432, "lon": -121.424},
    {"bin": 42, "description": "located behind shasta and near riverfront", "lat": 38.5641, "lon": -121.424},
    {"bin": 43, "description": "near state university drive and parking lot 3", "lat": 38.56407, "lon": -121.423},
    {"bin": 44, "description": "located between shasta and riverfront", "lat": 38.564, "lon": -121.424},
    {"bin": 45, "description": "across parking lot 2 and behind del norte hall", "lat": 38.56361, "lon": -121.423},
    {
        "bin": 46,
        "description": "located near parking lot 2, near del norte hall sign and near atms",
        "lat": 38.56317,
        "lon": -121.423
    },
    {"bin": 47, "description": "located near del norte hr entrance.", "lat": 38.56311, "lon": -121.424},
    {
        "bin": 48,
        "description": "located near starbucks and riverfront entrance",
        "lat": 38.56323,
        "lon": -121.424
    }, {
        "bin": 49,
        "description": "located near sitting area outside of starbucks and riverfront",
        "lat": 38.56321,
        "lon": -121.424
    }, {
        "bin": 50,
        "description": "located near back entrance near seating area near riverfront",
        "lat": 38.5629,
        "lon": -121.424
    }, {
        "bin": 51,
        "description": "located near main entrance of mendocino hall",
        "lat": 38.56259,
        "lon": -121.423
    }, {
        "bin": 52,
        "description": "located near north side entrance of sequoia hall",
        "lat": 38.56238,
        "lon": -121.423
    }, {
        "bin": 53,
        "description": "located near benches, west of sequoia hall",
        "lat": 38.56231,
        "lon": -121.423
    }, {"bin": 54, "description": "near main entrance of sequoia hall", "lat": 38.56215, "lon": -121.423}, {
        "bin": 55,
        "description": "near south end of sequoia hall",
        "lat": 38.56162,
        "lon": -121.423
    }, {"bin": 56, "description": "east of sequoia near entrance", "lat": 38.56217, "lon": -121.422}, {
        "bin": 57,
        "description": "between placer and mendocino hall",
        "lat": 38.56233,
        "lon": -121.423
    }, {"bin": 58, "description": "near calaveras and douglass hall", "lat": 38.56255, "lon": -121.424}, {
        "bin": 59,
        "description": "near douglass hall and benched",
        "lat": 38.56242,
        "lon": -121.425
    }, {"bin": 60, "description": "infront of douglass hall", "lat": 38.5623, "lon": -121.425}, {
        "bin": 61,
        "description": "located outside of kadema hall",
        "lat": 38.56221,
        "lon": -121.425
    }, {
        "bin": 62,
        "description": "near sitting areas infront of mariposa hall",
        "lat": 38.56176,
        "lon": -121.425
    }, {"bin": 63, "description": "near sitting area near alpine hall", "lat": 38.56195, "lon": -121.424}, {
        "bin": 64,
        "description": "near sitting area near alpine and placer hall",
        "lat": 38.56194,
        "lon": -121.424
    }, {
        "bin": 65,
        "description": "near sitting area of brighton and alpine hall",
        "lat": 38.5615,
        "lon": -121.424
    }, {"bin": 66, "description": "infront of alpine hall", "lat": 38.56153, "lon": -121.425}, {
        "bin": 67,
        "description": "located between mariposa and eurka hall",
        "lat": 38.56164,
        "lon": -121.425
    }, {"bin": 68, "description": "infront of brighton hall", "lat": 38.56119, "lon": -121.425}, {
        "bin": 69,
        "description": "near brighton hall sign",
        "lat": 38.56116,
        "lon": -121.424
    }, {
        "bin": 70,
        "description": "located near brighton hall and humboldt",
        "lat": 38.56125,
        "lon": -121.423
    }, {"bin": 71, "description": "infront of brighton hall", "lat": 38.56145, "lon": -121.424}, {
        "bin": 72,
        "description": "near moraga and sinclair rd near eureka hall",
        "lat": 38.56078,
        "lon": -121.425
    }, {
        "bin": 73,
        "description": "located near tenías courts and parking structure 1",
        "lat": 38.56047,
        "lon": -121.426
    }, {
        "bin": 74,
        "description": "near softball stadium, near college town drive and bus stop.",
        "lat": 38.55988,
        "lon": -121.428
    }, {"bin": 75, "description": "near elevators of solano", "lat": 38.56182, "lon": -121.426}, {
        "bin": 76,
        "description": "Located across of eurka hall and near library quad",
        "lat": 38.56066,
        "lon": -121.425
    }, {"bin": 77, "description": "located infront of Capistrano hall", "lat": 38.56018, "lon": -121.426}, {
        "bin": 78,
        "description": "located between parking structure 1 and capistrano hall",
        "lat": 38.5599,
        "lon": -121.426
    }, {"bin": 79, "description": "located behind saigon bay express pho", "lat": 38.5603, "lon": -121.425}, {
        "bin": 80,
        "description": "located infront of saigon bay express pho",
        "lat": 38.56016,
        "lon": -121.425
    }, {
        "bin": 81,
        "description": "west of library and near amador hall.",
        "lat": 38.55974,
        "lon": -121.424
    }, {
        "bin": 82,
        "description": "near sitting area near saigon bay express pho",
        "lat": 38.55965,
        "lon": -121.425
    }, {"bin": 83, "description": "near capistrano hall", "lat": 38.55975, "lon": -121.425}, {
        "bin": 84,
        "description": "near library quad",
        "lat": 38.56027,
        "lon": -121.424
    }, {"bin": 85, "description": "near libray entrance", "lat": 38.5602, "lon": -121.424}, {
        "bin": 86,
        "description": "near library entrance",
        "lat": 38.56017,
        "lon": -121.424
    }, {
        "bin": 87,
        "description": "near wileety and infront of library entrance",
        "lat": 38.56021,
        "lon": -121.424
    }, {"bin": 88, "description": "near library and union", "lat": 38.56043, "lon": -121.424}, {
        "bin": 89,
        "description": "near tschannen and library",
        "lat": 38.56042,
        "lon": -121.424
    }, {"bin": 90, "description": "near library quad going to grass area", "lat": 38.5605, "lon": -121.424}, {
        "bin": 91,
        "description": "near library quad and grass area",
        "lat": 38.56049,
        "lon": -121.424
    }, {"bin": 92, "description": "neat tschannen", "lat": 38.56072, "lon": -121.424}, {
        "bin": 93,
        "description": "located near stairs near guy west bridge",
        "lat": 38.56147,
        "lon": -121.422
    }, {
        "bin": 94,
        "description": "up the stairs going to guy west bridge between two benches",
        "lat": 38.56159,
        "lon": -121.422
    }, {
        "bin": 95,
        "description": "located near riverside hall and tschannen",
        "lat": 38.56074,
        "lon": -121.422
    }, {"bin": 96, "description": "infront of riverside hall", "lat": 38.56103, "lon": -121.422}, {
        "bin": 97,
        "description": "behind tschannen and state university drive",
        "lat": 38.56089,
        "lon": -121.421
    }, {"bin": 98, "description": "near stairs outside of tschannen", "lat": 38.56057, "lon": -121.422}, {
        "bin": 99,
        "description": "located infront it tschannen",
        "lat": 38.56059,
        "lon": -121.421
    }, {
        "bin": 100,
        "description": "near parking near university store, and tschannen",
        "lat": 38.5603,
        "lon": -121.421
    }, {
        "bin": 101,
        "description": "near parking near university’s store and tschannen",
        "lat": 38.56021,
        "lon": -121.421
    }, {
        "bin": 102,
        "description": "near tschannen and university store",
        "lat": 38.56041,
        "lon": -121.421
    }, {
        "bin": 103,
        "description": "located on 2nd floor near entrance of tschannen",
        "lat": 38.56061,
        "lon": -121.421
    }, {
        "bin": 104,
        "description": "near hornet express bus stop near state university drive",
        "lat": 38.5602,
        "lon": -121.42
    }, {"bin": 105, "description": "infront of hornet book store", "lat": 38.55983, "lon": -121.421}, {
        "bin": 106,
        "description": "near subway and hornet book store",
        "lat": 38.55977,
        "lon": -121.421
    }, {
        "bin": 107,
        "description": "located in between bookstore and union",
        "lat": 38.55965,
        "lon": -121.421
    }, {"bin": 108, "description": "near tschannen and union", "lat": 38.56015, "lon": -121.422}, {
        "bin": 109,
        "description": "infront of union and near peak adventure",
        "lat": 38.56023,
        "lon": -121.422
    }, {"bin": 110, "description": "near union and peak adventures", "lat": 38.56037, "lon": -121.422}, {
        "bin": 111,
        "description": "near water fountain infront of union",
        "lat": 38.55955,
        "lon": -121.421
    }, {"bin": 112, "description": "infront of serna plaza", "lat": 38.55943, "lon": -121.421}, {
        "bin": 113,
        "description": "near union entrance, near food court",
        "lat": 38.55965,
        "lon": -121.422
    }, {"bin": 114, "description": "located near food court", "lat": 38.55976, "lon": -121.422}, {
        "bin": 115,
        "description": "infront of union entrance near food court",
        "lat": 38.55973,
        "lon": -121.422
    }, {
        "bin": 116,
        "description": "near union book store and union entrance",
        "lat": 38.56002,
        "lon": -121.423
    }, {
        "bin": 117,
        "description": "near tschannen and union book store’s",
        "lat": 38.5592,
        "lon": -121.423
    }, {
        "bin": 118,
        "description": "near union and round table entrance",
        "lat": 38.55928,
        "lon": -121.423
    }, {"bin": 119, "description": "Near airc and library", "lat": 38.55898, "lon": -121.424}, {
        "bin": 120,
        "description": "near library entrance south",
        "lat": 38.55918,
        "lon": -121.424
    }, {
        "bin": 121,
        "description": "located near lower level of library and tahoe hall",
        "lat": 38.55888,
        "lon": -121.424
    }, {"bin": 122, "description": "near amador hall", "lat": 38.55919, "lon": -121.424}, {
        "bin": 123,
        "description": "near amador hall near baseball/ practice fields",
        "lat": 38.55897,
        "lon": -121.425
    }, {
        "bin": 124,
        "description": "located near amador hall, practice fields and tahoe hall",
        "lat": 38.55861,
        "lon": -121.425
    }, {"bin": 125, "description": "infront of tahoe hall", "lat": 38.55844, "lon": -121.424}, {
        "bin": 126,
        "description": "infront of tahoe hall",
        "lat": 38.55862,
        "lon": -121.424
    }, {
        "bin": 127,
        "description": "infront of tahoe hall towards the well",
        "lat": 38.5582,
        "lon": -121.424
    }, {
        "bin": 128,
        "description": "infront of tahoe hall and practice fields",
        "lat": 38.55803,
        "lon": -121.424
    }, {"bin": 129, "description": "parking structure 5", "lat": 38.56369, "lon": -121.429}, {
        "bin": 130,
        "description": "parking structure 5 near stairs and near welcome center",
        "lat": 38.56411,
        "lon": -121.428
    }, {
        "bin": 131,
        "description": "2nd level of parking structure near welcome center",
        "lat": 38.56423,
        "lon": -121.428
    }, {"bin": 132, "description": "2nd level of parking structure 5", "lat": 38.56367, "lon": -121.429}, {
        "bin": 133,
        "description": "parking structure 5 level 3 near welcome center",
        "lat": 38.5642,
        "lon": -121.428
    }, {"bin": 134, "description": "outside of the well", "lat": 38.55707, "lon": -121.423}, {
        "bin": 135,
        "description": "between bencia hall, the well and tahoe hall",
        "lat": 38.55791,
        "lon": -121.423
    }, {
        "bin": 136,
        "description": "near tahoe hall stairs and near airc with library",
        "lat": 38.55883,
        "lon": -121.423
    }, {"bin": 137, "description": "PS5 level 3 towards facilities", "lat": 38.56374, "lon": -121.429}, {
        "bin": 138,
        "description": "PS5 LEVEL 4 near welcome center",
        "lat": 38.56416,
        "lon": -121.428
    }, {"bin": 139, "description": "zone b PS5 level 4 near facilities", "lat": 38.56374, "lon": -121.429}, {
        "bin": 140,
        "description": "PS5 LEVEL 5 near welcome center zone b",
        "lat": 38.56429,
        "lon": -121.428
    }, {"bin": 141, "description": "ps5 lvl 5 near facilities zone b", "lat": 38.56382, "lon": -121.429}, {
        "bin": 142,
        "description": "located near serna plaza",
        "lat": 38.55987,
        "lon": -121.422
    }, {
        "bin": 143,
        "description": "Located outside Benicia hall zone a",
        "lat": 38.55794,
        "lon": -121.422
    }, {
        "bin": 144,
        "description": "Located outside children center zone a",
        "lat": 38.55871,
        "lon": -121.42
    }, {
        "bin": 145,
        "description": "Located outside of side entrance or art commons zone a",
        "lat": 38.55808,
        "lon": -121.42
    }, {
        "bin": 146,
        "description": "Located in front of campus police zone a",
        "lat": 38.55753,
        "lon": -121.42
    }, {
        "bin": 147,
        "description": "Side entrance of campus police zone a",
        "lat": 38.5573,
        "lon": -121.42
    }, {"bin": 148, "description": "located behind the well zone a", "lat": 38.5564, "lon": -121.425}, {
        "bin": 149,
        "description": "Located near the well and stadium zone a",
        "lat": 38.5561,
        "lon": -121.425
    }, {
        "bin": 150,
        "description": "Located near gate near stadium zone a",
        "lat": 38.55598,
        "lon": -121.424
    }, {
        "bin": 151,
        "description": "In front of broad athletic facility zone a",
        "lat": 38.5546,
        "lon": -121.423
    }, {"bin": 152, "description": "In front of alumni center zone a", "lat": 38.55488, "lon": -121.421}, {
        "bin": 153,
        "description": "Rear entrance of alumni center zone a",
        "lat": 38.55457,
        "lon": -121.421
    }, {"bin": 154, "description": "In front of sierra hall zone b", "lat": 38.56689, "lon": -121.426}, {
        "bin": 155,
        "description": "Located near dinning coms and sierra hall zone b",
        "lat": 38.56681,
        "lon": -121.426
    }, {
        "bin": 156,
        "description": "Located near Draper hall and hornet coms zone b",
        "lat": 38.56689,
        "lon": -121.426
    }, {
        "bin": 157,
        "description": "Located near Jenkins and hornet coms zone b",
        "lat": 38.56696,
        "lon": -121.425
    }, {
        "bin": 158,
        "description": "Located infront of Draper hall zone b",
        "lat": 38.5672,
        "lon": -121.425
    }, {
        "bin": 159,
        "description": "Located infront of Jenkins hall zone b",
        "lat": 38.5669,
        "lon": -121.425
    }, {
        "bin": 160,
        "description": "Located infront of hornet dinning coms zone b",
        "lat": 38.56722,
        "lon": -121.426
    }, {
        "bin": 161,
        "description": "Located near behind Draper hall zone b",
        "lat": 38.56746,
        "lon": -121.425
    }, {
        "bin": 162,
        "description": "Located infront of Jenkins hall zone b",
        "lat": 38.56669,
        "lon": -121.425
    }, {"bin": 163, "description": "Located behind sierra hall zone b", "lat": 38.56684, "lon": -121.427}, {
        "bin": 164,
        "description": "Located between Klamath and sierra hall zone b",
        "lat": 38.56656,
        "lon": -121.427
    }, {"bin": 165, "description": "Located infront of Klamath hall", "lat": 38.56645, "lon": -121.427}, {
        "bin": 166,
        "description": "Located infront of American River Courtyard Zone b",
        "lat": 38.56608,
        "lon": -121.426
    }, {"bin": 167, "description": "Located infront of ARC zone b", "lat": 38.56597, "lon": -121.426}, {
        "bin": 168,
        "description": "Infront of ARC zone b",
        "lat": 38.56589,
        "lon": -121.426
    }, {
        "bin": 169,
        "description": "Near sitting area of ARC market zone b",
        "lat": 38.56593,
        "lon": -121.426
    }, {
        "bin": 170,
        "description": "Located infront of ARC market near sitting area",
        "lat": 38.56586,
        "lon": -121.426
    }, {
        "bin": 171,
        "description": "Infront of ARC market near parking lot, zone b",
        "lat": 38.56582,
        "lon": -121.426
    }, {
        "bin": 172,
        "description": "Located near sitting area near ARC market between two trees zone b",
        "lat": 38.56578,
        "lon": -121.426
    }, {
        "bin": 173,
        "description": "Near basketball court behind dinning coms zone b",
        "lat": 38.56779,
        "lon": -121.426
    }, {"bin": 174, "description": "Located in the pool area", "lat": 38.56771, "lon": -121.425}, {
        "bin": 175,
        "description": "Practice Field Permanent Tri-bin",
        "lat": 38.55681,
        "lon": -121.425
    }, {"bin": 176, "description": "Stadium Permanent Tri-bin", "lat": 38.55524, "lon": -121.423}, {
        "bin": 177,
        "description": "Stadium Permanent Tri-bin",
        "lat": 38.55488,
        "lon": -121.423
    }, {"bin": 178, "description": "Baseball Field Permanent Tri-Bin", "lat": 38.55841, "lon": -121.426}, {
        "bin": 179,
        "description": "Beach Volleyball Permanent Tri-bin",
        "lat": 38.55996,
        "lon": -121.428
    }, {"bin": 180, "description": "Softball Field Permanent Tri-bin", "lat": 38.56061, "lon": -121.428}, {
        "bin": 181,
        "description": "Soccer Field Permanent Tri-bin",
        "lat": 38.56126,
        "lon": -121.428
    }, {"bin": 182, "description": "Soccer Field Permanent Tri-bin", "lat": 38.56168, "lon": -121.428}, {
        "bin": 183,
        "description": "Practice Field Permanent Tri-bin",
        "lat": 38.55747,
        "lon": -121.425
    }, {"bin": 184, "description": "Stadium Permanent Tri-bin", "lat": 38.55594, "lon": -121.423}, {
        "bin": 185,
        "description": "Stadium Permanent Tri-bin",
        "lat": 38.55669,
        "lon": -121.423
    }, {"bin": 186, "description": "Stadium Permanent Tri-bin", "lat": 38.55632, "lon": -121.423}, {
        "bin": 187,
        "description": "Stadium Permanent Tri-bin",
        "lat": 38.55656,
        "lon": -121.422
    }, {"bin": 188, "description": "Stadium Permanent Tri-bin", "lat": 38.55641, "lon": -121.423}, {
        "bin": 189,
        "description": "Stadium Permanent Tri-bin",
        "lat": 38.55615,
        "lon": -121.424
    }, {"bin": 190, "description": "Stadium Permanent Tri-bin", "lat": 38.55565, "lon": -121.424}, {
        "bin": 191,
        "description": "Stadium Permanent Tri-bin",
        "lat": 38.55498,
        "lon": -121.424
    }, {"bin": 192, "description": "Stadium Permanent Tri-bin", "lat": 38.55527, "lon": -121.422}, {
        "bin": 193,
        "description": "Stadium Permanent Tri-bin",
        "lat": 38.55578,
        "lon": -121.422
    }, {"bin": 194, "description": "Lot 2 Permanent Tri-bin", "lat": 38.5637, "lon": -121.423}, {
        "bin": 195,
        "description": "Lot 2 Permanent Tri-bin",
        "lat": 38.56442,
        "lon": -121.423
    }, {"bin": 196, "description": "Bookstore Tri-bin", "lat": 38.56008, "lon": -121.421}, {
        "bin": 197,
        "description": "Stadium Tri-Bin",
        "lat": 38.55544,
        "lon": -121.424
    }, {"bin": 198, "description": "Stadium Tri-Bin", "lat": 38.55565, "lon": -121.424}, {
        "bin": 199,
        "description": "Stadium Tri-Bin",
        "lat": 38.55503,
        "lon": -121.424
    }, {"bin": 200, "description": "No location description provided", "lat": 38.55632, "lon": -121.423}, {
        "bin": 201,
        "description": "No location description provided",
        "lat": 38.55546,
        "lon": -121.422
    }, {"bin": 202, "description": "No location description provided", "lat": 38.56034, "lon": -121.428}, {
        "bin": 203,
        "description": "No location description provided",
        "lat": 38.56109,
        "lon": -121.429
    }, {"bin": 204, "description": "No location description provided", "lat": 38.55664, "lon": -121.421}];

// ===============================
// DEMO SENSOR DATA
// ===============================
function randomPercent() { return Math.floor(Math.random() * 101); }
function randomInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

bins.forEach(bin => {
    bin.waste = {
        landfill: randomPercent(),
        recycling: randomPercent(),
        compost: randomPercent()
    };
    // Five-year batteries should normally remain healthy. Demo data keeps nearly
    // every sensor well above the low-battery threshold; two active bins are
    // assigned low values below after initialization so maintenance can be shown.
    bin.battery = randomInt(72, 100);
    bin.active = Math.random() > 0.035;
    bin.fillRate = randomInt(10, 55) / 10; // simulated % increase per hour

    // Each sensor has its own normal reporting interval. Lower-use locations can
    // report less often, while higher-use locations can report more frequently.
    const readingIntervals = [15, 30, 60, 120, 240];
    bin.averageReadingIntervalMinutes = readingIntervals[randomInt(0, readingIntervals.length - 1)];

    // Most demo sensors are still inside their normal reporting window.
    bin.lastReading = new Date(
        Date.now() - randomInt(0, Math.max(1, Math.floor(bin.averageReadingIntervalMinutes * 0.85))) * 60000
    );

    // Facilities currently averages about one collection per day per bin.
    bin.weeklyPickups = 7;
});

// Keep the demo realistic: only two active sensors begin with a low battery.
// The real backend will report whatever the hardware actually returns.
const activeDemoBins = bins.filter(bin => bin.active);
const demoLowBatteryBins = activeDemoBins.slice(0, 2);
const demoLowBatteryLevels = [18, 12];
demoLowBatteryBins.forEach((bin, index) => {
    bin.battery = demoLowBatteryLevels[index];
});

// Keep reliability visually high: only six active sensors begin with a missed
// reading, and a reading is not considered missed until it is at least 12 hours old.
const activeDemoMisses = activeDemoBins.slice(2, 8);
activeDemoMisses.forEach(bin => {
    bin.lastReading = new Date(Date.now() - randomInt(12 * 60 + 15, 18 * 60) * 60000);
});

// ===============================
// STATUS + DATA HELPERS
// ===============================
function activeBins() { return visibleBins().filter(bin => bin.active); }
function getHighestFill(bin) { return Math.max(bin.waste.landfill, bin.waste.recycling, bin.waste.compost); }
function getWasteStatus(bin) {
    const fill = getHighestFill(bin);
    if (fill >= 90) return "overflow";
    if (fill >= 70) return "nearly";
    if (fill >= 25) return "partial";
    return "empty";
}
function statusLabel(status) {
    return ({ overflow: "Overflowing", nearly: "Nearly Full", partial: "Partially Full", empty: "Empty", inactive: "Inactive" })[status] || status;
}
function statusColor(status) {
    return ({ overflow: "#fb7185", nearly: "#fbbf24", partial: "#38bdf8", empty: "#4ade80" })[status] || "#94a3b8";
}
function isLowBattery(bin) { return bin.battery <= 20; }
function minutesSinceReading(bin) { return Math.max(0, Math.round((Date.now() - bin.lastReading.getTime()) / 60000)); }
function hasMissedReading(bin) {
    return bin.active && minutesSinceReading(bin) >= 12 * 60;
}
function calculateAverage(type, list = activeBins()) {
    if (!list.length) return 0;
    return Math.round(list.reduce((sum, bin) => sum + bin.waste[type], 0) / list.length);
}
function predictedHoursUntilFull(bin) {
    const fill = getHighestFill(bin);
    if (fill >= 90) return 0;
    return Math.max(0, (90 - fill) / Math.max(bin.fillRate, 0.5));
}
function predictionText(bin) {
    const hours = predictedHoursUntilFull(bin);
    if (hours <= 0) return "Full now";
    if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
    if (hours < 24) return `~${Math.round(hours)} hr`;
    return `~${Math.round(hours / 24)} d`;
}
function formatReading(bin) {
    const mins = minutesSinceReading(bin);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins} min ago`;
    return `${Math.round(mins / 60)} hr ago`;
}
function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"})[ch]);
}

// ===============================
// OVERVIEW
// ===============================
function renderOverview() {
    const active = activeBins();
    const counts = { empty: 0, partial: 0, nearly: 0, overflow: 0 };
    active.forEach(bin => counts[getWasteStatus(bin)]++);

    document.getElementById("emptyCount").textContent = counts.empty;
    document.getElementById("partialCount").textContent = counts.partial;
    document.getElementById("nearlyCount").textContent = counts.nearly;
    document.getElementById("overflowCount").textContent = counts.overflow;
    ["empty", "partial", "nearly", "overflow"].forEach(status => renderZoneStatusDetails(status, active));
    document.getElementById("needsCollectionCount").textContent = counts.nearly + counts.overflow;
    document.getElementById("lowBatteryCount").textContent = active.filter(isLowBattery).length;
    document.getElementById("offlineCount").textContent = active.filter(hasMissedReading).length;
    document.getElementById("activeBinCount").textContent = `${active.length} active bins`;
    document.getElementById("lastUpdated").textContent = `Updated ${new Date().toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})}`;

    ["landfill", "recycling", "compost"].forEach(type => {
        const average = calculateAverage(type, active);
        document.getElementById(`${type}Average`).textContent = `${average}%`;
        document.getElementById(`${type}Bar`).style.width = `${average}%`;
    });

    const predictions = [...active]
        .filter(bin => !hasMissedReading(bin))
        .sort((a,b) => predictedHoursUntilFull(a) - predictedHoursUntilFull(b))
        .slice(0, 5);
    document.getElementById("predictionList").innerHTML = predictions.length ? predictions.map(bin => `
        <div class="compact-item">
            <div><strong>Bin ${bin.bin}</strong><small>${escapeHtml(bin.description)}</small></div>
            <div class="compact-item-right"><strong>${predictionText(bin)}</strong><small>${getHighestFill(bin)}% full</small></div>
        </div>`).join("") : `<div class="compact-item"><span>No prediction data available.</span></div>`;

    const priority = [...active]
        .filter(bin => ["nearly", "overflow"].includes(getWasteStatus(bin)))
        .sort((a,b) => getHighestFill(b) - getHighestFill(a))
        .slice(0, 8);
    document.getElementById("priorityBinsBody").innerHTML = priority.length ? priority.map(bin => `
        <tr>
            <td><strong>#${bin.bin}</strong></td>
            <td>${escapeHtml(bin.description)}</td>
            <td><span class="status-pill ${getWasteStatus(bin)}">${getHighestFill(bin)}% · ${statusLabel(getWasteStatus(bin))}</span></td>
            <td>${bin.battery}%${isLowBattery(bin) ? " · Low" : ""}</td>
            <td class="${hasMissedReading(bin) ? "sensor-offline" : "sensor-online"}">${hasMissedReading(bin) ? "Missed reading" : "On schedule"}</td>
            <td>${predictionText(bin)}</td>
            <td><span class="zone-table-label">${escapeHtml(formatBinZone(bin))}</span></td>
        </tr>`).join("") : `<tr><td colspan="7">No bins currently require collection.</td></tr>`;
}

// ===============================
// DEMO ZONE MANAGEMENT (ADMIN VIEW)
// ===============================
// Zone membership is stored locally and is NOT employee access control.
const ZONE_STORAGE_KEY = "csusZonesV1";
const ZONE_COLORS = ["#c084fc", "#f59e0b", "#2dd4bf", "#f472b6", "#a3e635", "#60a5fa", "#fb923c", "#f87171"];
let zones = [];
let zoneDraft = null; // { id: null | zoneId, selected: Set<number> }
let zoneVisibilityAll = true;
let visibleZoneKeys = new Set();
let zoneDragStart = null;
let suppressMapClickUntil = 0;

function zoneKey(zone) { return `zone:${zone.id}`; }
function getBinZone(binNumber) {
    return zones.find(zone => zone.binIds.includes(Number(binNumber))) || null;
}
function formatBinZone(bin) { return getBinZone(bin.bin)?.name || "Unassigned"; }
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
function saveZonesToStorage() {
    try {
        localStorage.setItem(ZONE_STORAGE_KEY, JSON.stringify(zones));
        return true;
    } catch (_) {
        showToast("Zone could not be saved in this browser. Check storage settings.");
        return false;
    }
}
function loadZonesFromStorage() {
    try {
        const stored = JSON.parse(localStorage.getItem(ZONE_STORAGE_KEY) || "[]");
        if (!Array.isArray(stored)) return;
        const validBinNumbers = new Set(bins.map(bin => bin.bin));
        const claimed = new Set();
        zones = stored.filter(z => z && typeof z.id === "string" && /^z[\w-]+$/.test(z.id) && typeof z.name === "string" && Array.isArray(z.binIds))
            .map((z, i) => ({
                id: z.id,
                name: z.name.trim().slice(0, 60) || `Zone ${i + 1}`,
                color: ZONE_COLORS[i % ZONE_COLORS.length],
                binIds: z.binIds.map(Number).filter(id => validBinNumbers.has(id) && !claimed.has(id) && (claimed.add(id), true))
            }));
    } catch (_) { zones = []; }
    renderZoneControls();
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
                <button class="action-button danger" type="button" onclick="deleteZone('${zone.id}')">Delete</button>
            </div>`).join("") : `<p class="zone-empty-note">No zones yet. Create one to assign bins.</p>`;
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
function startCreateZone() { beginZoneEditing(null); }
function startEditZone(id) { beginZoneEditing(zones.find(zone => zone.id === id)); }
function beginZoneEditing(zone) {
    if (!isAdmin() || zone === undefined) return;
    zoneDraft = { id: zone?.id || null, selected: new Set(zone?.binIds || []) };
    document.getElementById("zoneAdminMenu").classList.add("hidden");
    document.getElementById("zoneAdminToggle").setAttribute("aria-expanded", "false");
    document.getElementById("zoneAdminToggle").disabled = true;
    document.getElementById("zoneEditorTitle").textContent = zone ? `Editing ${zone.name}` : "Create Zone";
    document.getElementById("zoneEditor").classList.remove("hidden");
    document.getElementById("filterMenu").classList.add("collapsed");
    if (activePopup) { activePopup.remove(); activePopup = null; }
    if (map) {
        map.dragPan.disable();
        map.boxZoom.disable();
        map.getCanvas().style.cursor = "crosshair";
    }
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
    document.getElementById("zoneCompleteButton").disabled = !count;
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
function finishZoneSelection() {
    if (!zoneDraft || !zoneDraft.selected.size) return;
    const existing = zones.find(zone => zone.id === zoneDraft.id);
    document.getElementById("zoneNameTitle").textContent = existing ? "Save Zone Changes" : "Name New Zone";
    document.getElementById("zoneNameInput").value = existing?.name || `Zone ${zones.length + 1}`;
    const moving = [...zoneDraft.selected].filter(id => {
        const zone = getBinZone(id);
        return zone && zone.id !== zoneDraft.id;
    }).length;
    const warning = document.getElementById("zoneMoveWarning");
    warning.classList.toggle("hidden", !moving);
    warning.textContent = `${moving} selected bin${moving === 1 ? " is" : "s are"} assigned to other zones. Saving will transfer them to this zone.`;
    document.getElementById("zoneNameModal").classList.remove("hidden");
    document.getElementById("zoneNameInput").focus();
    document.getElementById("zoneNameInput").select();
}
function closeZoneNameModal() { document.getElementById("zoneNameModal").classList.add("hidden"); }
function closeZoneNameModalFromBackdrop(event) { if (event.target.id === "zoneNameModal") closeZoneNameModal(); }
function saveZone(event) {
    event.preventDefault();
    if (!isAdmin()) return;
    if (!zoneDraft || !zoneDraft.selected.size) return;
    const name = document.getElementById("zoneNameInput").value.trim();
    if (!name || name.length > 60) { showToast("Enter a zone name (up to 60 characters)."); return; }
    if (zones.some(zone => zone.id !== zoneDraft.id && zone.name.toLowerCase() === name.toLowerCase())) {
        showToast("Another zone already has that name."); return;
    }
    const newZone = !zoneDraft.id;
    const id = zoneDraft.id || `z${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const selected = new Set(zoneDraft.selected);
    zones.forEach(zone => { if (zone.id !== id) zone.binIds = zone.binIds.filter(binId => !selected.has(binId)); });
    if (newZone) zones.push({ id, name, color: ZONE_COLORS[zones.length % ZONE_COLORS.length], binIds: [...selected] });
    else {
        const existing = zones.find(zone => zone.id === id);
        if (existing) { existing.name = name; existing.binIds = [...selected]; }
    }
    const stored = saveZonesToStorage();
    closeZoneNameModal();
    cancelZoneEditing();
    zoneVisibilityAll = true;
    visibleZoneKeys.clear();
    renderZoneControls();
    renderPermissionsPage();
    renderAll();
    if (stored) showToast(`${name} ${newZone ? "created" : "updated"} with ${selected.size} bins.`);
    else showToast(`${name} updated for this session, but browser storage is unavailable.`);
}
function cancelZoneEditing() {
    zoneDraft = null;
    zoneDragStart = null;
    document.getElementById("zoneEditor").classList.add("hidden");
    document.getElementById("zoneSelectionRectangle").classList.add("hidden");
    document.getElementById("zoneAdminToggle").disabled = false;
    if (map) {
        map.dragPan.enable();
        map.boxZoom.enable();
        map.getCanvas().style.cursor = "";
    }
    refreshMapData();
}
function deleteZone(id) {
    if (!isAdmin()) return;
    const zone = zones.find(z => z.id === id);
    if (!zone) return;
    if (!window.confirm(`Delete ${zone.name}? Its ${zone.binIds.length} bins will become unassigned.`)) return;
    zones = zones.filter(z => z.id !== id);
    saveZonesToStorage();
    zoneVisibilityAll = true;
    visibleZoneKeys.clear();
    renderZoneControls();
    renderPermissionsPage();
    renderAll();
    showToast(`${zone.name} deleted; its bins are now unassigned.`);
}
function updateZoneBinNumber(original, updated) {
    if (Number(original) === Number(updated)) return;
    zones.forEach(zone => {
        zone.binIds = zone.binIds.map(id => id === Number(original) ? Number(updated) : id);
    });
    saveZonesToStorage();
    renderZoneControls();
}

// ===============================
// MAP
// ===============================
let map;
let mapInitialized = false;
let activePopup = null;
const mapFilterState = { overflow: true, nearly: true, partial: true, empty: true };
let lowBatteryOnly = false;

function buildBinGeoJSON() {
    // Editing always shows every bin (including inactive), regardless of filters.
    const features = (zoneDraft && isAdmin() ? bins : activeBins())
        .filter(bin => zoneDraft || binMatchesZoneVisibility(bin))
        // Low-battery mode overrides only fullness; zone filtering still applies.
        .filter(bin => zoneDraft || (lowBatteryOnly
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
                strokeColor: isLowBattery(bin) && bin.active ? "#2563eb" : "#0f172a",
                strokeWidth: isLowBattery(bin) && bin.active ? 4 : 2,
                zoneColor: zone?.color || "#64748b",
                ringOpacity: zones.length ? (zone ? 0.95 : 0.35) : 0,
                selected: !!zoneDraft?.selected.has(bin.bin)
            }
        });
        });
    return { type: "FeatureCollection", features };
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
        map.on("mouseenter", "bin-points", () => map.getCanvas().style.cursor = zoneDraft ? "crosshair" : "pointer");
        map.on("mouseleave", "bin-points", () => map.getCanvas().style.cursor = zoneDraft ? "crosshair" : "");
        map.on("mousedown", event => {
            if (!zoneDraft || event.originalEvent.button !== 0) return;
            event.preventDefault();
            zoneDragStart = { x: event.point.x, y: event.point.y };
        });
        map.on("mousemove", event => {
            if (!zoneDraft || !zoneDragStart) return;
            const {x, y} = zoneDragStart;
            const end = event.point;
            if (Math.hypot(end.x - x, end.y - y) < 5) return;
            const rect = document.getElementById("zoneSelectionRectangle");
            Object.assign(rect.style, {
                left: `${Math.min(x, end.x)}px`, top: `${Math.min(y, end.y)}px`,
                width: `${Math.abs(end.x - x)}px`, height: `${Math.abs(end.y - y)}px`
            });
            rect.classList.remove("hidden");
        });
        map.on("mouseup", event => {
            if (!zoneDraft || !zoneDragStart) return;
            const start = zoneDragStart;
            zoneDragStart = null;
            document.getElementById("zoneSelectionRectangle").classList.add("hidden");
            if (Math.hypot(start.x - event.point.x, start.y - event.point.y) >= 5) {
                addDraftBinsFromRectangle(start, event.point);
                suppressMapClickUntil = Date.now() + 350;
            }
        });
        map.on("click", "bin-points", event => {
            const feature = event.features?.[0];
            if (!feature) return;
            const bin = bins.find(item => item.bin === Number(feature.properties.bin));
            if (!canSeeBin(bin) || Date.now() < suppressMapClickUntil) return;
            if (zoneDraft) { toggleDraftBin(bin.bin); return; }
            if (activePopup) activePopup.remove();
            activePopup = new maplibregl.Popup({ offset: 12, maxWidth: "330px" })
                .setLngLat(feature.geometry.coordinates)
                .setHTML(createPopup(bin))
                .addTo(map);
        });
        const bounds = new maplibregl.LngLatBounds();
        activeBins().forEach(bin => bounds.extend([bin.lon, bin.lat]));
        if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 17, duration: 0 });
    });
    mapInitialized = true;
}

function toggleFilterMenu() { document.getElementById("filterMenu").classList.toggle("collapsed"); }
function updateStatusFilter(status, checked) { mapFilterState[status] = checked; refreshMapData(); }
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
    const source = map.getSource("bins");
    if (source) source.setData(buildBinGeoJSON());
}
function getStatusClass(percent) {
    if (percent >= 90) return "status-red";
    if (percent >= 70) return "status-yellow";
    if (percent >= 25) return "status-blue";
    return "status-green";
}
function createPopup(bin) {
    return `<div class="bin-popup">
        <div class="popup-title">Bin ${bin.bin}</div>
        <div class="popup-location">${escapeHtml(bin.description)}</div>
        <div class="last-reading">Zone: ${escapeHtml(getBinZone(bin.bin)?.name || "Unassigned")}</div>
        <div class="last-reading">Last reading: ${formatReading(bin)} ${hasMissedReading(bin) ? "· Missed expected reading" : ""}</div>
        <div class="last-reading audit-reading">Last update: ${escapeHtml(auditText(bin))}</div>
        <div class="waste-row"><div class="waste-icon ${getStatusClass(bin.waste.landfill)}">🗑️</div><div>Landfill</div><strong>${bin.waste.landfill}%</strong></div>
        <div class="waste-row"><div class="waste-icon ${getStatusClass(bin.waste.recycling)}">♻️</div><div>Recycling</div><strong>${bin.waste.recycling}%</strong></div>
        <div class="waste-row"><div class="waste-icon ${getStatusClass(bin.waste.compost)}">🌱</div><div>Compost</div><strong>${bin.waste.compost}%</strong></div>
        <div class="waste-row"><div class="waste-icon status-blue">🔋</div><div>Battery</div><strong>${bin.battery}%</strong></div>
        <div class="waste-row"><div>⏱</div><div>Predicted full</div><strong>${predictionText(bin)}</strong></div>
        ${canAction("collect") ? `<button class="update-button" onclick="simulateCollection(${bin.bin})">Simulate Collection</button>` : ""}
    </div>`;
}
function simulateCollection(binNumber) {
    const bin = bins.find(item => item.bin === binNumber);
    if (!canAction("collect") || !canSeeBin(bin)) { showToast("Collection is not permitted for this bin."); return; }
    bin.waste = { landfill: 0, recycling: 0, compost: 0 };
    bin.lastReading = new Date();
    recordBinUpdate(bin, "Collection recorded");
    refreshMapData();
    renderAll();
    if (activePopup) activePopup.setHTML(createPopup(bin));
    showToast(`Bin ${bin.bin} marked collected in demo data.`);
}
function updateBin(binNumber) { simulateCollection(binNumber); }

// ===============================
// BIN MANAGEMENT
// ===============================
function setBinStatusFilter(value) {
    const select = document.getElementById("binStatusFilter");
    if (select) { select.value = value; renderBinsPage(); }
}
function renderBinsPage() {
    const search = (document.getElementById("binSearch")?.value || "").trim().toLowerCase();
    const filter = document.getElementById("binStatusFilter")?.value || "all";
    const zoneFilter = document.getElementById("binZoneFilter")?.value || "all";
    let list = visibleBins().filter(bin => bin.bin.toString().includes(search) || bin.description.toLowerCase().includes(search));
    list = list.filter(bin => zoneFilter === "all" || (zoneFilter === "unassigned"
        ? !getBinZone(bin.bin)
        : zoneKey(getBinZone(bin.bin) || {id:""}) === zoneFilter));
    list = list.filter(bin => {
        if (filter === "all") return true;
        if (filter === "inactive") return !bin.active;
        if (!bin.active) return false;
        if (filter === "service") return ["nearly", "overflow"].includes(getWasteStatus(bin));
        return getWasteStatus(bin) === filter;
    });
    document.getElementById("binResultsCount").textContent = `${list.length} bin${list.length === 1 ? "" : "s"}`;
    document.getElementById("binsTableBody").innerHTML = list.map(bin => {
        const status = bin.active ? getWasteStatus(bin) : "inactive";
        return `<tr>
            <td><strong>#${bin.bin}</strong></td><td>${escapeHtml(bin.description)}</td>
            <td><span class="zone-table-label">${getBinZone(bin.bin) ? `<i class="zone-color-dot" style="background:${getBinZone(bin.bin).color}"></i>${escapeHtml(getBinZone(bin.bin).name)}` : "Unassigned"}</span></td>
            <td><span class="status-pill ${status}">${statusLabel(status)}</span></td>
            <td>${bin.battery}%${isLowBattery(bin) ? " · Low" : ""}</td>
            <td>${formatReading(bin)}</td>
            <td class="audit-cell"><strong>${escapeHtml(bin.lastAction || "No manual updates")}</strong>${bin.lastModifiedAt ? `${escapeHtml(bin.lastModifiedBy || "Unknown user")} · ${formatAuditTime(bin)}` : "—"}</td>
            <td>${bin.active ? "Active" : "Inactive"}</td>
            <td>
                ${canAction("edit") ? `<button class="action-button" onclick="openEditBin(${bin.bin})">Edit</button>` : ""}
                ${canAction("relocate") ? `<button class="action-button" onclick="openEditBin(${bin.bin}, true)">Relocate</button>` : ""}
                ${canAction("deactivate") ? `<button class="action-button ${bin.active ? "danger" : ""}" onclick="toggleBinActive(${bin.bin})">${bin.active ? "Deactivate" : "Activate"}</button>` : ""}
                ${canAction("delete") ? `<button class="action-button danger" onclick="deleteBin(${bin.bin})">Delete</button>` : ""}
                ${!["add","edit","relocate","deactivate","delete"].some(canAction) ? `<span class="muted-text">View only</span>` : ""}
            </td></tr>`;
    }).join("") || `<tr><td colspan="9">No bins match these filters.</td></tr>`;
}
function updateBinZoneSelect(bin) {
    const picker = document.getElementById("binAssignZone");
    const selectZones = allowedZones();
    picker.innerHTML = (isAdmin() ? `<option value="">Unassigned</option>` : "") + selectZones.map(zone => `<option value="${zone.id}">${escapeHtml(zone.name)}</option>`).join("");
    const currentZone = bin && getBinZone(bin.bin);
    picker.value = currentZone && selectZones.some(zone => zone.id === currentZone.id)
        ? currentZone.id : (isAdmin() ? "" : selectZones[0]?.id || "");
    const zoneField = document.getElementById("binZoneField");
    zoneField.classList.toggle("hidden", !isAdmin() && !selectZones.length);
    picker.disabled = !isAdmin() && !selectZones.length;
}
function assignBinZone(binNumber, zoneId) {
    if (!isAdmin() && !employeePermissions.zoneIds.includes(zoneId)) return;
    zones.forEach(zone => { zone.binIds = zone.binIds.filter(id => id !== binNumber); });
    const target = zones.find(zone => zone.id === zoneId);
    if (target) target.binIds.push(binNumber);
    saveZonesToStorage();
}
function openAddBin() {
    if (!canAction("add")) return;
    if (!isAdmin() && !allowedZones().length) { showToast("Your account has no assigned zones."); return; }
    binFormAction = "add";
    document.getElementById("binNumberInput").disabled = false;
    updateBinZoneSelect(null);
    document.getElementById("binModalTitle").textContent = "Add Bin";
    document.getElementById("binForm").reset();
    document.getElementById("editingBinOriginal").value = "";
    document.getElementById("sensorMaintenanceSection").classList.add("hidden");
    document.getElementById("binAuditMeta").classList.add("hidden");
    document.getElementById("sensorTestResult").classList.add("hidden");
    document.getElementById("binModal").classList.remove("hidden");
}
function updateBinAuditMeta(bin) {
    const auditMeta = document.getElementById("binAuditMeta");
    if (!auditMeta || !bin) return;
    auditMeta.innerHTML = bin.lastModifiedAt
        ? `<strong>Last update:</strong> ${escapeHtml(bin.lastAction || "Updated")} · ${escapeHtml(bin.lastModifiedBy || "Unknown user")} · ${formatAuditTime(bin)}`
        : `<strong>Last update:</strong> No manual updates yet`;
    auditMeta.classList.remove("hidden");
}

function openEditBin(binNumber, relocateOnly = false) {
    const bin = bins.find(item => item.bin === binNumber);
    binFormAction = relocateOnly ? "relocate" : "edit";
    if (!canAction(binFormAction) || !canSeeBin(bin)) return;
    document.getElementById("binNumberInput").disabled = relocateOnly;
    updateBinZoneSelect(bin);
    document.getElementById("binModalTitle").textContent = relocateOnly ? `Relocate Bin ${bin.bin}` : `Edit Bin ${bin.bin}`;
    document.getElementById("editingBinOriginal").value = bin.bin;
    document.getElementById("binNumberInput").value = bin.bin;
    document.getElementById("binLocationInput").value = bin.description;
    document.getElementById("binLatInput").value = bin.lat;
    document.getElementById("binLonInput").value = bin.lon;

    updateBinAuditMeta(bin);

    const maintenance = document.getElementById("sensorMaintenanceSection");
    maintenance.classList.toggle("hidden", relocateOnly);
    document.getElementById("sensorTestResult").classList.add("hidden");
    if (!relocateOnly) updateEditSensorMaintenance(bin);

    document.getElementById("binModal").classList.remove("hidden");
}
function closeBinModal() { document.getElementById("binModal").classList.add("hidden"); }
function closeModalFromBackdrop(event) { if (event.target.id === "binModal") closeBinModal(); }

function getEditingBin() {
    const original = Number(document.getElementById("editingBinOriginal").value);
    const bin = bins.find(item => item.bin === original);
    return canAction("edit") && canSeeBin(bin) ? bin : null;
}

function updateEditSensorMaintenance(bin) {
    if (!bin) return;
    const batteryLevel = document.getElementById("editBatteryLevel");
    const lastReading = document.getElementById("editLastReading");
    const health = document.getElementById("editSensorHealth");

    batteryLevel.textContent = `${bin.battery}%${isLowBattery(bin) ? " · Low" : ""}`;
    lastReading.textContent = formatReading(bin);
    health.textContent = hasMissedReading(bin) ? "Missed reading" : "On schedule";
    health.className = `sensor-health-badge ${hasMissedReading(bin) ? "warning" : "ok"}`;
}

function replaceEditingBinBattery() {
    const bin = getEditingBin();
    if (!bin) return;

    bin.battery = 100;
    recordBinUpdate(bin, "Battery replaced");
    updateBinAuditMeta(bin);
    updateEditSensorMaintenance(bin);
    refreshMapData();
    renderAll();
    renderBinsPage();
    showToast(`Battery replaced for Bin ${bin.bin}. Battery level reset to 100%.`);
}

function testEditingBinSensor() {
    const bin = getEditingBin();
    if (!bin) return;

    if (!bin.active) {
        showToast(`Bin ${bin.bin} is inactive. Activate it before testing the sensor.`);
        return;
    }

    // Demo-only sensor test: create a fresh reading close to the current values,
    // then timestamp it as received now. The real version will request an actual
    // reading from the backend/sensor and display that response here.
    const jitterReading = value => Math.max(0, Math.min(100, value + randomInt(-4, 4)));
    bin.waste = {
        landfill: jitterReading(bin.waste.landfill),
        recycling: jitterReading(bin.waste.recycling),
        compost: jitterReading(bin.waste.compost)
    };
    bin.lastReading = new Date();
    recordBinUpdate(bin, "Sensor test initiated");
    updateBinAuditMeta(bin);

    updateEditSensorMaintenance(bin);
    refreshMapData();
    renderAll();
    renderBinsPage();

    const result = document.getElementById("sensorTestResult");
    result.innerHTML = `<strong>Test passed — fresh reading received.</strong><span>Landfill ${bin.waste.landfill}% · Recycling ${bin.waste.recycling}% · Compost ${bin.waste.compost}% · Just now</span>`;
    result.classList.remove("hidden");
    showToast(`Sensor test passed for Bin ${bin.bin}.`);
}
function saveBinForm(event) {
    event.preventDefault();
    if (!canAction(binFormAction)) return;
    const original = document.getElementById("editingBinOriginal").value;
    const binNumber = Number(document.getElementById("binNumberInput").value);
    const description = document.getElementById("binLocationInput").value.trim();
    const lat = Number(document.getElementById("binLatInput").value);
    const lon = Number(document.getElementById("binLonInput").value);
    const selectedZone = document.getElementById("binAssignZone").value;
    if ((!isAdmin() && !employeePermissions.zoneIds.includes(selectedZone)) || (selectedZone && !zones.some(z => z.id === selectedZone))) {
        showToast("Select a zone assigned to your account."); return;
    }
    const conflict = bins.find(bin => bin.bin === binNumber && String(bin.bin) !== original);
    if (conflict) { showToast(`Bin ${binNumber} already exists.`); return; }
    if (original) {
        const bin = bins.find(item => item.bin === Number(original));
        if (!canSeeBin(bin)) return;
        if (binFormAction === "relocate" && binNumber !== Number(original)) return;
        bin.bin = binNumber; bin.description = description; bin.lat = lat; bin.lon = lon;
        updateZoneBinNumber(original, binNumber);
        assignBinZone(binNumber, selectedZone);
        recordBinUpdate(bin, "Bin details updated");
        showToast(`Bin ${binNumber} updated.`);
    } else {
        const newBin = { bin: binNumber, description, lat, lon, waste: {landfill:0,recycling:0,compost:0}, battery:100, lastReading:new Date(), active:true, fillRate:2.5, averageReadingIntervalMinutes:60, weeklyPickups:7 };
        recordBinUpdate(newBin, "Bin added");
        bins.push(newBin);
        assignBinZone(binNumber, selectedZone);
        showToast(`Bin ${binNumber} added.`);
    }
    closeBinModal(); renderZoneControls(); refreshMapData(); renderAll(); renderBinsPage();
}
function toggleBinActive(binNumber) {
    const bin = bins.find(item => item.bin === binNumber);
    if (!canAction("deactivate") || !canSeeBin(bin)) return;
    bin.active = !bin.active;
    recordBinUpdate(bin, bin.active ? "Bin activated" : "Bin deactivated");
    refreshMapData(); renderAll(); renderBinsPage();
    showToast(`Bin ${bin.bin} ${bin.active ? "activated" : "deactivated"}.`);
}

function deleteBin(binNumber) {
    const bin = bins.find(item => item.bin === binNumber);
    if (!canAction("delete") || !canSeeBin(bin)) return;
    if (!window.confirm(`Delete Bin ${binNumber} from this demo session?`)) return;
    bins.splice(bins.indexOf(bin), 1);
    zones.forEach(zone => { zone.binIds = zone.binIds.filter(id => id !== binNumber); });
    saveZonesToStorage();
    if (activePopup) { activePopup.remove(); activePopup = null; }
    renderZoneControls();
    refreshMapData();
    renderAll();
    renderBinsPage();
    showToast(`Bin ${binNumber} removed from this demo session.`);
}

// ===============================
// ANALYTICS + EXPORT
// ===============================
let analyticsRange = "month";
let analyticsMonth = "2026-10"; // Show the most recent complete demo month first.

function clampPercent(value) {
    return Math.max(0, Math.min(100, Math.round(value)));
}

// Fixed, reproducible demo readings for every day of September and October 2026.
// These are simulated historical averages, not real sensor or backend readings.
function buildDemoHistory() {
    const history = {};
    for (const [monthKey, days, monthOffset] of [["2026-09", 30, 0], ["2026-10", 31, 30]]) {
        history[monthKey] = Array.from({length: days}, (_, index) => {
            const day = index + 1;
            const t = monthOffset + index;
            return {
                day,
                landfill: clampPercent(54 + (monthOffset ? 3 : 0) + 10 * Math.sin(t * 0.33) + 6 * Math.sin(t * 0.92)),
                recycling: clampPercent(46 + (monthOffset ? 2 : 0) + 9 * Math.sin(t * 0.25 + 1.2) + 5 * Math.cos(t * 0.81)),
                compost: clampPercent(49 + (monthOffset ? 4 : 0) + 8 * Math.cos(t * 0.29 + 0.5) + 6 * Math.sin(t * 0.77))
            };
        });
    }
    return history;
}

const demoFillHistory = buildDemoHistory();
function getVisibleDemoHistory() {
    if (isAdmin()) return demoFillHistory;
    const scoped = activeBins();
    const history = {};
    for (const [month, dayCount, offset] of [["2026-09",30,0], ["2026-10",31,30]]) {
        history[month] = Array.from({length:dayCount}, (_,idx) => {
            if (!scoped.length) return null;
            const t = idx + offset;
            const row = {day:idx + 1};
            for (const type of ["landfill","recycling","compost"]) {
                const shift = type === "landfill" ? 0 : type === "recycling" ? 1.3 : 2.6;
                row[type] = Math.round(scoped.reduce((sum,bin) =>
                    sum + clampPercent(bin.waste[type] + 11*Math.sin(t*.34 + bin.bin*.21 + shift)
                    + 5*Math.cos(t*.77 + bin.bin*.07 + shift)), 0) / scoped.length);
            }
            return row;
        });
    }
    return history;
}
const demoHistoryMonths = {
    "2026-09": {label: "September 2026", short: "Sep"},
    "2026-10": {label: "October 2026", short: "Oct"}
};

function setAnalyticsMonth(value) {
    if (!Object.prototype.hasOwnProperty.call(demoFillHistory, value)) return;
    analyticsMonth = value;
    analyticsRange = "month";
    renderFillHistoryChart();
}

function setAnalyticsRange(range) {
    analyticsRange = range === "year" ? "year" : "month";
    renderFillHistoryChart();
}

function renderFillHistoryChart() {
    const chart = document.getElementById("fillHistoryChart");
    if (!chart) return;

    const monthButton = document.getElementById("monthRangeButton");
    const yearButton = document.getElementById("yearRangeButton");
    const rangeLabel = document.getElementById("historyRangeLabel");
    const availabilityNote = document.getElementById("historyAvailabilityNote");

    monthButton?.classList.toggle("active", analyticsRange === "month");
    yearButton?.classList.toggle("active", analyticsRange === "year");

    const monthSelect = document.getElementById("historyMonthSelect");
    if (monthSelect) {
        monthSelect.value = analyticsMonth;
        monthSelect.classList.toggle("hidden", analyticsRange === "year");
    }

    const monthInfo = demoHistoryMonths[analyticsMonth];
    const displayedHistory = getVisibleDemoHistory();
    let labels = [];
    let rows = [];
    let activeIndexes = [];

    if (analyticsRange === "month") {
        rows = displayedHistory[analyticsMonth];
        labels = rows.map((row,idx) => String(idx + 1));
        activeIndexes = rows.flatMap((row,index) => row ? [index] : []);
        if (rangeLabel) rangeLabel.textContent = monthInfo.label;
        if (availabilityNote) availabilityNote.textContent = `Showing simulated ${isAdmin() ? "campus-wide" : "assigned-zone"} averages for ${monthInfo.label}. These are demo values, not stored sensor readings.${!activeBins().length ? " No bins are available for this account." : ""}`;
    } else {
        labels = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        const monthlyAverages = [displayedHistory["2026-09"], displayedHistory["2026-10"]].map(days => {
            const available = days.filter(Boolean);
            if (!available.length) return null;
            return Object.fromEntries(["landfill","recycling","compost"].map(type =>
                [type, Math.round(available.reduce((sum, row) => sum + row[type], 0) / available.length)]));
        });
        rows = labels.map((_, index) => index === 8 ? monthlyAverages[0] : index === 9 ? monthlyAverages[1] : null);
        activeIndexes = [8,9].filter(index => rows[index]);
        if (rangeLabel) rangeLabel.textContent = "2026";
        if (availabilityNote) availabilityNote.textContent = `September and October show simulated ${isAdmin() ? "campus-wide" : "assigned-zone"} monthly averages. Other months have no demo history.`;
    }

    const width = 1000;
    const height = 350;
    const margin = {left: 58, right: 22, top: 24, bottom: 54};
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const x = index => labels.length === 1 ? margin.left + plotWidth / 2 : margin.left + (index / (labels.length - 1)) * plotWidth;
    const y = value => margin.top + ((100 - value) / 100) * plotHeight;
    const step = labels.length > 1 ? plotWidth / (labels.length - 1) : plotWidth;

    const gridValues = [0,25,50,75,100];
    const grid = gridValues.map(value => `
        <line x1="${margin.left}" y1="${y(value)}" x2="${width-margin.right}" y2="${y(value)}" class="chart-grid-line" />
        <text x="${margin.left-12}" y="${y(value)+4}" text-anchor="end" class="chart-y-label">${value}%</text>
    `).join("");

    const noDataRects = rows.map((row,index) => {
        if (row) return "";
        const rectX = Math.max(margin.left, x(index) - step/2);
        const rectRight = Math.min(width-margin.right, x(index) + step/2);
        return `<rect x="${rectX}" y="${margin.top}" width="${Math.max(0,rectRight-rectX)}" height="${plotHeight}" class="chart-no-data-slot" />`;
    }).join("");

    const labelIndexes = analyticsRange === "month"
        ? new Set([0, 4, 9, 14, 19, 24, labels.length - 1])
        : new Set(labels.map((_, i) => i));

    const xLabels = labels.map((label,index) => {
        if (!labelIndexes.has(index)) return "";
        const available = activeIndexes.includes(index);
        return `<text x="${x(index)}" y="${height-20}" text-anchor="middle" class="chart-x-label ${available ? "has-data" : "no-data"}">${label}</text>`;
    }).join("");

    const series = [
        {key:"landfill", label:"Landfill", className:"line-landfill"},
        {key:"recycling", label:"Recycling", className:"line-recycling"},
        {key:"compost", label:"Compost", className:"line-compost"}
    ];

    const seriesSvg = series.map(seriesItem => {
        const points = rows.map((row,index) => row ? {index, value:row[seriesItem.key]} : null).filter(Boolean);
        const polyline = points.length > 1
            ? `<polyline points="${points.map(point => `${x(point.index)},${y(point.value)}`).join(" ")}" class="chart-series ${seriesItem.className}" />`
            : "";
        const dots = points.map(point => `
            <g>
                <circle cx="${x(point.index)}" cy="${y(point.value)}" r="4.5" class="chart-point ${seriesItem.className}" />
                <title>${seriesItem.label}: ${point.value}% · ${analyticsRange === "month" ? `${monthInfo.short} ${point.index + 1}, 2026` : labels[point.index] + " 2026"}</title>
            </g>
        `).join("");
        return polyline + dots;
    }).join("");

    chart.innerHTML = `
        <svg viewBox="0 0 ${width} ${height}" class="history-svg" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            ${noDataRects}
            ${grid}
            ${seriesSvg}
            ${xLabels}
            <text x="18" y="${margin.top + plotHeight/2}" transform="rotate(-90 18 ${margin.top + plotHeight/2})" text-anchor="middle" class="chart-axis-title">Average fill</text>
        </svg>
    `;
}

function renderAnalytics() {
    const active = activeBins();
    const averageWeeklyPickups = active.length
        ? Math.round(active.reduce((sum, bin) => sum + bin.weeklyPickups, 0) / active.length)
        : 0;
    document.getElementById("collectionFrequency").textContent = averageWeeklyPickups;

    const statuses = ["empty", "partial", "nearly", "overflow"];
    const total = Math.max(active.length, 1);
    document.getElementById("distributionBars").innerHTML = statuses.map(status => {
        const count = active.filter(bin => getWasteStatus(bin) === status).length;
        const pct = Math.round(count / total * 100);
        return `<div class="distribution-row"><span>${statusLabel(status)}</span><div class="distribution-track"><i style="width:${pct}%;background:${statusColor(status)}"></i></div><strong>${pct}%</strong></div>`;
    }).join("");

    renderFillHistoryChart();
}
function exportData() {
    if (!canPage("analyticsPage")) return;
    const header = ["bin","location","latitude","longitude","landfill_pct","recycling_pct","compost_pct","highest_fill_pct","status","battery_pct","last_reading","last_modified_at","last_modified_by","last_action","avg_reading_interval_min","active","missed_expected_reading"];
    const rows = visibleBins().map(bin => [bin.bin, bin.description, bin.lat, bin.lon, bin.waste.landfill, bin.waste.recycling, bin.waste.compost, getHighestFill(bin), getWasteStatus(bin), bin.battery, bin.lastReading.toISOString(), bin.lastModifiedAt ? new Date(bin.lastModifiedAt).toISOString() : "", bin.lastModifiedBy || "", bin.lastAction || "", bin.averageReadingIntervalMinutes, bin.active, hasMissedReading(bin)]);
    const csv = [header, ...rows].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], {type: "text/csv;charset=utf-8;"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `csus-bin-data-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    showToast("CSV export created.");
}

// ===============================
// ALERTS + NOTIFICATION SETTINGS
// ===============================
let pushPublicKey = null;

function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/-/g, "+")
        .replace(/_/g, "/");
    return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

async function enableBrowserNotifications() {
    const status = document.getElementById("pushStatus");
    if (!isAdmin()) {
        status.textContent = "Employee push subscriptions require backend zone filtering. Use this page for scoped demo alerts.";
        return;
    }

    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        status.textContent = "This browser does not support push notifications.";
        return;
    }

    if (!window.isSecureContext) {
        status.textContent = "Push notifications require HTTPS (localhost is allowed for development).";
        return;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
        status.textContent = "Notification permission was not granted.";
        return;
    }

    try {
        const keyResponse = await fetch("/api/push/public-key");
        if (!keyResponse.ok) throw new Error("VAPID public key is unavailable");
        pushPublicKey = (await keyResponse.text()).trim();
        if (!pushPublicKey) throw new Error("VAPID public key is not configured");

        const registration = await navigator.serviceWorker.register("/sw.js");
        let subscription = await registration.pushManager.getSubscription();

        if (!subscription) {
            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(pushPublicKey)
            });
        }

        const saveResponse = await fetch("/api/push/subscribe", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(subscription)
        });
        if (!saveResponse.ok) throw new Error("Subscription could not be saved");

        status.textContent = "Browser notifications are enabled on this device.";
        showToast("Browser notifications enabled.");
    } catch (error) {
        console.error("Push notification setup failed", error);
        status.textContent = "Could not enable browser notifications. Check the backend and HTTPS setup.";
    }
}

function renderAlerts() {
    const active = activeBins();
    const collection = active.filter(bin => ["nearly", "overflow"].includes(getWasteStatus(bin)));
    const battery = active.filter(isLowBattery);
    const offline = active.filter(hasMissedReading);
    document.getElementById("alertOverflowCount").textContent = collection.length;
    document.getElementById("alertBatteryCount").textContent = battery.length;
    document.getElementById("alertOfflineCount").textContent = offline.length;

    const alerts = [
        ...offline.map(bin => ({priority:0, color:"#fb7185", title:`Bin ${bin.bin} missed expected reading`, detail:`Expected about every ${bin.averageReadingIntervalMinutes} min · last reading ${formatReading(bin)}`, time:formatReading(bin)})),
        ...collection.map(bin => ({priority:1, color:statusColor(getWasteStatus(bin)), title:`Bin ${bin.bin} ${statusLabel(getWasteStatus(bin)).toLowerCase()}`, detail:`${getHighestFill(bin)}% highest compartment · ${escapeHtml(bin.description)}`, time:predictionText(bin)})),
        ...battery.map(bin => ({priority:2, color:"#fbbf24", title:`Bin ${bin.bin} low battery`, detail:`Battery at ${bin.battery}% · ${escapeHtml(bin.description)}`, time:"Maintenance"}))
    ].sort((a,b) => a.priority - b.priority).slice(0, 18);
    document.getElementById("activeAlertsList").innerHTML = alerts.length ? alerts.map(alert => `<div class="alert-item"><i style="background:${alert.color}"></i><div><strong>${alert.title}</strong><small>${alert.detail}</small></div><time>${alert.time}</time></div>`).join("") : `<div class="compact-item"><span>No active alerts.</span></div>`;
}
function saveNotificationSettings() {
    const email = document.getElementById("emailNotifications").checked;
    const text = document.getElementById("textNotifications").checked;
    const prediction = document.getElementById("predictionNotifications").checked;
    localStorage.setItem(`csusNotificationPreferences:${currentUser?.email}`, JSON.stringify({email, text, prediction}));
    showToast("Notification preferences saved locally. Backend delivery is not connected yet.");
}
function loadNotificationSettings() {
    document.getElementById("emailNotifications").checked = true;
    document.getElementById("textNotifications").checked = false;
    document.getElementById("predictionNotifications").checked = true;
    try {
        const saved = JSON.parse(localStorage.getItem(`csusNotificationPreferences:${currentUser?.email}`));
        if (!saved) return;
        document.getElementById("emailNotifications").checked = !!saved.email;
        document.getElementById("textNotifications").checked = !!saved.text;
        document.getElementById("predictionNotifications").checked = !!saved.prediction;
    } catch (_) {}
}

// ===============================
// UI UTILITIES + INITIAL RENDER
// ===============================
let toastTimer;
function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add("hidden"), 2600);
}
function renderAll() { renderOverview(); renderAnalytics(); renderAlerts(); }

document.addEventListener("DOMContentLoaded", () => {
    loadEmployeePermissions();
    loadDemoSession();
    loadNotificationSettings();
    loadZonesFromStorage();
    refreshAccountViews();
});
