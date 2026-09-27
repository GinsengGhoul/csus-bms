// ========================================
// SIDEBAR / NAVIGATION
// ========================================

function toggleMenu() {

    document
        .getElementById("sidebar")
        .classList
        .toggle("open");
}


function showHome() {

    document
        .getElementById("mapPage")
        .classList
        .add("hidden");

    document
        .getElementById("dashboardPage")
        .classList
        .add("hidden");

    document
        .getElementById("homePage")
        .classList
        .remove("hidden");

    document
        .getElementById("sidebar")
        .classList
        .remove("open");
}


function showMap() {

    document
        .getElementById("homePage")
        .classList
        .add("hidden");

    document
        .getElementById("dashboardPage")
        .classList
        .add("hidden");

    document
        .getElementById("mapPage")
        .classList
        .remove("hidden");

    document
        .getElementById("sidebar")
        .classList
        .remove("open");


    if (!mapInitialized) {
        initializeMap();
    }


    setTimeout(function () {

        if (map) {
            map.resize();
        }

    }, 100);
}


function showDashboard() {

    document
        .getElementById("homePage")
        .classList
        .add("hidden");

    document
        .getElementById("mapPage")
        .classList
        .add("hidden");

    document
        .getElementById("dashboardPage")
        .classList
        .remove("hidden");

    document
        .getElementById("sidebar")
        .classList
        .remove("open");


    renderDashboard();
}


// ========================================
// DASHBOARD
// ========================================

function renderDashboard() {

    const search =
        document
            .getElementById("dashboardSearch")
            .value
            .toLowerCase();


    const filteredBins =
        bins.filter(function (bin) {

            return (

                bin.bin
                    .toString()
                    .includes(search)

                ||

                bin.description
                    .toLowerCase()
                    .includes(search)

            );

        });


    const fullBins = [];
    const mediumBins = [];
    const emptyBins = [];


    filteredBins.forEach(function (bin) {

        const highestReading =
            Math.max(

                bin.waste.landfill,

                bin.waste.recycling,

                bin.waste.compost

            );


        if (highestReading >= 80) {

            fullBins.push(bin);

        }

        else if (highestReading >= 50) {

            mediumBins.push(bin);

        }

        else {

            emptyBins.push(bin);

        }

    });


    document
        .getElementById("totalBins")
        .textContent =
        bins.length;


    document
        .getElementById("fullCount")
        .textContent =
        fullBins.length + " bins";


    document
        .getElementById("mediumCount")
        .textContent =
        mediumBins.length + " bins";


    document
        .getElementById("emptyCount")
        .textContent =
        emptyBins.length + " bins";


    document
        .getElementById("landfillAverage")
        .textContent =
        calculateAverage("landfill") + "%";


    document
        .getElementById("recyclingAverage")
        .textContent =
        calculateAverage("recycling") + "%";


    document
        .getElementById("compostAverage")
        .textContent =
        calculateAverage("compost") + "%";


    document
        .getElementById("fullBins")
        .innerHTML =
        createBinTable(fullBins);


    document
        .getElementById("mediumBins")
        .innerHTML =
        createBinTable(mediumBins);


    document
        .getElementById("emptyBins")
        .innerHTML =
        createBinTable(emptyBins);
}


function calculateAverage(type) {

    let total = 0;


    bins.forEach(function (bin) {

        total +=
            bin.waste[type];

    });


    return Math.round(

        total /
        bins.length

    );
}


function createBinTable(binList) {

    if (binList.length === 0) {

        return `
            <p>
                No bins currently in this tier.
            </p>
        `;
    }


    let table = `

        <table class="bin-table">

            <thead>

                <tr>

                    <th>
                        Bin
                    </th>

                    <th>
                        Location
                    </th>

                    <th>
                        Trash
                    </th>

                    <th>
                        Recycle
                    </th>

                    <th>
                        Compost
                    </th>

                    <th>
                        Last Reading
                    </th>

                </tr>

            </thead>

            <tbody>
    `;


    binList.forEach(function (bin) {

        table += `

            <tr>

                <td>
                    ${bin.bin}
                </td>

                <td>
                    ${bin.description}
                </td>

                <td>
                    ${bin.waste.landfill}%
                </td>

                <td>
                    ${bin.waste.recycling}%
                </td>

                <td>
                    ${bin.waste.compost}%
                </td>

                <td>
                    ${bin.lastReading.toLocaleString()}
                </td>

            </tr>

        `;

    });


    table += `

            </tbody>

        </table>

    `;


    return table;
}


function toggleTier(tierId) {

    document
        .getElementById(tierId)
        .classList
        .toggle("hidden");
}


// ========================================
// BIN LOCATIONS
// ========================================

