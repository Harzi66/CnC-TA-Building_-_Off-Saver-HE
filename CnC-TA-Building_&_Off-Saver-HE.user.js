// ==UserScript==
// @name           CnC-TA-Building_&_Off-Saver - HE
// @namespace      https://prodgame*.alliances.commandandconquer.com/*/index.aspx*
// @version        1.4.5
// @description    Speichert und lädt Gebäudeaufstellungen und Off-Formationen
// @author         Harzi
// @license         Harzi Harzi Free Use License
// @match          https://*.alliances.commandandconquer.com/*/index.aspx*
// @downloadURL    https://raw.githubusercontent.com/Harzi66/CnC-TA-Building_-_Off-Saver-HE/main/CnC-TA-Building_%26_Off-Saver%20-%20HE.user.js
// @updateURL      https://raw.githubusercontent.com/Harzi66/CnC-TA-Building_-_Off-Saver-HE/main/CnC-TA-Building_%26_Off-Saver%20-%20HE.user.js
// ==/UserScript==

// Änderungen Version 1.4.5
// Speicherstände sitzen jetzt in einem freibeweglichen Fenster auf dem Qooxdoo-Desktop
// Der ehemalige Speicher Container wurde entfernt

(function () {

    // ============================================================
    // TEST6 – Gebäudetyp-Klassifizierung + Sondergebäude-Parklogik
    // ============================================================
    window.HARZI_BUILDING_OFF_SAVER_TEST6 = true;
    console.log("%cBUILDING & OFF-SAVER HE 1.4.0 – SCRIPT WIRD AUSGEFÜHRT", "background:#ff0000;color:#ffffff;font-weight:bold;font-size:16px;padding:6px;");
    console.log(
        "%cBUILDING-OFF-SAVER HE TEST6 – SCRIPT GELADEN",
        "color: lime; font-weight: bold; font-size: 14px;"
    );

    // Der Hauptbutton bleibt separat auf der Spieloberfläche bzw. im Topmenü.
    // Speicherfenster werden unabhängig davon direkt auf dem Qooxdoo-Desktop erzeugt.
    var SAVER_BUTTON_POSITION = { right: 575, top: 0 };
    var SAVER_OVERLAY_RIGHT_GAP = -150;
    var SAVER_WINDOW_POSITION_KEY = "harziBuildingOffSaverWindowPosition";

    var activeSaverWindow = null;
    var buildingButton = null;
    var buildingModeTimer = null;
    var offButton = null;
    var offFormationContainer = null;
    var offFormationCityId = null;
    var buildingLayoutInput = null;
    var buildingLayoutList = null;
    var buildingLayoutSaveButton = null;
    var buildingLayoutCloseButton = null;


    // ============================================================
    // Gebäudetyp bestimmen
    // ============================================================

    /*
     * NORMAL = Kraftwerk, Silo, Akkumulator, Raffinerie, Sammler
     * SPECIAL = alles andere
     */
    function getBuildingType(building) {
        var name = "";

        try {
            name = building.get_UnitGameData_Obj().dn || "";
        } catch (e) {}

        if (
            name === "Kraftwerk" ||
            name === "Silo" ||
            name === "Akkumulator" ||
            name === "Raffinerie" ||
            name === "Sammler"
        ) {
            return "NORMAL";
        }

        return "SPECIAL";
    }

    // Für alte gespeicherte Layouts ohne type-Feld wird der Typ immer
    // aus dem aktuell vorhandenen Runtime-Gebäude abgeleitet.
    function getSavedBuildingType(saved, runtimeBuilding) {
        if (saved && (saved.type === "NORMAL" || saved.type === "SPECIAL")) {
            return saved.type;
        }

        return runtimeBuilding ? getBuildingType(runtimeBuilding) : "SPECIAL";
    }

    // C&C-TA behandelt direkt angrenzende Sondergebäude als ungültige
    // Belegung. Wir prüfen alle 8 Nachbarfelder.
    function isDirectlyAdjacent(x1, y1, x2, y2) {
        return (
            Math.abs(x1 - x2) <= 1 &&
            Math.abs(y1 - y2) <= 1 &&
            (x1 !== x2 || y1 !== y2)
        );
    }


    // ============================================================
    // Aktuelle Gebäude auslesen
    // ============================================================

    function getCurrentBuildings() {

        var city =
            ClientLib.Data.MainData.GetInstance()
        .get_Cities()
        .get_CurrentOwnCity();

        if (!city) {
            return [];
        }

        var buildings = city.get_Buildings();
        var result = [];

        for (var id in buildings.d) {

            var building = buildings.d[id];

            result.push({
                id: building.get_Id(),
                name: building.get_UnitGameData_Obj().dn,
                type: getBuildingType(building),
                x: building.get_CoordX(),
                y: building.get_CoordY()
            });
        }

        return result;
    }


    // ============================================================
    // Gebäude speichern
    // ============================================================

    function saveBuildingLayout(layoutName) {

        var city =
            ClientLib.Data.MainData.GetInstance()
        .get_Cities()
        .get_CurrentOwnCity();

        if (!city) {
            return false;
        }

        var ownCityId = city.get_Id();

        var buildings = getCurrentBuildings();

        var layouts = localStorage.harziBuildingLayouts;

        layouts = layouts ? JSON.parse(layouts) : {};

        if (!layouts[ownCityId]) {
            layouts[ownCityId] = {};
        }

        if (layouts[ownCityId][layoutName]) {

            alert("Der Layoutname ist bereits vergeben.");

            return false;
        }

        layouts[ownCityId][layoutName] = {
            t: new Date().getTime(),
            buildings: buildings
        };

        localStorage.harziBuildingLayouts =
            JSON.stringify(layouts);

        return true;
    }


    // ============================================================
    // Off Formation speichern
    // ============================================================

    function saveOffFormation(layoutName) {

        var cities =
            ClientLib.Data.MainData.GetInstance()
        .get_Cities();

        var currentOwnCity =
            cities.get_CurrentOwnCity();

        var ownCityId =
            currentOwnCity.get_Id();

        var currentCity =
            cities.get_CurrentCity();

        if (!currentCity) {
            console.log(
                "%cFORMATION: Kein aktuelles Ziel gefunden.",
                "color: orange; font-weight: bold;"
            );
            return;
        }

        var cityID =
            currentCity.get_Id();

        // Formationen werden AUSSCHLIESSLICH in der eigenen Basis
        // gespeichert. Andere Ziele dürfen hier nicht als Quelle
        // für eine neue Formation verwendet werden.
        if (cityID !== ownCityId) {
            console.log(
                "%cFORMATION: Speichern abgebrochen – keine eigene Basis.",
                "color: orange; font-weight: bold;"
            );
            return false;
        }

        // ========================================================
        // Zieltyp ausschließlich über den Namen erkennen
        // ========================================================
        var targetName = "";

        try {
            if (typeof currentCity.Name !== "undefined") {
                targetName = currentCity.Name || "";
            }
        } catch (e) {}

        if (!targetName) {
            try {
                if (typeof currentCity.get_Name === "function") {
                    targetName = currentCity.get_Name() || "";
                }
            } catch (e) {}
        }

        var targetType = "Basis/Feind";
        var targetRecognized = false;

        if (targetName === "Lager") {
            targetType = "Lager";
            targetRecognized = true;
        } else if (targetName === "Vorposten") {
            targetType = "Vorposten";
            targetRecognized = true;
        }

        var formation =
            currentOwnCity
        .get_CityArmyFormationsManager()
        .GetFormationByTargetBaseId(cityID);

        var armyUnits = null;

        if (formation && typeof formation.get_ArmyUnits === "function") {
            var formationUnits = formation.get_ArmyUnits();
            if (formationUnits && formationUnits.l) {
                armyUnits = formationUnits.l;
            }
        }

        // Falls für die eigene Basis keine Formation existiert,
        // die tatsächlich vorhandenen Offensiv-Einheiten verwenden.
        if (!armyUnits) {
            var offenseData = currentOwnCity.get_CityUnitsData()
                .get_OffenseUnits();
            armyUnits = offenseData && offenseData.d ? offenseData.d : {};
        }

        var units = [];

        for (var i in armyUnits) {

            var unit = armyUnits[i];

            units.push({
                id: unit.get_Id(),
                x: unit.get_CoordX(),
                y: unit.get_CoordY(),
                e: true
            });
        }

        // Formationen werden getrennt nach eigener Basis gespeichert.
        // Eine leere Formation wird nicht als Speicherstand angelegt.
        if (units.length === 0) {
            alert("In dieser Basis sind keine Offensiv-Einheiten vorhanden.");
            console.log("%cFORMATION: Speichern abgebrochen – keine Einheiten vorhanden.", "color: orange; font-weight: bold;");
            return false;
        }

        var layouts = localStorage.harziOffFormations;
        layouts = layouts ? JSON.parse(layouts) : {};

        if (!layouts[ownCityId]) {
            layouts[ownCityId] = {};
        }

        if (layouts[ownCityId][layoutName]) {
            alert("Der Formationsname ist in dieser Basis bereits vergeben.");
            return false;
        }

        layouts[ownCityId][layoutName] = {
            t: new Date().getTime(),
            units: units
        };

        localStorage.harziOffFormations =
            JSON.stringify(layouts);

        console.log(
            "%cFORMATION: Gespeichert – " +
            layoutName +
            " (" + units.length + " Einheiten)",
            "color: lime; font-weight: bold;"
        );

        return true;
    }


    // ============================================================
    // Gebäude laden
    // ============================================================

    function loadBuildingLayout(layoutName) {

        /*
         * TEST4:
         * Jeder Ladevorgang erhält eine eigene Generation. Sobald ein
         * neuer Ladevorgang gestartet oder der aktuelle beendet wird,
         * werden alle noch offenen setTimeout-Ketten der alten Generation
         * ungültig. Dadurch können keine alten Loader mehr "nachlaufen".
         */
        if (window.HARZI_BUILDING_LAYOUT_LOADING) {
            console.log(
                "%cLAYOUT: Ladevorgang bereits aktiv – kein zweiter Loader gestartet.",
                "color: orange; font-weight: bold;"
            );
            return;
        }

        window.HARZI_BUILDING_LAYOUT_LOADING = true;
        window.HARZI_BUILDING_LAYOUT_TOKEN =
            (window.HARZI_BUILDING_LAYOUT_TOKEN || 0) + 1;

        var loadToken = window.HARZI_BUILDING_LAYOUT_TOKEN;
        var layoutLoadStartedAt = (window.performance && performance.now) ? performance.now() : Date.now();
        var layoutLoadMoveCount = 0;
        var layoutLoadConfirmedCount = 0;

        function elapsedMs(start) {
            var now = (window.performance && performance.now) ? performance.now() : Date.now();
            return Math.round(now - start);
        }

        function logTiming(label, details, color) {
            console.log(
                "%c[LAYOUT-ZEIT] " + label,
                "color:" + (color || "#b388ff") + ";font-weight:bold;",
                details || ""
            );
        }

        // Prüft den Spielzustand in kurzen Abständen statt pauschal 1 Sekunde
        // zu warten. Sicherheitslimit: nach 2,5 Sekunden wird der Zustand
        // trotzdem an die vorhandene Erfolgs-/Fehlerbehandlung übergeben.
        function waitForBuildingPosition(buildingId, targetX, targetY, callback) {
            var startedAt = (window.performance && performance.now) ? performance.now() : Date.now();
            var maxWaitMs = 2500;
            var pollIntervalMs = 100;

            function checkPosition() {
                if (!isLoaderActive()) {
                    return;
                }

                var building = findBuilding(buildingId);
                var reached = !!building &&
                    building.get_CoordX() === targetX &&
                    building.get_CoordY() === targetY;
                var elapsed = elapsedMs(startedAt);

                if (reached || elapsed >= maxWaitMs) {
                    callback();
                    return;
                }

                window.setTimeout(checkPosition, pollIntervalMs);
            }

            window.setTimeout(checkPosition, pollIntervalMs);
        }

        function finishLoad(message, style) {
            if (loadToken !== window.HARZI_BUILDING_LAYOUT_TOKEN) {
                return;
            }

            var totalElapsed = elapsedMs(layoutLoadStartedAt);
            logTiming(
                "ENDE – Gesamtdauer " + (totalElapsed / 1000).toFixed(2) + " s",
                { Bewegungen: layoutLoadMoveCount, bestaetigt: layoutLoadConfirmedCount },
                message && message.indexOf("vollständig") !== -1 ? "#00c853" : "#ffab00"
            );
            window.HARZI_BUILDING_LAYOUT_LOADING = false;
            window.HARZI_BUILDING_LAYOUT_TOKEN++;

            if (message) {
                console.log(message, style || "color: lime; font-weight: bold;");
            }
        }

        function isLoaderActive() {
            return (
                window.HARZI_BUILDING_LAYOUT_LOADING === true &&
                loadToken === window.HARZI_BUILDING_LAYOUT_TOKEN
            );
        }

        function getLiveCity() {
            try {
                return ClientLib.Data.MainData.GetInstance()
                    .get_Cities()
                    .get_CurrentOwnCity();
            } catch (e) {
                return null;
            }
        }

        var city = getLiveCity();

        if (!city) {
            finishLoad(
                "%cLAYOUT: Keine eigene Basis gefunden – Ladevorgang abgebrochen.",
                "color: orange; font-weight: bold;"
            );
            return;
        }

        var ownCityId = city.get_Id();

        var layouts = localStorage.harziBuildingLayouts;

        layouts = layouts ? JSON.parse(layouts) : {};

        if (
            !layouts[ownCityId] ||
            !layouts[ownCityId][layoutName]
        ) {
            finishLoad(
                "%cLAYOUT: Layout nicht gefunden.",
                "color: red; font-weight: bold;"
            );
            return;
        }

        var savedBuildings =
            layouts[ownCityId][layoutName].buildings;

        if (!savedBuildings || !savedBuildings.length) {
            finishLoad(
                "%cLAYOUT: Layout enthält keine Gebäude.",
                "color: orange; font-weight: bold;"
            );
            return;
        }

        logTiming("START – Layout '" + layoutName + "' mit " + savedBuildings.length + " Gebäuden", "Zeitmessung aktiv", "#00bcd4");

        // --------------------------------------------------------
        // Gebäudeklassen diagnostisch ausgeben
        // --------------------------------------------------------
        // Auch ältere Layouts ohne gespeichertes type-Feld bleiben
        // kompatibel: Der Typ wird aus dem aktuell vorhandenen Gebäude
        // ermittelt. Die Klassifizierung ändert in diesem Test noch keine
        // Bewegungsentscheidung.
        console.groupCollapsed(
            "%cLAYOUT: Gebäudeklassifizierung – " + layoutName,
            "color: #00ffff; font-weight: bold;"
        );

        for (var typeIndex = 0; typeIndex < savedBuildings.length; typeIndex++) {
            var typeSaved = savedBuildings[typeIndex];
            var typeBuilding = null;

            try {
                var typeBuildings = city.get_Buildings();
                for (var typeId in typeBuildings.d) {
                    var candidate = typeBuildings.d[typeId];
                    if (candidate && candidate.get_Id() === typeSaved.id) {
                        typeBuilding = candidate;
                        break;
                    }
                }
            } catch (e) {}

            if (typeBuilding) {
                console.log(
                    "LAYOUT: " +
                    (typeSaved.name || "Gebäude") +
                    " ID=" + typeSaved.id +
                    " → " + getBuildingType(typeBuilding)
                );
            } else {
                console.warn(
                    "LAYOUT: Gebäude ID=" + typeSaved.id +
                    " nicht gefunden – Typ konnte nicht ermittelt werden."
                );
            }
        }

        console.groupEnd();

        /*
         * TEST5-Diagnose:
         * Eine Gebäude-ID darf im gespeicherten Layout nur genau ein Ziel
         * besitzen. Genau das prüfen wir vor dem ersten Move.
         * Gleiche ID + unterschiedliche Ziele wäre die direkte Ursache für
         * ein Hin-und-Her wie z.B. ID=480155 (1:6) <-> (3:6).
         */
        var targetsById = {};
        var cleanedBuildings = [];
        var duplicateError = false;

        for (var s = 0; s < savedBuildings.length; s++) {
            var savedEntry = savedBuildings[s];
            var idKey = String(savedEntry.id);
            var targetKey = String(savedEntry.x) + ":" + String(savedEntry.y);

            if (targetsById[idKey]) {
                if (targetsById[idKey].target !== targetKey) {
                    console.error(
                        "%cLAYOUT: FEHLER – Gebäude ID=" +
                        savedEntry.id +
                        " ist mehrfach mit unterschiedlichen Zielpositionen gespeichert: " +
                        "(" + targetsById[idKey].x + ":" + targetsById[idKey].y +
                        ") und (" + savedEntry.x + ":" + savedEntry.y + "). " +
                        "Ladevorgang wird VOR dem ersten Move abgebrochen.",
                        "color: red; font-weight: bold;"
                    );
                    duplicateError = true;
                    continue;
                }

                console.warn(
                    "%cLAYOUT: Doppelte identische Speicherung erkannt – ID=" +
                    savedEntry.id +
                    " Ziel=(" + savedEntry.x + ":" + savedEntry.y +"). Eintrag wird ignoriert.",
                    "color: orange; font-weight: bold;"
                );
                continue;
            }

            targetsById[idKey] = {
                target: targetKey,
                x: savedEntry.x,
                y: savedEntry.y
            };
            cleanedBuildings.push(savedEntry);
        }

        if (duplicateError) {
            finishLoad(
                "%cLAYOUT: Inkonsistentes Layout erkannt – bitte Layout neu speichern.",
                "color: red; font-weight: bold;"
            );
            return;
        }

        savedBuildings = cleanedBuildings;

        function coordKey(x, y) {
            return String(x) + ":" + String(y);
        }

        function findBuilding(buildingId) {
            var liveCity = getLiveCity();

            if (!liveCity || liveCity.get_Id() !== ownCityId) {
                return null;
            }

            var buildings = liveCity.get_Buildings();

            if (!buildings || !buildings.d) {
                return null;
            }

            for (var id in buildings.d) {
                var building = buildings.d[id];

                if (!building) {
                    continue;
                }

                try {
                    if (building.get_Id() === buildingId) {
                        return building;
                    }
                } catch (e) {}
            }

            return null;
        }

        function getMoveState() {
            var occupied = {};
            var liveCity = getLiveCity();

            if (
                !liveCity ||
                liveCity.get_Id() !== ownCityId
            ) {
                return occupied;
            }

            var buildings = liveCity.get_Buildings();

            if (!buildings || !buildings.d) {
                return occupied;
            }

            for (var id in buildings.d) {
                var building = buildings.d[id];

                if (!building) {
                    continue;
                }

                try {
                    occupied[coordKey(
                        building.get_CoordX(),
                        building.get_CoordY()
                    )] = {
                        id: building.get_Id(),
                        name: building.get_UnitGameData_Obj().dn,
                        type: getBuildingType(building),
                        x: building.get_CoordX(),
                        y: building.get_CoordY()
                    };
                } catch (e) {}
            }

            return occupied;
        }

        var reservedTargets = {};

        for (var r = 0; r < savedBuildings.length; r++) {
            reservedTargets[coordKey(
                savedBuildings[r].x,
                savedBuildings[r].y
            )] = true;
        }

        function isVisuallyOccupied(x, y) {
            try {
                var visCity = ClientLib.Vis.VisMain
                    .GetInstance()
                    .get_City();

                if (!visCity) {
                    return false;
                }

                var gridW = visCity.get_GridWidth();
                var gridH = visCity.get_GridHeight();

                if (!gridW || !gridH) {
                    return false;
                }

                var cityObject = visCity.GetCityObjectFromPosition(
                    x * gridW,
                    y * gridH
                );

                return cityObject !== null && cityObject !== undefined;
            } catch (e) {
                return false;
            }
        }

        function canPlaceAtCoordinate(x, y, buildingType, occupied, ignoreId) {
            // NORMAL-Gebäude dürfen auf jedem freien Feld stehen.
            if (buildingType !== "SPECIAL") {
                return true;
            }

            // Ein SPECIAL darf niemals direkt neben einem anderen SPECIAL
            // stehen. Das gilt auch für einen Zwischenparkplatz.
            for (var key in occupied) {
                var other = occupied[key];

                if (!other || other.id === ignoreId) {
                    continue;
                }

                if (other.type !== "SPECIAL") {
                    continue;
                }

                if (isDirectlyAdjacent(x, y, other.x, other.y)) {
                    return false;
                }
            }

            return true;
        }

        function findTemporaryCoordinate(occupied, tried, buildingType, buildingId) {
            tried = tried || {};

            for (var y = 0; y <= 7; y++) {
                for (var x = 0; x <= 8; x++) {
                    var key = coordKey(x, y);

                    if (
                        reservedTargets[key] ||
                        occupied[key] ||
                        tried[key]
                    ) {
                        continue;
                    }

                    if (isVisuallyOccupied(x, y)) {
                        tried[key] = true;
                        continue;
                    }

                    if (!canPlaceAtCoordinate(
                        x,
                        y,
                        buildingType,
                        occupied,
                        buildingId
                    )) {
                        tried[key] = true;
                        continue;
                    }

                    return { x: x, y: y };
                }
            }

            return null;
        }

        function sendMoveBuilding(building, targetX, targetY, reason) {
            if (!building || !isLoaderActive()) {
                return false;
            }

            var currentX = building.get_CoordX();
            var currentY = building.get_CoordY();

            if (currentX === targetX && currentY === targetY) {
                return false;
            }

            console.log(
                "%cLAYOUT: " +
                (reason ? reason + " – " : "") +
                building.get_UnitGameData_Obj().dn +
                " ID=" + building.get_Id() +
                " (" + currentX + ":" + currentY + ") -> (" +
                targetX + ":" + targetY + ")",
                reason === "TEMP"
                    ? "color: orange; font-weight: bold;"
                    : "color: cyan; font-weight: bold;"
            );

            var liveCity = getLiveCity();

            if (!liveCity || liveCity.get_Id() !== ownCityId) {
                return false;
            }

            ClientLib.Net.CommunicationManager
                .GetInstance()
                .SendCommand(
                "MoveBuilding",
                {
                    cityid: liveCity.get_Id(),
                    posX: currentX,
                    posY: currentY,
                    targetPosX: targetX,
                    targetPosY: targetY
                },
                null,
                null,
                true
            );

            return true;
        }

        /*
         * Zustandsverlauf:
         * Nach einem erfolgreich ausgeführten Move darf derselbe Zustand
         * nicht erneut auftauchen. Damit wird ein echter Zyklus wie
         * 1:6 -> 3:6 -> 1:6 erkannt.
         * Nach einem fehlgeschlagenen TEMP-Move bleibt ein Zustand dagegen
         * zunächst zulässig, damit ein anderer Parkplatz versucht werden kann.
         */
        var seenStates = {};
        var lastMoveSucceeded = false;
        var failedMoves = 0;
        var triedTemporaryCoordinates = {};
        var maxSteps = savedBuildings.length * 4 + 10;

        function getLayoutStateSignature() {
            var parts = [];

            for (var i = 0; i < savedBuildings.length; i++) {
                var saved = savedBuildings[i];
                var building = findBuilding(saved.id);

                if (!building) {
                    parts.push(String(saved.id) + "=MISSING");
                    continue;
                }

                parts.push(
                    String(saved.id) + "=" +
                    building.get_CoordX() + ":" +
                    building.get_CoordY()
                );
            }

            parts.sort();
            return parts.join("|");
        }

        function loadStep(step) {
            if (!isLoaderActive()) {
                return;
            }

            var stepStartedAt = (window.performance && performance.now) ? performance.now() : Date.now();
            var liveCity = getLiveCity();

            if (!liveCity || liveCity.get_Id() !== ownCityId) {
                finishLoad(
                    "%cLAYOUT: Eigene Basis nicht mehr aktiv – Ladevorgang abgebrochen.",
                    "color: orange; font-weight: bold;"
                );
                return;
            }

            if (step > maxSteps) {
                finishLoad(
                    "%cLAYOUT: Nach " + maxSteps +
                    " Bewegungsschritten konnte die Aufstellung nicht vollständig geladen werden.",
                    "color: orange; font-weight: bold;"
                );
                return;
            }

            var stateSignature = getLayoutStateSignature();

            if (lastMoveSucceeded && seenStates[stateSignature]) {
                console.error(
                    "%cLAYOUT: Bewegungszyklus erkannt – derselbe Layoutzustand wurde erneut erreicht. Ladevorgang wird gestoppt.",
                    "color: red; font-weight: bold;"
                );
                finishLoad();
                return;
            }

            seenStates[stateSignature] = true;

            var occupied = getMoveState();
            var remaining = [];

            for (var i = 0; i < savedBuildings.length; i++) {
                var saved = savedBuildings[i];
                var building = findBuilding(saved.id);

                if (!building) {
                    console.log(
                        "%cLAYOUT: Gespeichertes Gebäude ID=" +
                        saved.id + " nicht mehr gefunden.",
                        "color: orange; font-weight: bold;"
                    );
                    continue;
                }

                var currentX = building.get_CoordX();
                var currentY = building.get_CoordY();

                if (
                    currentX !== saved.x ||
                    currentY !== saved.y
                ) {
                    remaining.push({
                        saved: saved,
                        building: building
                    });
                }
            }

            logTiming(
                "SCHRITT " + step + " – Prüfung " + elapsedMs(stepStartedAt) + " ms; offen: " + remaining.length,
                { GebäudeImLayout: savedBuildings.length },
                "#b388ff"
            );

            if (remaining.length === 0) {
                finishLoad(
                    "%cLAYOUT: Aufstellung vollständig geladen.",
                    "color: lime; font-weight: bold;"
                );
                return;
            }

            var directMove = null;

            for (var d = 0; d < remaining.length; d++) {
                var direct = remaining[d];
                var targetKey = coordKey(
                    direct.saved.x,
                    direct.saved.y
                );

                var occupant = occupied[targetKey];

                if (!occupant || occupant.id === direct.saved.id) {
                    var directType = getSavedBuildingType(
                        direct.saved,
                        direct.building
                    );

                    if (canPlaceAtCoordinate(
                        direct.saved.x,
                        direct.saved.y,
                        directType,
                        occupied,
                        direct.saved.id
                    )) {
                        directMove = direct;
                        break;
                    }
                }
            }

            if (directMove) {
                var sentDirect = sendMoveBuilding(
                    directMove.building,
                    directMove.saved.x,
                    directMove.saved.y,
                    "ZIEL"
                );

                if (!sentDirect) {
                    failedMoves++;
                } else {
                    layoutLoadMoveCount++;
                }
                var directMoveSentAt = (window.performance && performance.now) ? performance.now() : Date.now();
                logTiming(
                    "BEWEGUNG gesendet – " + directMove.saved.id + " -> (" + directMove.saved.x + ":" + directMove.saved.y + ")",
                    { WartezeitBisPruefung: "1000 ms" },
                    "#ffb300"
                );

                waitForBuildingPosition(directMove.saved.id, directMove.saved.x, directMove.saved.y, function () {
                    if (!isLoaderActive()) {
                        return;
                    }

                    var movedBuilding = findBuilding(directMove.saved.id);
                    var success = false;

                    if (movedBuilding) {
                        success = (
                            movedBuilding.get_CoordX() === directMove.saved.x &&
                            movedBuilding.get_CoordY() === directMove.saved.y
                        );
                    }

                    logTiming(
                        (success ? "BESTÄTIGT" : "NICHT BESTÄTIGT") + " – Gebäude " + directMove.saved.id + "; Prüfung nach " + elapsedMs(directMoveSentAt) + " ms",
                        { Ziel: directMove.saved.x + ":" + directMove.saved.y, Ist: movedBuilding ? movedBuilding.get_CoordX() + ":" + movedBuilding.get_CoordY() : "nicht gefunden" },
                        success ? "#00c853" : "#ff5252"
                    );
                    if (success) {
                        layoutLoadConfirmedCount++;
                        lastMoveSucceeded = true;
                        failedMoves = 0;
                    } else {
                        lastMoveSucceeded = false;
                        failedMoves++;
                        console.log(
                            "%cLAYOUT: Zielposition (" +
                            directMove.saved.x + ":" + directMove.saved.y +
                            ") wurde nicht übernommen.",
                            "color: orange; font-weight: bold;"
                        );
                    }

                    if (failedMoves >= 3) {
                        finishLoad(
                            "%cLAYOUT: Drei aufeinanderfolgende Bewegungen wurden nicht übernommen – Ladevorgang gestoppt.",
                            "color: red; font-weight: bold;"
                        );
                        return;
                    }

                    loadStep(step + 1);
                });

                return;
            }

            var blockedCandidates = [];

            for (var b = 0; b < remaining.length; b++) {
                var candidate = remaining[b];
                var blockedKey = coordKey(
                    candidate.saved.x,
                    candidate.saved.y
                );
                var blockedOccupant = occupied[blockedKey];

                if (
                    blockedOccupant &&
                    blockedOccupant.id !== candidate.saved.id
                ) {
                    blockedCandidates.push({
                        move: candidate,
                        occupant: blockedOccupant
                    });
                }
            }

            var blocked = null;

            if (blockedCandidates.length) {
                for (var c = 0; c < blockedCandidates.length; c++) {
                    var blockedCandidate = blockedCandidates[c];
                    var occupant = blockedCandidate.occupant;

                    for (var n = 0; n < remaining.length; n++) {
                        if (remaining[n].saved.id === occupant.id) {
                            continue;
                        }

                        if (
                            remaining[n].saved.x === occupant.x &&
                            remaining[n].saved.y === occupant.y
                        ) {
                            blocked = blockedCandidate;
                            break;
                        }
                    }

                    if (blocked) {
                        break;
                    }
                }

                if (!blocked) {
                    blocked = blockedCandidates[0];
                }
            }

            if (!blocked) {
                finishLoad(
                    "%cLAYOUT: Kein gültiger nächster Bewegungsschritt gefunden.",
                    "color: orange; font-weight: bold;"
                );
                return;
            }

            var occupantType = blocked.occupant.type || "SPECIAL";

            var temp = findTemporaryCoordinate(
                occupied,
                triedTemporaryCoordinates,
                occupantType,
                occupantId
            );

            if (!temp) {
                finishLoad(
                    "%cLAYOUT: Keine freie Zwischenposition zum Parken gefunden.",
                    "color: orange; font-weight: bold;"
                );
                return;
            }

            var occupantId = blocked.occupant.id;
            var occupantBuilding = findBuilding(occupantId);

            if (!occupantBuilding) {
                finishLoad(
                    "%cLAYOUT: Das zu parkende Gebäude ID=" +
                    occupantId + " wurde nicht gefunden.",
                    "color: orange; font-weight: bold;"
                );
                return;
            }

            var tempKey = coordKey(temp.x, temp.y);

            var sentTemp = sendMoveBuilding(
                occupantBuilding,
                temp.x,
                temp.y,
                "TEMP"
            );

            if (!sentTemp) {
                triedTemporaryCoordinates[tempKey] = true;
            } else {
                layoutLoadMoveCount++;
            }
            var tempMoveSentAt = (window.performance && performance.now) ? performance.now() : Date.now();
            logTiming(
                "PARKBEWEGUNG gesendet – " + occupantId + " -> (" + temp.x + ":" + temp.y + ")",
                { WartezeitBisPruefung: "1000 ms" },
                "#ffb300"
            );

            waitForBuildingPosition(occupantId, temp.x, temp.y, function () {
                if (!isLoaderActive()) {
                    return;
                }

                var movedBuilding = findBuilding(occupantId);
                var tempSuccess = false;

                if (movedBuilding) {
                    var actualX = movedBuilding.get_CoordX();
                    var actualY = movedBuilding.get_CoordY();

                    tempSuccess = (
                        actualX === temp.x &&
                        actualY === temp.y
                    );

                    if (!tempSuccess) {
                        triedTemporaryCoordinates[tempKey] = true;

                        console.log(
                            "%cLAYOUT: Zwischenposition (" +
                            temp.x + ":" + temp.y +
                            ") wurde nicht übernommen. Neuer Versuch.",
                            "color: orange; font-weight: bold;"
                        );
                    }
                }

                logTiming(
                    (tempSuccess ? "PARKEN BESTÄTIGT" : "PARKEN NICHT BESTÄTIGT") + " – Gebäude " + occupantId + "; Prüfung nach " + elapsedMs(tempMoveSentAt) + " ms",
                    { Ziel: temp.x + ":" + temp.y, Ist: movedBuilding ? movedBuilding.get_CoordX() + ":" + movedBuilding.get_CoordY() : "nicht gefunden" },
                    tempSuccess ? "#00c853" : "#ff5252"
                );
                if (tempSuccess) {
                    layoutLoadConfirmedCount++;
                    failedMoves = 0;
                } else {
                    failedMoves++;
                }

                if (failedMoves >= 8) {
                    finishLoad(
                        "%cLAYOUT: Zu viele erfolglose Bewegungsversuche – Ladevorgang gestoppt.",
                        "color: red; font-weight: bold;"
                    );
                    return;
                }

                loadStep(step + 1);

            });
        }

        console.log(
            "%cLAYOUT: Start – " + layoutName +
            " | Basis-ID=" + ownCityId +
            " | Gebäude=" + savedBuildings.length,
            "color: cyan; font-weight: bold;"
        );

        loadStep(1);
    }

    // ============================================================
    // Gebäude-Saver UI erstellen
    // ============================================================

    // ============================================================
    // Eigenständiges Speicherfenster (ohne buildingSaverContainer)
    // ============================================================

    function closeActiveSaverWindow() {
        if (activeSaverWindow) {
            var oldWindow = activeSaverWindow;
            activeSaverWindow = null;
            offFormationContainer = null;
            try {
                if (!oldWindow.isDisposed()) oldWindow.destroy();
            } catch (e) {}
        }
    }

    function createSaverWindow(caption, width, height) {
        closeActiveSaverWindow();

        var application = qx.core.Init.getApplication();
        var desktop = application && application.getDesktop();
        if (!desktop) {
            console.warn("BuildingSaver HE: Desktop für Speicherfenster nicht verfügbar.");
            return null;
        }

        var saverWindow = new qx.ui.window.Window(caption);
        saverWindow.set({
            width: width || 220,
            height: height || 300,
            minWidth: 190,
            showMinimize: false,
            showMaximize: false,
            allowMinimize: false,
            allowMaximize: false,
            resizable: true,
            movable: true,
            showStatusbar: false
        });
        // Die Window-eigene VBox erhält Titelleiste und Fensterrahmen.
        saverWindow.setLayout(new qx.ui.layout.VBox());

        // Echtes VBox-Layout: alle Bedienelemente bleiben unabhängig
        // von der Fensterbreite horizontal zentriert.
        var content = new qx.ui.container.Composite(
            new qx.ui.layout.VBox(6).set({ alignX: "center" })
        );
        content.set({ minWidth: 178, padding: 8 });
        saverWindow.add(content, { flex: 1 });

        var savedPosition = null;
        try {
            savedPosition = JSON.parse(localStorage.getItem(SAVER_WINDOW_POSITION_KEY) || "null");
        } catch (e) {}

        var position = savedPosition && isFinite(savedPosition.left) && isFinite(savedPosition.top)
            ? { left: Math.max(0, savedPosition.left), top: Math.max(0, savedPosition.top) }
            : { right: 80, top: 90 };
        desktop.add(saverWindow, position);

        function persistWindowPosition() {
            try {
                var bounds = saverWindow.getBounds();
                if (bounds && isFinite(bounds.left) && isFinite(bounds.top)) {
                    localStorage.setItem(SAVER_WINDOW_POSITION_KEY, JSON.stringify({
                        left: Math.max(0, Math.round(bounds.left)),
                        top: Math.max(0, Math.round(bounds.top))
                    }));
                }
            } catch (e) {}
        }
        saverWindow.addListener("move", persistWindowPosition);
        saverWindow.addListener("close", function () {
            if (activeSaverWindow === saverWindow) {
                activeSaverWindow = null;
                    offFormationContainer = null;
            }
            try {
                if (!saverWindow.isDisposed()) saverWindow.destroy();
            } catch (e) {}
        });

        activeSaverWindow = saverWindow;
        saverWindow.open();
        return { window: saverWindow, content: content };
    }

    function openOffFormationSaver() {

        var saverUi = createSaverWindow("Off-Formationen", 220, 330);
        if (!saverUi) return;
        var container = saverUi.content;
        offFormationContainer = saverUi.window;

        var label =
            new qx.ui.basic.Label("Off-Formationen");

        label.set({
            width: 150,
            height: 20,
            textColor: "#FFFFFF",
            textAlign: "center"
        });

        container.add(label);

        var input =
            new qx.ui.form.TextField();

        input.set({
            width: 100,
            height: 22
        });

        container.add(input);

        var formationList =
            new qx.ui.container.Composite();

        formationList.setLayout(
            new qx.ui.layout.VBox(2).set({ alignX: "center" })
        );

        var city =
            ClientLib.Data.MainData
        .GetInstance()
        .get_Cities()
        .get_CurrentOwnCity();

        if (!city) {
            closeActiveSaverWindow();
            return;
        }

        var ownCityId =
            city.get_Id();

        offFormationCityId = ownCityId;

        var layouts = localStorage.harziOffFormations;
        layouts = layouts ? JSON.parse(layouts) : {};
        var cityLayouts = layouts[ownCityId] || {};

        // Nur Formationen dieser eigenen Basis anzeigen.
        for (
            var formationName in cityLayouts
        ) {

            var row =
                new qx.ui.container.Composite(
                    new qx.ui.layout.HBox(6)
                );

            row.set({
                width: 105,
                height: 22
            });

            var formationLabel =
                new qx.ui.basic.Label(
                    formationName
                );

            (function (name) {

                formationLabel.addListener(
                    "click",
                    function () {

                        loadOffFormation(name);
                    }
                );

            })(formationName);

            formationLabel.set({
                width: 75,
                height: 20,
                rich: true,
                textColor: "#FFFFFF",
                cursor: "pointer"
            });

            var deleteButton =
                new qx.ui.form.Button("X");

            deleteButton.set({
                width: 22,
                height: 20,
                appearance: "button-text-small"
            });

            (function (
             name,
              currentRow
             ) {

                deleteButton.addListener(
                    "execute",
                    function () {

                        delete layouts[ownCityId][name];

                        localStorage.harziOffFormations = JSON.stringify(layouts);

                        formationList.remove(
                            currentRow
                        );
                    }
                );

            })(
                formationName,
                row
            );

            row.add(
                formationLabel
            );

            row.add(
                deleteButton
            );

            formationList.add(
                row
            );
        }

        var saveButton =
            new qx.ui.form.Button("Speichern");

        saveButton.set({
            width: 100,
            height: 24,
            appearance: "button-text-small"
        });

        container.add(saveButton);

        saveButton.addListener(
            "execute",
            function () {

                var name =
                    input.getValue();

                if (
                    !name ||
                    !name.trim()
                ) {
                    return;
                }

                name =
                    name.trim();

                var saved =
                    saveOffFormation(name);

                if (!saved) {
                    return;
                }

                var row =
                    new qx.ui.container.Composite(
                        new qx.ui.layout.HBox(6)
                    );

                row.set({
                    width: 105,
                    height: 22
                });

                var formationLabel =
                    new qx.ui.basic.Label(name);

                formationLabel.set({
                    width: 75,
                    height: 20,
                    rich: true,
                    textColor: "#FFFFFF",
                    cursor: "pointer"
                });

                formationLabel.addListener(
                    "click",
                    function () {

                        loadOffFormation(name);
                    }
                );

                var deleteButton =
                    new qx.ui.form.Button("X");

                deleteButton.set({
                    width: 22,
                    height: 20,
                    appearance: "button-text-small"
                });

                deleteButton.addListener(
                    "execute",
                    function () {

                        var currentLayouts = localStorage.harziOffFormations;
                        currentLayouts = currentLayouts ? JSON.parse(currentLayouts) : {};

                        if (currentLayouts[ownCityId]) {
                            delete currentLayouts[ownCityId][name];
                        }

                        localStorage.harziOffFormations = JSON.stringify(currentLayouts);

                        formationList.remove(row);
                    }
                );

                row.add(formationLabel);
                row.add(deleteButton);

                formationList.add(row);

                input.setValue("");
            }
        );

        var closeButton =
            new qx.ui.form.Button("Schließen");

        closeButton.set({
            width: 100,
            height: 24,
            appearance: "button-text-small"
        });

        container.add(closeButton);
        container.add(formationList);

        closeButton.addListener(
            "execute",
            function () {
                closeActiveSaverWindow();
            }
        );
    }

    // ============================================================
    // Off Formation laden
    // ============================================================

    function loadOffFormation(layoutName) {

        var layouts = localStorage.harziOffFormations;
        layouts = layouts ? JSON.parse(layouts) : {};

        var cities =
            ClientLib.Data.MainData.GetInstance()
        .get_Cities();

        var currentOwnCity =
            cities.get_CurrentOwnCity();

        if (!currentOwnCity) {
            return;
        }

        var ownCityId =
            currentOwnCity.get_Id();

        // Nur Speicherstände der aktuell eigenen Basis zulassen.
        var cityLayouts = layouts[ownCityId] || {};
        if (!cityLayouts[layoutName]) {
            console.log(
                "%cFORMATION: Für diese Basis nicht gefunden: " + layoutName,
                "color: red; font-weight: bold;"
            );
            return;
        }

        var saved = cityLayouts[layoutName];

        var currentCity =
            cities.get_CurrentCity();

        var cityID =
            currentCity.get_Id();

        // ========================================================
        // Ziel anhand des sichtbaren Namens erkennen
        // ========================================================
        // Bei Lager/Vorposten liefert die aktuelle City-Information
        // zuverlässig den Namen, während CampType dort teilweise
        // nicht vorhanden ist.
        var targetName = "";

        try {
            if (typeof currentCity.Name !== "undefined") {
                targetName = currentCity.Name || "";
            }
        } catch (e) {}

        if (!targetName) {
            try {
                if (typeof currentCity.get_Name === "function") {
                    targetName = currentCity.get_Name() || "";
                }
            } catch (e) {}
        }

        var targetType = "Basis/Feind";
        var targetRecognized = false;

        if (targetName === "Lager") {
            targetType = "Lager";
            targetRecognized = true;
        } else if (targetName === "Vorposten") {
            targetType = "Vorposten";
            targetRecognized = true;
        }


        // Eine Formation wird nicht auf der eigenen Basis angewendet.
        // Dort wird sie ausschließlich gespeichert.
        if (cityID === ownCityId) {
            console.log(
                "%cFORMATION: Eigene Basis – keine Umstellung.",
                "color: orange; font-weight: bold;"
            );
            return;
        }

        // Auf allen anderen Zielen darf die globale Formation angewendet
        // werden: Feindbasis, vergessene Basis, Lager oder Vorposten.
        console.log(
            "%cFORMATION: Anwenden auf Zieltyp = " + targetType,
            "color: lime; font-weight: bold;"
        );

        var formation =
            currentOwnCity
        .get_CityArmyFormationsManager()
        .GetFormationByTargetBaseId(cityID);

        if (!formation) {
            return;
        }

        var armyUnits =
            formation.get_ArmyUnits();

        if (!armyUnits) {
            return;
        }

        armyUnits = armyUnits.l;

        var movedCount = 0;

        for (var i in saved.units) {

            var savedUnit = saved.units[i];
            var foundUnit = false;

            for (var j in armyUnits) {

                if (armyUnits[j].get_Id() === savedUnit.id) {

                    foundUnit = true;
                    movedCount++;

                    // Die funktionierende Formation-Saver-Methode verwenden.
                    // Die gespeicherten Koordinaten werden direkt auf die
                    // vorhandene Einheit im aktuellen Ziel angewendet.
                    armyUnits[j].MoveBattleUnit(
                        savedUnit.x,
                        savedUnit.y
                    );

                    // Gespeicherten Aktivierungszustand ebenfalls übernehmen.
                    if (savedUnit.e !== undefined && savedUnit.e !== null) {
                        if (armyUnits[j].set_Enabled_Original) {
                            armyUnits[j].set_Enabled_Original(savedUnit.e);
                        } else if (typeof armyUnits[j].set_Enabled === "function") {
                            armyUnits[j].set_Enabled(savedUnit.e);
                        }
                    }

                    break;
                }
            }

            if (!foundUnit) {
                console.log(
                    "%cFORMATION: Gespeicherte Unit nicht im aktuellen Ziel gefunden: " +
                    savedUnit.id,
                    "color: orange; font-weight: bold;"
                );
            }
        }

        console.log(
            "%cFORMATION: " +
            movedCount +
            " von " +
            saved.units.length +
            " gespeicherten Einheiten gefunden.",
            "color: yellow; font-weight: bold;"
        );
        console.log(
            "%cFORMATION: Geladen – " +
            layoutName +
            " (" +
            saved.units.length +
            " Einheiten)",
            "color: lime; font-weight: bold;"
        );
    }

    function closeBuildingLayout() {
        closeActiveSaverWindow();
        buildingLayoutInput = null;
        buildingLayoutList = null;
        buildingLayoutSaveButton = null;
        buildingLayoutCloseButton = null;
    }

    function createBuildingSaver() {

        if (buildingButton && !buildingButton.isDisposed()) {
            return;
        }

        var application = qx.core.Init.getApplication();
        var desktop = application && application.getDesktop();

        if (!desktop) {
            console.warn("BuildingSaver HE: Desktop nicht verfügbar.");
            return;
        }

        console.info("BuildingSaver HE: Desktop gefunden, erstelle Saver-Button.");

        // Der Button liegt direkt auf dem Desktop. Der frühere Container
        // für Button und Speicheroberflächen wird nicht mehr angelegt.
        buildingButton = new qx.ui.form.Button("LAYOUT");
        desktop.add(buildingButton, SAVER_BUTTON_POSITION);

        function positionSaverButtonRelativeToOverlay(targetDesktop) {
            var desktopBounds = targetDesktop && targetDesktop.getBounds && targetDesktop.getBounds();
            var children = targetDesktop && targetDesktop.getChildren ? targetDesktop.getChildren() : [];
            var overlay = children.find(function (child) {
                return child && child.constructor &&
                    child.constructor.classname === "webfrontend.gui.MainOverlay";
            });
            var overlayBounds = overlay && overlay.getBounds && overlay.getBounds();
            if (!desktopBounds || !desktopBounds.width || !overlayBounds || !overlayBounds.width) return false;

            var overlayRight = overlayBounds.left + overlayBounds.width;
            var rightOffset = Math.max(0, Math.round(
                desktopBounds.width - overlayRight + SAVER_OVERLAY_RIGHT_GAP
            ));
            if (buildingButton && !buildingButton.isDisposed() &&
                buildingButton.getLayoutParent() === targetDesktop) {
                buildingButton.setLayoutProperties({ right: rightOffset, top: 0 });
                if (typeof targetDesktop.updateLayout === "function") targetDesktop.updateLayout();
            }
            return { right: rightOffset, desktopWidth: desktopBounds.width,
                overlayLeft: overlayBounds.left, overlayWidth: overlayBounds.width,
                overlayRight: overlayRight };
        }

        var initialPosition = positionSaverButtonRelativeToOverlay(desktop);
        if (initialPosition) console.info("BuildingSaver HE: Button-Startposition", initialPosition);

        if (!window.__buildingSaverResizeHandlerInstalled) {
            window.__buildingSaverResizeHandlerInstalled = true;
            window.addEventListener("resize", function () {
                window.setTimeout(function () {
                    try {
                        if (!buildingButton || buildingButton.isDisposed()) return;
                        var currentApp = qx.core.Init.getApplication();
                        var currentDesktop = currentApp && currentApp.getDesktop();
                        if (!currentDesktop) return;
                        var positionInfo = positionSaverButtonRelativeToOverlay(currentDesktop);
                        if (positionInfo) console.info("BuildingSaver HE: Button-Position angepasst", positionInfo);
                    } catch (resizeError) {
                        console.warn("BuildingSaver HE: Button-Neupositionierung fehlgeschlagen.", resizeError);
                    }
                }, 150);
            });
        }

        buildingButton.set({
            width: 88,
            height: 28,
            appearance: "button-text-small",
            toolTipText: "Building & Off-Saver HE – Layout / Formation"
        });
        // Ohne Topmenü bleibt der Button direkt auf dem Desktop.
        buildingButton.setBackgroundColor("#8f0000");
        buildingButton.setTextColor("#ffffff");

        // Den Button nach "Skripte" in dieselbe Qooxdoo-Leiste verschieben.
        // Die Bewegungslogik einschließlich 100-ms-Positionsprüfung bleibt unverändert.
        var topMenuButtonAttached = false;
        function findScriptsButton(widget, depth) {
            if (!widget || depth > 12) return null;
            try {
                var label = typeof widget.getLabel === "function" ? widget.getLabel() : "";
                if (String(label).trim().toLowerCase() === "skripte") return widget;
                var children = typeof widget.getChildren === "function" ? widget.getChildren() : [];
                for (var i = 0; i < children.length; i++) {
                    var found = findScriptsButton(children[i], depth + 1);
                    if (found) return found;
                }
            } catch (e) {}
            return null;
        }
        function attachButtonToTopMenu() {
            if (topMenuButtonAttached || !buildingButton || buildingButton.isDisposed()) return;
            var scriptsButton = findScriptsButton(desktop, 0);
            if (!scriptsButton || typeof scriptsButton.getLayoutParent !== "function") return;
            var menuParent = scriptsButton.getLayoutParent();
            if (!menuParent || typeof menuParent.add !== "function") return;
            try {
                var currentParent = buildingButton.getLayoutParent();
                if (currentParent) currentParent.remove(buildingButton);
                menuParent.add(buildingButton);
                buildingButton.set({ width: 88, height: 28 });
                topMenuButtonAttached = true;
                console.info("BuildingSaver HE 1.4.0: Button hinter 'Skripte' in die obere Leiste verschoben.");
            } catch (e) {
                console.warn("BuildingSaver HE 1.3.5: Topmenü konnte nicht verwendet werden; Fallback bleibt aktiv.", e);
            }
        }
        attachButtonToTopMenu();
        var topMenuAttachTimer = window.setInterval(function () {
            if (topMenuButtonAttached) {
                window.clearInterval(topMenuAttachTimer);
                return;
            }
            attachButtonToTopMenu();
        }, 1000);

        // ========================================================
        // FORMATION Button
        // ========================================================

        // ========================================================
        // Sichtbarkeit nach Spielmodus
        // ========================================================

        //=================================================================================================
        var lastSaverStateKey = null;

        function getSaverStateKey(currentMode) {

            var currentCityId = -1;
            var currentCityName = "";

            try {
                var currentCity =
                    ClientLib.Data.MainData
                        .GetInstance()
                        .get_Cities()
                        .get_CurrentCity();

                if (currentCity && typeof currentCity.get_Id === "function") {
                    currentCityId = currentCity.get_Id();
                }
                if (currentCity) {
                    currentCityName = currentCity.Name ||
                        (typeof currentCity.get_Name === "function" ? currentCity.get_Name() : "");
                }
            } catch (e) {
                currentCityId = -1;
                currentCityName = "";
            }

            return String(currentMode) + "|" + String(currentCityId) + "|" + String(currentCityName);
        }

        function closeExpandedSaverPanels() {
            // Bei jedem Wechsel von Ansicht, Modus oder City wird das
            // eigenständige Speicherfenster vollständig geschlossen.
            closeActiveSaverWindow();
            buildingLayoutInput = null;
            buildingLayoutList = null;
            buildingLayoutSaveButton = null;
            buildingLayoutCloseButton = null;
        }

        buildingModeTimer =
            window.setInterval(function () {

            try {

                var currentMode =
                    ClientLib.Vis.VisMain
                .GetInstance()
                .get_Mode();

                // Bei jedem Wechsel des Spielzustands bzw. der aktuellen
                // Basis wird eine eventuell geöffnete Layout-/Formation-
                // Anzeige automatisch geschlossen.
                var currentSaverStateKey =
                    getSaverStateKey(currentMode);

                if (
                    lastSaverStateKey !== null &&
                    currentSaverStateKey !== lastSaverStateKey
                ) {
                    closeExpandedSaverPanels();
                }

                lastSaverStateKey = currentSaverStateKey;


                if (currentMode === 1) {

                    // Eigene Basis – Gebäude
                    buildingButton.setLabel("LAYOUT");
                    buildingButton.show();
                    offButton.exclude();

                } else if (currentMode === 4) {

                    // Eigene Basis – Armee
                    buildingButton.setLabel("FORMATION");
                    buildingButton.show();
                    offButton.exclude();

                } else if (
                    currentMode === 2 ||
                    currentMode === 5
                ) {

                    // Mode 2 = Weltkarte
                    // Mode 5 = DEFF-Ansicht (zukünftige Funktion)

                    buildingButton.exclude();
                    offButton.exclude();

                                                } else {

                    // Zielbasis / Lager / Vorposten / vergessene Basis

                    var selectedObject = null;
                    var ownAllianceId = -1;
                    var selectedAllianceId = -1;
                    var isOwnBase = false;

                    try {
                        selectedObject =
                            ClientLib.Vis.VisMain
                                .GetInstance()
                                .get_SelectedObject();
                    } catch (e) {
                        selectedObject = null;
                    }

                    // Eigene Allianz-ID dynamisch aus dem aktuellen Spieler
                    try {
                        var ownPlayer =
                            ClientLib.Data.MainData
                                .GetInstance()
                                .get_Player();

                        if (
                            ownPlayer &&
                            typeof ownPlayer.get_AllianceId === "function"
                        ) {
                            ownAllianceId =
                                Number(ownPlayer.get_AllianceId());
                        }
                    } catch (e) {
                        ownAllianceId = -1;
                    }

                    // Allianz-ID des aktuell ausgewählten Objekts
                    try {
                        if (
                            selectedObject &&
                            typeof selectedObject.get_AllianceId === "function"
                        ) {
                            selectedAllianceId =
                                Number(selectedObject.get_AllianceId());
                        }
                    } catch (e) {
                        selectedAllianceId = -1;
                    }

                    // Prüfen, ob es die eigene Basis ist
                    try {
                        var currentCity =
                            ClientLib.Data.MainData
                                .GetInstance()
                                .get_Cities()
                                .get_CurrentCity();

                        if (
                            currentCity &&
                            typeof currentCity.get_IsOwnBase === "function"
                        ) {
                            isOwnBase =
                                currentCity.get_IsOwnBase() === true;
                        }
                    } catch (e) {
                        isOwnBase = false;
                    }

                    if (isOwnBase) {

                        // Eigene Basis
                        buildingButton.setLabel("FORMATION");
                        buildingButton.show();
                        offButton.exclude();

                    } else if (
                        selectedAllianceId > 0 &&
                        selectedAllianceId === ownAllianceId
                    ) {

                        // Allianzmitglied
                        // Kein Building-/Off-Button
                        buildingButton.exclude();
                        offButton.exclude();

                    } else {

                        // Fremder Spieler
                        // Lager / Vorposten / vergessene Basis
                        buildingButton.setLabel("FORMATION");
                        buildingButton.show();
                        offButton.exclude();
                    }

                }

            } catch (e) {}

        }, 500);


        // ========================================================
        // LAYOUT Button
        // ========================================================

        buildingButton.addListener(
            "execute",
            function () {

                var currentMode =
                    ClientLib.Vis.VisMain
                .GetInstance()
                .get_Mode();

                if (currentMode !== 1) {
                    buildingButton.setLabel("FORMATION");
                    openOffFormationSaver();
                    return;
                }

                buildingButton.setLabel("LAYOUT");

                var saverUi = createSaverWindow("Gebäude-Layouts", 220, 340);
                if (!saverUi) return;
                var saverContent = saverUi.content;

                // Überschrift innerhalb des Fensters
                var layoutHeading =
                    new qx.ui.basic.Label("Gebäude-Layouts");

                layoutHeading.set({
                    width: 150,
                    height: 20,
                    textColor: "#FFFFFF",
                    textAlign: "center"
                });

                saverContent.add(layoutHeading);

                var input =
                    new qx.ui.form.TextField();

                buildingLayoutInput = input;

                input.set({
                    width: 100,
                    height: 24,
                    placeholder: "Layoutname"
                });


                var layoutList =
                    new qx.ui.container.Composite();

                buildingLayoutList = layoutList;

                layoutList.setLayout(
                    new qx.ui.layout.VBox(2).set({ alignX: "center" })
                );


                var city =
                    ClientLib.Data.MainData
                .GetInstance()
                .get_Cities()
                .get_CurrentOwnCity();

                if (!city) {
                    closeActiveSaverWindow();
                    return;
                }

                var ownCityId =
                    city.get_Id();


                var layouts =
                    localStorage.harziBuildingLayouts;

                layouts =
                    layouts ? JSON.parse(layouts) : {};


                // ====================================================
                // Bereits gespeicherte Layouts anzeigen
                // ====================================================

                if (layouts[ownCityId]) {

                    for (
                        var layoutName in layouts[ownCityId]
                    ) {

                        var row =
                            new qx.ui.container.Composite(
                                new qx.ui.layout.HBox(6)
                            );


                        row.set({
                            width: 105,
                            height: 22
                        });


                        var layoutLabel =
                            new qx.ui.basic.Label(
                                layoutName
                            );

                        layoutLabel.set({
                            width: 75,
                            height: 20,
                            rich: true,
                            textColor: "#FFFFFF",
                            cursor: "pointer"
                        });


                        var deleteButton =
                            new qx.ui.form.Button("X");

                        deleteButton.set({
                            width: 22,
                            height: 20,
                            appearance: "button-text-small"
                        });


                        (function (
                         name,
                          currentRow,
                          currentLabel
                         ) {


                            currentLabel.addListener(
                                "click",
                                function () {

                                    loadBuildingLayout(
                                        name
                                    );
                                }
                            );


                            deleteButton.addListener(
                                "execute",
                                function () {

                                    delete layouts[
                                        ownCityId
                                    ][name];

                                    localStorage
                                        .harziBuildingLayouts =
                                        JSON.stringify(
                                        layouts
                                    );

                                    layoutList.remove(
                                        currentRow
                                    );
                                }
                            );


                        })(
                            layoutName,
                            row,
                            layoutLabel
                        );


                        row.add(layoutLabel);
                        row.add(deleteButton);

                        layoutList.add(row);
                    }
                }


                saverContent.add(input);





                // ====================================================
                // Speichern
                // ====================================================

                var saveButton =
                    new qx.ui.form.Button(
                        "Speichern"
                    );

                saveButton.set({
                    width: 100,
                    height: 24,
                    appearance: "button-text-small"
                });

                buildingLayoutSaveButton = saveButton;

                saverContent.add(saveButton);


                saveButton.addListener(
                    "execute",
                    function () {

                        var name =
                            input.getValue();


                        if (
                            !name ||
                            !name.trim()
                        ) {
                            return;
                        }


                        name =
                            name.trim();


                        var saved =
                            saveBuildingLayout(
                                name
                            );


                        if (!saved) {
                            return;
                        }


                        var row =
                            new qx.ui.container.Composite(
                                new qx.ui.layout.HBox(6)
                            );


                        row.set({
                            width: 105,
                            height: 22
                        });


                        var layoutLabel =
                            new qx.ui.basic.Label(
                                name
                            );

                        layoutLabel.set({
                            width: 75,
                            height: 20,
                            rich: true,
                            textColor: "#FFFFFF",
                            cursor: "pointer"
                        });


                        var deleteButton =
                            new qx.ui.form.Button("X");

                        deleteButton.set({
                            width: 22,
                            height: 20,
                            appearance: "button-text-small"
                        });


                        layoutLabel.addListener(
                            "click",
                            function () {

                                loadBuildingLayout(
                                    name
                                );
                            }
                        );


                        deleteButton.addListener(
                            "execute",
                            function () {

                                var currentLayouts =
                                    localStorage
                                .harziBuildingLayouts;

                                currentLayouts =
                                    currentLayouts
                                    ? JSON.parse(
                                    currentLayouts
                                )
                                : {};

                                delete currentLayouts[
                                    ownCityId
                                ][name];

                                localStorage
                                    .harziBuildingLayouts =
                                    JSON.stringify(
                                    currentLayouts
                                );

                                layoutList.remove(row);
                            }
                        );


                        row.add(layoutLabel);
                        row.add(deleteButton);

                        layoutList.add(row);

                        input.setValue("");
                    }
                );


                // ====================================================
                // Schließen
                // ====================================================

                var closeButton =
                    new qx.ui.form.Button(
                        "Schließen"
                    );

                closeButton.set({
                    width: 100,
                    height: 24,
                    appearance: "button-text-small"
                });

                buildingLayoutCloseButton = closeButton;

                saverContent.add(closeButton);
                saverContent.add(layoutList);


                closeButton.addListener(
                    "execute",
                    function () {

                        closeActiveSaverWindow();
                        buildingLayoutInput = null;
                        buildingLayoutList = null;
                        buildingLayoutSaveButton = null;
                        buildingLayoutCloseButton = null;
                    }
                );

            }
        );
    }


    // ============================================================
    // Initialisierung
    // ============================================================

    function initBuildingSaver() {
        try {
            if (typeof qx === "undefined") {
                console.warn("BuildingSaver HE: qx noch nicht verfügbar.");
                return;
            }

            var application = qx.core.Init.getApplication();
            if (!application) {
                console.warn("BuildingSaver HE: Anwendung noch nicht verfügbar.");
                return;
            }

            // Nicht mehr von getPlayArea() abhängig sein: Der Saver wird
            // direkt am Desktop positioniert und benötigt den PlayArea-Container nicht.
            console.info("BuildingSaver HE: Initialisierung gestartet.");
            createBuildingSaver();
        } catch (e) {
            console.error("BuildingSaver HE: Initialisierung fehlgeschlagen.", e);
        }
    }


    // ============================================================
    // Warten bis das Spiel vollständig geladen ist
    // ============================================================

    function checkGameLoaded() {
        try {
            if (typeof qx !== "undefined" &&
                qx.core && qx.core.Init &&
                typeof qx.core.Init.getApplication === "function") {

                var application = qx.core.Init.getApplication();
                var desktop = application && application.getDesktop();

                if (desktop) {
                    console.info(
                        "%cBuildingSaver HE 1.4.0: Desktop verfügbar – Initialisierung wird ausgeführt.",
                        "background:#ff0000;color:#ffffff;font-weight:bold;font-size:16px;padding:5px;"
                    );
                    initBuildingSaver();
                    return;
                }
            }
        } catch (e) {
            console.error("BuildingSaver HE: Startprüfung fehlgeschlagen.", e);
        }

        window.setTimeout(checkGameLoaded, 1000);
    }


    // ============================================================
    // Start
    // ============================================================

    if (
        /commandandconquer\.com/i
        .test(document.domain)
    ) {

        window.setTimeout(
            checkGameLoaded,
            1000
        );
    }


})();