const bins = [

    {"bin": 2, "description": "Modoc Hall Back Door", "lat": 38.55323, "lon": -121.419},
    {"bin": 3, "description": "Test Bin", "lat": 38.55378, "lon": -121.42},
    {"bin": 4, "description": "Modoc Hall back patio", "lat": 38.55336, "lon": -121.419},
    {"bin": 5, "description": "Test", "lat": 38.55376, "lon": -121.419},
    {"bin": 6, "description": "No location description provided", "lat": 38.5528, "lon": -121.42},
    {"bin": 7, "description": "In front of doorway of Modoc Hall", "lat": 38.55296, "lon": -121.419},
    {"bin": 8, "description": "Behind the welcome center and near the parking structure 5.", "lat": 38.56471, "lon": -121.428},
    {"bin": 9, "description": "Near Utaps entrance and near parking structure 5.", "lat": 38.56447, "lon": -121.428},
    {"bin": 10, "description": "Infront of welcome center", "lat": 38.56448, "lon": -121.428},
    {"bin": 11, "description": "outside of parking structure 5.", "lat": 38.56428, "lon": -121.427},
    {"bin": 12, "description": "near parking lot near parking structure 5.", "lat": 38.56424, "lon": -121.427},
    {"bin": 13, "description": "Infront of athletic center", "lat": 38.56341, "lon": -121.428},
    {"bin": 14, "description": "in between two trees .", "lat": 38.56481, "lon": -121.429},
    {"bin": 15, "description": "Near apothecary garden", "lat": 38.56507, "lon": -121.428},
    {"bin": 16, "description": "On the side of Facilities main entrance.", "lat": 38.56344, "lon": -121.43},
    {"bin": 17, "description": "Near IM fields, and behind yosemite hall.", "lat": 38.5627, "lon": -121.428},
    {"bin": 18, "description": "Near IM fields more near yosemite and rockclimbing wall.", "lat": 38.56189, "lon": -121.427},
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
    {"bin": 46, "description": "located near parking lot 2, near del norte hall sign and near atms", "lat": 38.56317, "lon": -121.423},
    {"bin": 47, "description": "located near del norte hr entrance.", "lat": 38.56311, "lon": -121.424},
    {"bin": 48, "description": "located near starbucks and riverfront entrance", "lat": 38.56323, "lon": -121.424},
    {"bin": 49, "description": "located near sitting area outside of starbucks and riverfront", "lat": 38.56321, "lon": -121.424},
    {"bin": 50, "description": "located near back entrance near seating area near riverfront", "lat": 38.5629, "lon": -121.424},
    {"bin": 51, "description": "located near main entrance of mendocino hall", "lat": 38.56259, "lon": -121.423},
    {"bin": 52, "description": "located near north side entrance of sequoia hall", "lat": 38.56238, "lon": -121.423},
    {"bin": 53, "description": "located near benches, west of sequoia hall", "lat": 38.56231, "lon": -121.423},
    {"bin": 54, "description": "near main entrance of sequoia hall", "lat": 38.56215, "lon": -121.423},
    {"bin": 55, "description": "near south end of sequoia hall", "lat": 38.56162, "lon": -121.423},
    {"bin": 56, "description": "east of sequoia near entrance", "lat": 38.56217, "lon": -121.422},
    {"bin": 57, "description": "between placer and mendocino hall", "lat": 38.56233, "lon": -121.423},
    {"bin": 58, "description": "near calaveras and douglass hall", "lat": 38.56255, "lon": -121.424},
    {"bin": 59, "description": "near douglass hall and benched", "lat": 38.56242, "lon": -121.425},
    {"bin": 60, "description": "infront of douglass hall", "lat": 38.5623, "lon": -121.425},
    {"bin": 61, "description": "located outside of kadema hall", "lat": 38.56221, "lon": -121.425},
    {"bin": 62, "description": "near sitting areas infront of mariposa hall", "lat": 38.56176, "lon": -121.425},
    {"bin": 63, "description": "near sitting area near alpine hall", "lat": 38.56195, "lon": -121.424},
    {"bin": 64, "description": "near sitting area near alpine and placer hall", "lat": 38.56194, "lon": -121.424},
    {"bin": 65, "description": "near sitting area of brighton and alpine hall", "lat": 38.5615, "lon": -121.424},
    {"bin": 66, "description": "infront of alpine hall", "lat": 38.56153, "lon": -121.425},
    {"bin": 67, "description": "located between mariposa and eurka hall", "lat": 38.56164, "lon": -121.425},
    {"bin": 68, "description": "infront of brighton hall", "lat": 38.56119, "lon": -121.425},
    {"bin": 69, "description": "near brighton hall sign", "lat": 38.56116, "lon": -121.424},
    {"bin": 70, "description": "located near brighton hall and humboldt", "lat": 38.56125, "lon": -121.423},
    {"bin": 71, "description": "infront of brighton hall", "lat": 38.56145, "lon": -121.424},
    {"bin": 72, "description": "near moraga and sinclair rd near eureka hall", "lat": 38.56078, "lon": -121.425},
    {"bin": 73, "description": "located near tenías courts and parking structure 1", "lat": 38.56047, "lon": -121.426},
    {"bin": 74, "description": "near softball stadium, near college town drive and bus stop.", "lat": 38.55988, "lon": -121.428},
    {"bin": 75, "description": "near elevators of solano", "lat": 38.56182, "lon": -121.426},
    {"bin": 76, "description": "Located across of eurka hall and near library quad", "lat": 38.56066, "lon": -121.425},
    {"bin": 77, "description": "located infront of Capistrano hall", "lat": 38.56018, "lon": -121.426},
    {"bin": 78, "description": "located between parking structure 1 and capistrano hall", "lat": 38.5599, "lon": -121.426},
    {"bin": 79, "description": "located behind saigon bay express pho", "lat": 38.5603, "lon": -121.425},
    {"bin": 80, "description": "located infront of saigon bay express pho", "lat": 38.56016, "lon": -121.425},
    {"bin": 81, "description": "west of library and near amador hall.", "lat": 38.55974, "lon": -121.424},
    {"bin": 82, "description": "near sitting area near saigon bay express pho", "lat": 38.55965, "lon": -121.425},
    {"bin": 83, "description": "near capistrano hall", "lat": 38.55975, "lon": -121.425},
    {"bin": 84, "description": "near library quad", "lat": 38.56027, "lon": -121.424},
    {"bin": 85, "description": "near libray entrance", "lat": 38.5602, "lon": -121.424},
    {"bin": 86, "description": "near library entrance", "lat": 38.56017, "lon": -121.424},
    {"bin": 87, "description": "near wileety and infront of library entrance", "lat": 38.56021, "lon": -121.424},
    {"bin": 88, "description": "near library and union", "lat": 38.56043, "lon": -121.424},
    {"bin": 89, "description": "near tschannen and library", "lat": 38.56042, "lon": -121.424},
    {"bin": 90, "description": "near library quad going to grass area", "lat": 38.5605, "lon": -121.424},
    {"bin": 91, "description": "near library quad and grass area", "lat": 38.56049, "lon": -121.424},
    {"bin": 92, "description": "neat tschannen", "lat": 38.56072, "lon": -121.424},
    {"bin": 93, "description": "located near stairs near guy west bridge", "lat": 38.56147, "lon": -121.422},
    {"bin": 94, "description": "up the stairs going to guy west bridge between two benches", "lat": 38.56159, "lon": -121.422},
    {"bin": 95, "description": "located near riverside hall and tschannen", "lat": 38.56074, "lon": -121.422},
    {"bin": 96, "description": "infront of riverside hall", "lat": 38.56103, "lon": -121.422},
    {"bin": 97, "description": "behind tschannen and state university drive", "lat": 38.56089, "lon": -121.421},
    {"bin": 98, "description": "near stairs outside of tschannen", "lat": 38.56057, "lon": -121.422},
    {"bin": 99, "description": "located infront it tschannen", "lat": 38.56059, "lon": -121.421},
    {"bin": 100, "description": "near parking near university store, and tschannen", "lat": 38.5603, "lon": -121.421},
    {"bin": 101, "description": "near parking near university’s store and tschannen", "lat": 38.56021, "lon": -121.421},
    {"bin": 102, "description": "near tschannen and university store", "lat": 38.56041, "lon": -121.421},
    {"bin": 103, "description": "located on 2nd floor near entrance of tschannen", "lat": 38.56061, "lon": -121.421},
    {"bin": 104, "description": "near hornet express bus stop near state university drive", "lat": 38.5602, "lon": -121.42},
    {"bin": 105, "description": "infront of hornet book store", "lat": 38.55983, "lon": -121.421},
    {"bin": 106, "description": "near subway and hornet book store", "lat": 38.55977, "lon": -121.421},
    {"bin": 107, "description": "located in between bookstore and union", "lat": 38.55965, "lon": -121.421},
    {"bin": 108, "description": "near tschannen and union", "lat": 38.56015, "lon": -121.422},
    {"bin": 109, "description": "infront of union and near peak adventure", "lat": 38.56023, "lon": -121.422},
    {"bin": 110, "description": "near union and peak adventures", "lat": 38.56037, "lon": -121.422},
    {"bin": 111, "description": "near water fountain infront of union", "lat": 38.55955, "lon": -121.421},
    {"bin": 112, "description": "infront of serna plaza", "lat": 38.55943, "lon": -121.421},
    {"bin": 113, "description": "near union entrance, near food court", "lat": 38.55965, "lon": -121.422},
    {"bin": 114, "description": "located near food court", "lat": 38.55976, "lon": -121.422},
    {"bin": 115, "description": "infront of union entrance near food court", "lat": 38.55973, "lon": -121.422},
    {"bin": 116, "description": "near union book store and union entrance", "lat": 38.56002, "lon": -121.423},
    {"bin": 117, "description": "near tschannen and union book store’s", "lat": 38.5592, "lon": -121.423},
    {"bin": 118, "description": "near union and round table entrance", "lat": 38.55928, "lon": -121.423},
    {"bin": 119, "description": "Near airc and library", "lat": 38.55898, "lon": -121.424},
    {"bin": 120, "description": "near library entrance south", "lat": 38.55918, "lon": -121.424},
    {"bin": 121, "description": "located near lower level of library and tahoe hall", "lat": 38.55888, "lon": -121.424},
    {"bin": 122, "description": "near amador hall", "lat": 38.55919, "lon": -121.424},
    {"bin": 123, "description": "near amador hall near baseball/ practice fields", "lat": 38.55897, "lon": -121.425},
    {"bin": 124, "description": "located near amador hall, practice fields and tahoe hall", "lat": 38.55861, "lon": -121.425},
    {"bin": 125, "description": "infront of tahoe hall", "lat": 38.55844, "lon": -121.424},
    {"bin": 126, "description": "infront of tahoe hall", "lat": 38.55862, "lon": -121.424},
    {"bin": 127, "description": "infront of tahoe hall towards the well", "lat": 38.5582, "lon": -121.424},
    {"bin": 128, "description": "infront of tahoe hall and practice fields", "lat": 38.55803, "lon": -121.424},
    {"bin": 129, "description": "parking structure 5", "lat": 38.56369, "lon": -121.429},
    {"bin": 130, "description": "parking structure 5 near stairs and near welcome center", "lat": 38.56411, "lon": -121.428},
    {"bin": 131, "description": "2nd level of parking structure near welcome center", "lat": 38.56423, "lon": -121.428},
    {"bin": 132, "description": "2nd level of parking structure 5", "lat": 38.56367, "lon": -121.429},
    {"bin": 133, "description": "parking structure 5 level 3 near welcome center", "lat": 38.5642, "lon": -121.428},
    {"bin": 134, "description": "outside of the well", "lat": 38.55707, "lon": -121.423},
    {"bin": 135, "description": "between bencia hall, the well and tahoe hall", "lat": 38.55791, "lon": -121.423},
    {"bin": 136, "description": "near tahoe hall stairs and near airc with library", "lat": 38.55883, "lon": -121.423},
    {"bin": 137, "description": "PS5 level 3 towards facilities", "lat": 38.56374, "lon": -121.429},
    {"bin": 138, "description": "PS5 LEVEL 4 near welcome center", "lat": 38.56416, "lon": -121.428},
    {"bin": 139, "description": "zone b PS5 level 4 near facilities", "lat": 38.56374, "lon": -121.429},
    {"bin": 140, "description": "PS5 LEVEL 5 near welcome center zone b", "lat": 38.56429, "lon": -121.428},
    {"bin": 141, "description": "ps5 lvl 5 near facilities zone b", "lat": 38.56382, "lon": -121.429},
    {"bin": 142, "description": "located near serna plaza", "lat": 38.55987, "lon": -121.422},
    {"bin": 143, "description": "Located outside Benicia hall zone a", "lat": 38.55794, "lon": -121.422},
    {"bin": 144, "description": "Located outside children center zone a", "lat": 38.55871, "lon": -121.42},
    {"bin": 145, "description": "Located outside of side entrance or art commons zone a", "lat": 38.55808, "lon": -121.42},
    {"bin": 146, "description": "Located in front of campus police zone a", "lat": 38.55753, "lon": -121.42},
    {"bin": 147, "description": "Side entrance of campus police zone a", "lat": 38.5573, "lon": -121.42},
    {"bin": 148, "description": "located behind the well zone a", "lat": 38.5564, "lon": -121.425},
    {"bin": 149, "description": "Located near the well and stadium zone a", "lat": 38.5561, "lon": -121.425},
    {"bin": 150, "description": "Located near gate near stadium zone a", "lat": 38.55598, "lon": -121.424},
    {"bin": 151, "description": "In front of broad athletic facility zone a", "lat": 38.5546, "lon": -121.423},
    {"bin": 152, "description": "In front of alumni center zone a", "lat": 38.55488, "lon": -121.421},
    {"bin": 153, "description": "Rear entrance of alumni center zone a", "lat": 38.55457, "lon": -121.421},
    {"bin": 154, "description": "In front of sierra hall zone b", "lat": 38.56689, "lon": -121.426},
    {"bin": 155, "description": "Located near dinning coms and sierra hall zone b", "lat": 38.56681, "lon": -121.426},
    {"bin": 156, "description": "Located near Draper hall and hornet coms zone b", "lat": 38.56689, "lon": -121.426},
    {"bin": 157, "description": "Located near Jenkins and hornet coms zone b", "lat": 38.56696, "lon": -121.425},
    {"bin": 158, "description": "Located infront of Draper hall zone b", "lat": 38.5672, "lon": -121.425},
    {"bin": 159, "description": "Located infront of Jenkins hall zone b", "lat": 38.5669, "lon": -121.425},
    {"bin": 160, "description": "Located infront of hornet dinning coms zone b", "lat": 38.56722, "lon": -121.426},
    {"bin": 161, "description": "Located near behind Draper hall zone b", "lat": 38.56746, "lon": -121.425},
    {"bin": 162, "description": "Located infront of Jenkins hall zone b", "lat": 38.56669, "lon": -121.425},
    {"bin": 163, "description": "Located behind sierra hall zone b", "lat": 38.56684, "lon": -121.427},
    {"bin": 164, "description": "Located between Klamath and sierra hall zone b", "lat": 38.56656, "lon": -121.427},
    {"bin": 165, "description": "Located infront of Klamath hall", "lat": 38.56645, "lon": -121.427},
    {"bin": 166, "description": "Located infront of American River Courtyard Zone b", "lat": 38.56608, "lon": -121.426},
    {"bin": 167, "description": "Located infront of ARC zone b", "lat": 38.56597, "lon": -121.426},
    {"bin": 168, "description": "Infront of ARC zone b", "lat": 38.56589, "lon": -121.426},
    {"bin": 169, "description": "Near sitting area of ARC market zone b", "lat": 38.56593, "lon": -121.426},
    {"bin": 170, "description": "Located infront of ARC market near sitting area", "lat": 38.56586, "lon": -121.426},
    {"bin": 171, "description": "Infront of ARC market near parking lot, zone b", "lat": 38.56582, "lon": -121.426},
    {"bin": 172, "description": "Located near sitting area near ARC market between two trees zone b", "lat": 38.56578, "lon": -121.426},
    {"bin": 173, "description": "Near basketball court behind dinning coms zone b", "lat": 38.56779, "lon": -121.426},
    {"bin": 174, "description": "Located in the pool area", "lat": 38.56771, "lon": -121.425},
    {"bin": 175, "description": "Practice Field Permanent Tri-bin", "lat": 38.55681, "lon": -121.425},
    {"bin": 176, "description": "Stadium Permanent Tri-bin", "lat": 38.55524, "lon": -121.423},
    {"bin": 177, "description": "Stadium Permanent Tri-bin", "lat": 38.55488, "lon": -121.423},
    {"bin": 178, "description": "Baseball Field Permanent Tri-Bin", "lat": 38.55841, "lon": -121.426},
    {"bin": 179, "description": "Beach Volleyball Permanent Tri-bin", "lat": 38.55996, "lon": -121.428},
    {"bin": 180, "description": "Softball Field Permanent Tri-bin", "lat": 38.56061, "lon": -121.428},
    {"bin": 181, "description": "Soccer Field Permanent Tri-bin", "lat": 38.56126, "lon": -121.428},
    {"bin": 182, "description": "Soccer Field Permanent Tri-bin", "lat": 38.56168, "lon": -121.428},
    {"bin": 183, "description": "Practice Field Permanent Tri-bin", "lat": 38.55747, "lon": -121.425},
    {"bin": 184, "description": "Stadium Permanent Tri-bin", "lat": 38.55594, "lon": -121.423},
    {"bin": 185, "description": "Stadium Permanent Tri-bin", "lat": 38.55669, "lon": -121.423},
    {"bin": 186, "description": "Stadium Permanent Tri-bin", "lat": 38.55632, "lon": -121.423},
    {"bin": 187, "description": "Stadium Permanent Tri-bin", "lat": 38.55656, "lon": -121.422},
    {"bin": 188, "description": "Stadium Permanent Tri-bin", "lat": 38.55641, "lon": -121.423},
    {"bin": 189, "description": "Stadium Permanent Tri-bin", "lat": 38.55615, "lon": -121.424},
    {"bin": 190, "description": "Stadium Permanent Tri-bin", "lat": 38.55565, "lon": -121.424},
    {"bin": 191, "description": "Stadium Permanent Tri-bin", "lat": 38.55498, "lon": -121.424},
    {"bin": 192, "description": "Stadium Permanent Tri-bin", "lat": 38.55527, "lon": -121.422},
    {"bin": 193, "description": "Stadium Permanent Tri-bin", "lat": 38.55578, "lon": -121.422},
    {"bin": 194, "description": "Lot 2 Permanent Tri-bin", "lat": 38.5637, "lon": -121.423},
    {"bin": 195, "description": "Lot 2 Permanent Tri-bin", "lat": 38.56442, "lon": -121.423},
    {"bin": 196, "description": "Bookstore Tri-bin", "lat": 38.56008, "lon": -121.421},
    {"bin": 197, "description": "Stadium Tri-Bin", "lat": 38.55544, "lon": -121.424},
    {"bin": 198, "description": "Stadium Tri-Bin", "lat": 38.55565, "lon": -121.424},
    {"bin": 199, "description": "Stadium Tri-Bin", "lat": 38.55503, "lon": -121.424},
    {"bin": 200, "description": "No location description provided", "lat": 38.55632, "lon": -121.423},
    {"bin": 201, "description": "No location description provided", "lat": 38.55546, "lon": -121.422},
    {"bin": 202, "description": "No location description provided", "lat": 38.56034, "lon": -121.428},
    {"bin": 203, "description": "No location description provided", "lat": 38.56109, "lon": -121.429},
    {"bin": 204, "description": "No location description provided", "lat": 38.55664, "lon": -121.421}

];


// ========================================
// FAKE SENSOR DATA
// ========================================

bins.forEach(function (bin) {

    bin.waste = {

        landfill:
            randomPercent(),

        recycling:
            randomPercent(),

        compost:
            randomPercent()

    };


    bin.battery =
        randomPercent();


    bin.lastReading =
        new Date();
});


function randomPercent() {

    return Math.floor(

        Math.random() *
        101

    );
}


// ========================================
// MAP STATE
// ========================================

let map;

let mapInitialized =
    false;

let activePopup =
    null;

let activePopupBin =
    null;


/*
    waste   = trash fullness colors
    battery = battery percentage colors
*/

let mapMode =
    "waste";


const filterSelections = {

    waste: {

        full:
            true,

        medium:
            true,

        low:
            true

    },


    battery: {

        full:
            true,

        medium:
            true,

        low:
            true

    }

};


// ========================================
// FILTER DROPDOWN
// ========================================

function toggleFilterMenu() {

    const menu =
        document
            .getElementById(
                "filterMenu"
            );


    if (!menu) {
        return;
    }


    menu
        .classList
        .toggle(
            "hidden"
        );
}


// ========================================
// BATTERY MODE
// ========================================

function toggleBatteryMode() {

    const batteryCheckbox =
        document
            .getElementById(
                "batteryMode"
            );


    const wasteOptions =
        document
            .getElementById(
                "wasteFilterOptions"
            );


    const batteryOptions =
        document
            .getElementById(
                "batteryFilterOptions"
            );


    const batteryArrow =
        document
            .getElementById(
                "batteryArrow"
            );


    if (!batteryCheckbox) {
        return;
    }


    // ========================================
    // BATTERY ON
    // ========================================

    if (batteryCheckbox.checked) {

        mapMode =
            "battery";


        if (wasteOptions) {

            wasteOptions
                .classList
                .add(
                    "hidden"
                );

        }


        if (batteryOptions) {

            batteryOptions
                .classList
                .remove(
                    "hidden"
                );

        }


        if (batteryArrow) {

            batteryArrow
                .textContent =
                "▼";

        }

    }


        // ========================================
        // BATTERY OFF
    // ========================================

    else {

        mapMode =
            "waste";


        if (batteryOptions) {

            batteryOptions
                .classList
                .add(
                    "hidden"
                );

        }


        if (wasteOptions) {

            wasteOptions
                .classList
                .remove(
                    "hidden"
                );

        }


        if (batteryArrow) {

            batteryArrow
                .textContent =
                "▶";

        }

    }


    refreshMap();
}


// ========================================
// UPDATE WASTE OR BATTERY FILTER
// ========================================

function updateFilter(
    type,
    level,
    checked
) {

    if (!filterSelections[type]) {
        return;
    }


    if (
        filterSelections[type][level]
        === undefined
    ) {
        return;
    }


    filterSelections
        [type]
        [level] =
        checked;


    refreshMap();
}


// ========================================
// WASTE STATUS
// ========================================

function getWasteStatus(bin) {

    const highestReading =
        Math.max(

            bin.waste.landfill,

            bin.waste.recycling,

            bin.waste.compost

        );


    if (highestReading >= 80) {

        return "full";

    }


    if (highestReading >= 50) {

        return "medium";

    }


    return "low";
}


// ========================================
// BATTERY STATUS
// ========================================

function getBatteryStatus(bin) {

    if (bin.battery >= 80) {

        return "full";

    }


    if (bin.battery >= 50) {

        return "medium";

    }


    return "low";
}


// ========================================
// CURRENT MAP STATUS
// ========================================

function getCurrentStatus(bin) {

    if (mapMode === "battery") {

        return getBatteryStatus(
            bin
        );

    }


    return getWasteStatus(
        bin
    );
}


// ========================================
// MARKER COLOR
// ========================================

function getMarkerColor(bin) {

    const status =
        getCurrentStatus(
            bin
        );


    // ========================================
    // BATTERY COLORS
    // ========================================

    if (mapMode === "battery") {


        // FULL BATTERY

        if (status === "full") {

            return "#5B2C83";

        }


        // MEDIUM BATTERY

        if (status === "medium") {

            return "#9B59B6";

        }


        // LOW BATTERY

        return "#D7BDE2";
    }


    // ========================================
    // WASTE COLORS
    // ========================================


    // FULL BIN

    if (status === "full") {

        return "#E53935";

    }


    // MEDIUM BIN

    if (status === "medium") {

        return "#FFC107";

    }


    // LOW BIN

    return "#4CAF50";
}


// ========================================
// SENSOR ICON COLOR
// ========================================

function getStatusClass(percent) {

    if (percent >= 80) {

        return "status-red";

    }


    if (percent >= 50) {

        return "status-yellow";

    }


    return "status-green";
}


// ========================================
// BUILD GEOJSON
// ========================================

function buildBinGeoJSON() {

    return {

        type:
            "FeatureCollection",


        features:

            bins

                .filter(
                    function (bin) {


                        const status =
                            getCurrentStatus(
                                bin
                            );


                        return (
                            filterSelections
                                [mapMode]
                                [status]
                        );

                    }
                )


                .map(
                    function (bin) {


                        return {

                            type:
                                "Feature",


                            geometry: {

                                type:
                                    "Point",

                                coordinates: [

                                    bin.lon,

                                    bin.lat

                                ]

                            },


                            properties: {

                                bin:
                                bin.bin,

                                description:
                                bin.description,

                                status:
                                    getCurrentStatus(
                                        bin
                                    ),

                                markerColor:
                                    getMarkerColor(
                                        bin
                                    )

                            }

                        };

                    }
                )

    };
}


// ========================================
// CREATE MAP
// ========================================

function initializeMap() {

    map =
        new maplibregl.Map({

            container:
                "map",

            style:
                "https://tiles.openfreemap.org/styles/liberty",

            center: [

                -121.4250,

                38.5613

            ],

            zoom:
                16,

            maxZoom:
                20

        });


    // ========================================
    // ZOOM / ROTATION CONTROLS
    // ========================================

    map.addControl(

        new maplibregl
            .NavigationControl(),

        "bottom-right"

    );


    // ========================================
    // FULLSCREEN
    // ========================================

    map.addControl(

        new maplibregl
            .FullscreenControl(),

        "bottom-right"

    );


    // ========================================
    // USER GPS
    // ========================================

    map.addControl(

        new maplibregl
            .GeolocateControl({

                positionOptions: {

                    enableHighAccuracy:
                        true

                },

                trackUserLocation:
                    true,

                showUserHeading:
                    true

            }),

        "bottom-right"

    );


    // ========================================
    // MAP FINISHED LOADING
    // ========================================

    map.on(

        "load",

        function () {


            // ========================================
            // GEOJSON SOURCE
            // ========================================

            map.addSource(

                "bins",

                {

                    type:
                        "geojson",

                    data:
                        buildBinGeoJSON()

                }

            );


            // ========================================
            // BIN MARKER LAYER
            // ========================================

            map.addLayer({

                id:
                    "bin-points",

                type:
                    "circle",

                source:
                    "bins",

                paint: {


                    // Marker gets bigger when zoomed in

                    "circle-radius": [

                        "interpolate",

                        ["linear"],

                        ["zoom"],

                        14,
                        5,

                        17,
                        8,

                        20,
                        11

                    ],


                    // Each bin carries its own color

                    "circle-color": [

                        "get",

                        "markerColor"

                    ],


                    "circle-stroke-width":
                        2,


                    "circle-stroke-color":
                        "#222222"

                }

            });


            // ========================================
            // CLICK BIN
            // ========================================

            map.on(

                "click",

                "bin-points",

                function (event) {


                    if (
                        !event.features
                        ||
                        event.features.length
                        === 0
                    ) {

                        return;

                    }


                    const feature =
                        event.features[0];


                    const binNumber =
                        Number(

                            feature
                                .properties
                                .bin

                        );


                    const bin =
                        bins.find(
                            function (item) {

                                return (
                                    item.bin
                                    ===
                                    binNumber
                                );

                            }
                        );


                    if (!bin) {

                        return;

                    }


                    if (activePopup) {

                        activePopup
                            .remove();

                    }


                    activePopupBin =
                        bin.bin;


                    activePopup =
                        new maplibregl.Popup({

                            offset:
                                12,

                            maxWidth:
                                "320px"

                        })

                            .setLngLat(

                                feature
                                    .geometry
                                    .coordinates

                            )

                            .setHTML(

                                createPopup(
                                    bin
                                )

                            )

                            .addTo(
                                map
                            );

                }

            );


            // ========================================
            // POINTER CURSOR
            // ========================================

            map.on(

                "mouseenter",

                "bin-points",

                function () {

                    map
                        .getCanvas()
                        .style
                        .cursor =
                        "pointer";

                }

            );


            map.on(

                "mouseleave",

                "bin-points",

                function () {

                    map
                        .getCanvas()
                        .style
                        .cursor =
                        "";

                }

            );


            // ========================================
            // FIT ALL CAMPUS BINS
            // ========================================

            const bounds =
                new maplibregl
                    .LngLatBounds();


            bins.forEach(
                function (bin) {

                    bounds.extend([

                        bin.lon,

                        bin.lat

                    ]);

                }
            );


            if (!bounds.isEmpty()) {

                map.fitBounds(

                    bounds,

                    {

                        padding:
                            60,

                        maxZoom:
                            17,

                        duration:
                            0

                    }

                );

            }

        }

    );


    mapInitialized =
        true;
}


// ========================================
// REFRESH MAP
// ========================================

function refreshMap() {

    if (!map) {
        return;
    }


    const source =
        map
            .getSource(
                "bins"
            );


    if (!source) {
        return;
    }


    source
        .setData(

            buildBinGeoJSON()

        );
}


// ========================================
// CREATE POPUP
// ========================================

function createPopup(bin) {

    return `

        <div>

            <div class="popup-title">

                Bin ${bin.bin}

            </div>


            <div class="popup-location">

                ${bin.description}

            </div>


            <div class="last-reading">

                Last Reading:
                ${bin.lastReading.toLocaleString()}

            </div>


            <!-- LANDFILL -->

            <div class="waste-row">

                <div
                    class="waste-icon ${getStatusClass(
        bin.waste.landfill
    )}"
                >

                    🗑️

                </div>


                <div>

                    Landfill

                </div>


                <div>

                    <strong>

                        ${bin.waste.landfill}%

                    </strong>

                </div>

            </div>


            <!-- RECYCLING -->

            <div class="waste-row">

                <div
                    class="waste-icon ${getStatusClass(
        bin.waste.recycling
    )}"
                >

                    ♻️

                </div>


                <div>

                    Recycling

                </div>


                <div>

                    <strong>

                        ${bin.waste.recycling}%

                    </strong>

                </div>

            </div>


            <!-- COMPOST -->

            <div class="waste-row">

                <div
                    class="waste-icon ${getStatusClass(
        bin.waste.compost
    )}"
                >

                    🌱

                </div>


                <div>

                    Compost

                </div>


                <div>

                    <strong>

                        ${bin.waste.compost}%

                    </strong>

                </div>

            </div>


            <!-- BATTERY -->

            <div class="waste-row">

                <div
                    class="waste-icon battery-icon"
                >

                    🔋

                </div>


                <div>

                    Battery

                </div>


                <div>

                    <strong>

                        ${bin.battery}%

                    </strong>

                </div>

            </div>


            <button
                class="update-button"
                onclick="updateBin(${bin.bin})"
            >

                Update Sensor Data

            </button>

        </div>

    `;
}


// ========================================
// UPDATE FAKE SENSOR DATA
// ========================================

function updateBin(binNumber) {

    const bin =
        bins.find(
            function (item) {

                return (
                    item.bin
                    ===
                    binNumber
                );

            }
        );


    if (!bin) {

        return;

    }


    // Simulate tri-bin being emptied

    bin.waste.landfill =
        0;

    bin.waste.recycling =
        0;

    bin.waste.compost =
        0;


    // Battery is NOT reset

    bin.lastReading =
        new Date();


    // Refresh map colors / filters

    refreshMap();


    // Refresh popup if currently open

    if (
        activePopup
        &&
        activePopupBin
        ===
        binNumber
    ) {

        activePopup
            .setHTML(

                createPopup(
                    bin
                )

            );

    }


    // Refresh dashboard

    renderDashboard();
}