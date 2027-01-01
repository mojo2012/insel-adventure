/**
 * Insel Adventure - the small and the large map, their marks and the waypoint.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }

    /** Sign on the map, or null. @param {string} id @returns {string | null} */
    function sightSign(id) {
        return InselAdventure.Catalogs.sights[id].sign;
    }
    /** Tooltip for a discovered place: its short name and one plain sentence. */
    function sightTip(id) {
        return { title: phrase("sights.titles." + id), text: phrase("sights.tips." + InselAdventure.Catalogs.sights[id].tip) };
    }
    const OWN_SIGNS = { house: phrase("minimap.myHouse"), fire: phrase("minimap.campfire"), well: phrase("minimap.well"), work: phrase("minimap.workshop"), bed: phrase("minimap.sleepingPlace"), chest: phrase("minimap.supplies"), trap: phrase("minimap.fishTrap"), plant: phrase("minimap.planted") };
    const OWN_TIPS = {
        house: phrase("minimap.liveInsideSafeWeather"),
        fire: phrase("minimap.campfireCookingRoastingWarmth"),
        well: phrase("minimap.wellFillDrinkingVessel"),
        work: phrase("minimap.oneWorkshopsMakeThings"),
        bed: phrase("minimap.sleepingPlaceRestSleep"),
        chest: phrase("minimap.suppliesSafelyStowedAway"),
        trap: phrase("minimap.fishTrapCheckWhether"),
        plant: phrase("minimap.plantedSomethingNeedsTime"),
        pond: phrase("minimap.pitWaterDug")
    };
    /** Tooltip for something the player built or dug. */
    function ownTip(symbol, text) {
        return { title: text || OWN_SIGNS[symbol] || phrase("minimap.myMark"), text: OWN_TIPS[symbol] || "" };
    }

    function create(game) {
        const {
            clamp, LAKES, RIVERS, SPAWN, treeRegistry, groundH, riverCourses, softGround, SIGHTS, S, parts,
            closeOtherDialogs, dialogsChanged, toast, gameSettings
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* Island map rendered from real height data with relief, cliffs, rivers
           and volcano. Rendered well above the largest display size so the
           expanded map stays crisp on high-density screens instead of being
           an upscaled thumbnail; overlays are drawn per frame at the canvas
           backing-store resolution. */
        /* ================= Island map =================
           Drawn by paper-map.js as ink on paper. The small one shows the surroundings
           of the player, the large one (M) the whole island, with mouse wheel, two
           fingers also closer. Each has a painted sheet that is made
           anew in the background; player and waypoint are drawn on top every time. */
        const MAP_RANGE = 2320;
        const paperMap = new InselAdventure.PaperMap((function () {
            const ground = {};
            return {
                range: MAP_RANGE, height: groundH, trees: treeRegistry, lakes: LAKES, rivers: RIVERS,
                soft: function (x, z) {
                    softGround.at(x, z, ground); return Math.max(ground.mire || 0, ground.bog || 0);
                }
            };
        })());
        const smallSheet = new InselAdventure.MapSheet(paperMap), largeSheet = new InselAdventure.MapSheet(paperMap);
        let mapView = null, mapFit = null, mapSettled = 0;   // section on the large map, the whole island, when to repaint
        let lastView = null, lastPointerType = "mouse";      // view last drawn (for tooltips), how the last press came
        let swallowMapClick = function () {
            return false;
        };
        const SMALL_MAP_SCALE = 0.27, MAP_ZOOM = 6;            // pixels per metre; how much closer it goes

        /** Everything the player knows: found places and what they built.
            Every mark carries its tooltip; only the still-undiscovered volcano
            is drawn without one, so the slip never gives a place away. The
            debug mode lifts that curtain for testing: every findable place
            and ruin stands on the map, the still-undiscovered ones written
            in red, and their tooltip says so and gives the coordinates. */
        function mapMarks() {
            const /** @type {any[]} */ marks = [], debug = debugOn();
            function own(list, symbol, text) {
                list.forEach(function (o) {
                    marks.push({ x: o.x, z: o.z, symbol: symbol, own: true, red: !!text, text: text || "", tip: ownTip(symbol, text) });
                });
            }
            marks.push({ x: SPAWN.x + 34, z: SPAWN.z + 20, symbol: null, text: phrase("minimap.startingBeach"), tip: { title: phrase("minimap.startingBeach"), text: phrase("minimap.whereCameAshore") } });
            SIGHTS.forEach(function (lm) {
                const sign = sightSign(lm.id);
                if (!lm.found && !debug && !InselAdventure.Catalogs.sights[lm.id].known) {
                    return;
                }
                let tip = null;
                if (lm.found) {
                    tip = sightTip(lm.id);
                } else if (debug) {
                    tip = sightTip(lm.id);
                    tip.text = InselAdventure.sentences(tip.text, phrase("minimap.notDiscoveredYetPlace", { placeText: InselAdventure.MapRules.placeText(lm) }));
                }
                marks.push({ x: lm.x, z: lm.z, symbol: sign, red: !lm.found && debug,
                    text: lm.found || debug ? phrase("sights.titles." + lm.id) : "", tip: tip });
            });
            own(parts.houses(), "house", phrase("minimap.myHouse"));
            game.entities.with(InselAdventure.Abilities.MapSign).forEach(function (/** @type {any} */ e) {
                own([e], e.get(InselAdventure.Abilities.MapSign).settings.symbol, InselAdventure.Catalogs.things[e.kind].onMap);
            });
            own(game.entities.with(InselAdventure.Abilities.Growth).filter(function (/** @type {any} */ h) {
                return h.get(InselAdventure.Abilities.Growth).fruit !== null;
            }), "plant");
            own(game.entities.with(InselAdventure.Abilities.Seep).filter(function (/** @type {any} */ h) {
                return h.get(InselAdventure.Abilities.Seep).sips() !== null;
            }), "pond");
            return marks;
        }
        /** Rivers the player led away: dry game.beds first, then the new courses. */
        function mapRivers() {
            const list = [];
            if (riverCourses.changed) {
                [true, false].forEach(function (dry) {
                    riverCourses.pieces.forEach(function (p) {
                        if (dry ? !p.goal : !p.stream) {
                            return;
                        }
                        list.push({ dry: dry, width: 1, path: p.stations.filter(function (_, i) {
                            return i <= p.limit;
                        }) });
                    });
                });
            }
            return list;
        }
        function mapExpanded() {
            return $("minimap").classList.contains("expanded");
        }
        /* The test helpers on the map - jumping to the cross or to typed
           numbers, and the coordinates at the mouse - live in the debug
           mode from the settings and stay hidden without it. */
        function debugOn() {
            return !!(gameSettings && gameSettings.debug);
        }
        function hideMapCoords() {
            const el = $("mapCoords"); if (el) {
                el.hidden = true;
            }
        }
        /** Size the canvas backing store to its CSS size x devicePixelRatio. */
        function fitMapCanvas() {
            const cv = $("mapCanvas"), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
            const w = Math.max(40, cv.clientWidth), h = Math.max(40, cv.clientHeight);
            if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
                cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
            }
            return { cv: cv, w: w, h: h, dpr: dpr };
        }
        /** What the large map shows: the island and the marks out at sea. */
        function mapBounds() {
            const b = Object.assign({}, paperMap.bounds), room = 110;
            SIGHTS.forEach(function (lm) {
                if (!lm.seen || !lm.found && !debugOn()) {
                    return;
                }
                b.x0 = Math.min(b.x0, lm.x - room); b.x1 = Math.max(b.x1, lm.x + room); b.z0 = Math.min(b.z0, lm.z - room); b.z1 = Math.max(b.z1, lm.z + room);
            });
            return b;
        }
        /** Where the whole island lies between title, legend and compass. */
        function wholeIsland(w, h) {
            const wide = w > 820 && w > h * 1.35, b = mapBounds();
            /* A mark south of the island and its name keep clear of the line of help below. */
            const low = b.z1 > paperMap.bounds.z1 ? 40 : 0;
            return InselAdventure.MapView.fit(w, h, b, wide ? [w * 0.27, 14, w * 0.13, 14 + low] : w > h ? [w * 0.24, 22, w * 0.16, 22 + low] : [22, 84, 22, 84]);
        }
        function drawMinimap() {
            const size = fitMapCanvas(), cx = /** @type {CanvasRenderingContext2D} */ (size.cv.getContext("2d")), expanded = mapExpanded(), marks = mapMarks(), rivers = mapRivers();
            let view, sheet, style;
            if (expanded) {
                const fit = wholeIsland(size.w, size.h);
                if (!fit.same(mapFit)) {
                    mapFit = fit; mapView = fit;
                }
                view = mapView; sheet = largeSheet;
                style = { size: size.w > 820 ? 1.12 : 0.9, letters: size.w > 820 ? 21 : 18, rivers: rivers };
            } else {
                sheet = smallSheet;
                view = new InselAdventure.MapView(size.w, size.h, S.px, S.pz, SMALL_MAP_SCALE * Math.min(1, size.w / 190));
                style = { size: 1, letters: 17, rivers: rivers };
                marks.forEach(function (m) {
                    m.text = "";
                });
            }
            lastView = view;
            const key = marks.map(function (m) {
                return m.symbol + Math.round(m.x) + "," + Math.round(m.z) + m.text;
            }).join() + rivers.map(function (r) {
                return r.dry + "" + r.path.length;
            }).join();
            /* A sheet wider than the section, so that walking and moving it need no new one at once. */
            const on = sheet.job ? sheet.job.view : sheet.view, whole = view === mapFit, much = whole ? 1 : expanded ? 1.5 : 2;
            const w = Math.round(size.w * much), h = Math.round(size.h * much), spare = (much - 1) / 2 * 0.8;
            const stays = on && on.w === w && on.h === h && on.s === view.s && Math.abs(on.x - view.x) * view.s < size.w * spare && Math.abs(on.z - view.z) * view.s < size.h * spare;
            if (stays || !expanded || performance.now() >= mapSettled) {
                sheet.want(stays && !whole ? on : whole ? view : new InselAdventure.MapView(w, h, view.x, view.z, view.s), marks, style, size.dpr, key);
            }
            if (sheet.job || expanded && performance.now() < mapSettled) {
                paintMaps();
            }
            cx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
            cx.clearRect(0, 0, size.w, size.h);
            sheet.draw(cx, view);
            if (S.waypoint) {
                InselAdventure.PaperMap.cross(cx, view.px(S.waypoint.x), view.py(S.waypoint.z));
            }
            InselAdventure.PaperMap.arrow(cx, view.px(S.px), view.py(S.pz), S.face, expanded ? 1 : 0.85);
            if (expanded) {
                drawMapScale(cx, view);
            }
        }
        /** The bar with its metres, bottom left. */
        function drawMapScale(cx, view) {
            const metres = [1000, 500, 200, 100, 50].find(function (m) {
                    return m * view.s < 190;
                }) || 50, long = metres * view.s, x = view.w > 820 ? 34 : 16, y = view.h - 44;
            cx.strokeStyle = cx.fillStyle = "#2a1b0f"; cx.lineCap = "butt"; cx.lineWidth = 2;
            cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + long, y); cx.moveTo(x, y - 7); cx.lineTo(x, y + 7); cx.moveTo(x + long, y - 7); cx.lineTo(x + long, y + 7); cx.stroke();
            cx.fillRect(x, y - 3, long / 2, 6);
            cx.font = '14px "Special Elite", monospace'; cx.textAlign = "center"; cx.textBaseline = "top";
            cx.fillText("0", x + 4, y + 12); cx.fillText(metres + " m", x + long, y + 12);
        }
        /** Goes on painting the sheets between the pictures of the game. */
        let mapsPainting = false;
        function paintMaps() {
            if (mapsPainting) {
                return;
            }
            mapsPainting = true;
            requestAnimationFrame(function () {
                mapsPainting = false;
                const waiting = mapExpanded() && performance.now() < mapSettled, sheet = mapExpanded() ? largeSheet : smallSheet;
                if (sheet.step(mapExpanded() ? 24 : 7) || !waiting && !sheet.job) {
                    drawMinimap();
                } else if (sheet.job || waiting) {
                    paintMaps();
                }
            });
        }
        /** A canvas writes with a font only once it is there. */
        if (document.fonts && document.fonts.load) {
            Promise.all(['20px "La Belle Aurore"', '14px "Special Elite"'].map(function (f) {
                return document.fonts.load(f);
            })).then(function () {
                smallSheet.key = largeSheet.key = "";
            }, function () {});
        }
        function mapHint() {
            return S.waypoint ? phrase("minimap.clickMoveTargetTap") : phrase("minimap.clickSetTargetTap");
        }
        /** Legend and the note about the waypoint beside the island. */
        function refreshMapNotes() {
            const used = {}, legend = $("mapLegend");
            mapMarks().forEach(function (m) {
                if (OWN_SIGNS[m.symbol]) {
                    used[m.symbol] = true;
                }
            });
            legend.innerHTML = "";
            Object.keys(OWN_SIGNS).forEach(function (symbol) {
                if (!used[symbol]) {
                    return;
                }
                const row = document.createElement("li"), cv = document.createElement("canvas"), cx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
                cv.width = cv.height = 60; cx.scale(2, 2);
                InselAdventure.PaperMap.symbol(cx, symbol, 15, 16, 1.2);
                row.appendChild(cv); row.appendChild(document.createTextNode(OWN_SIGNS[symbol]));
                legend.appendChild(row);
            });
            $("mapSigns").hidden = !legend.children.length;
            $("mapGoal").textContent = S.waypoint ? phrase("minimap.redCrossMyTarget", { distance: Math.round(InselAdventure.MapRules.distance({ x: S.px, z: S.pz }, S.waypoint)) }) : "";
            $("mapLabel").textContent = mapHint();
            $("btnWaypointClear").hidden = !S.waypoint;
            $("mapJump").hidden = !debugOn();
            if (!debugOn()) {
                hideMapCoords();
            }
            $("mapPlace").placeholder = InselAdventure.MapRules.placeText({ x: S.px, z: S.pz });
        }
        /** The numbers of the waypoint in the field "Ort" (debug mode): "Hin" leads there. */
        function fillPlace() {
            $("mapPlace").value = S.waypoint ? InselAdventure.MapRules.placeText(S.waypoint) : "";
        }
        /** With a gamepad the middle of the paper is red: a waypoint goes there, and one moves the map under it. */
        let byPad = false;
        /** @param {boolean} on */
        function steerByPad(on) {
            if (on !== byPad) {
                byPad = on;
                $("minimap").classList.toggle("byPad", on);
                showMapSection(mapView); drawMinimap();
            }
        }
        function toggleMap(force) {
            InselAdventure.Tips.hide();
            const el = $("minimap");
            const open = force != null ? force : !el.classList.contains("expanded");
            if (open) {
                closeOtherDialogs("map");
            }
            el.classList.toggle("expanded", open);
            el.setAttribute("aria-label", open
                ? phrase("minimap.islandMapClickSet")
                : phrase("minimap.enlargeIslandMap"));
            if (open) {
                showMapSection(mapFit); refreshMapNotes(); fillPlace();
            } else {
                $("mapLabel").textContent = "M"; hideMapCoords();
            }
            dialogsChanged();
            drawMinimap();
        }
        /** Shows this section of the large map; it is painted afresh once it rests. */
        function showMapSection(view) {
            mapView = view;
            if (view && view !== mapFit) {
                mapView = view.kept(mapBounds());
                if (!byPad && view.s <= mapFit.s * 1.02) {
                    mapView = mapFit;
                }
            }
            $("minimap").classList.toggle("zoomed", !!mapFit && mapView !== mapFit);
        }
        function zoomMap(/** @type {number} */ factor, /** @type {number | undefined} */ x, /** @type {number | undefined} */ y) {
            if (!mapExpanded() || !mapView) {
                return;
            }
            if (x == null) {
                x = mapView.w / 2; y = mapView.h / 2;
            }
            showMapSection(mapView.zoomed(factor, x, y, mapFit.s, mapFit.s * MAP_ZOOM));
            mapSettled = performance.now() + 160;
            drawMinimap();
        }
        /** Moves the large map: with a gamepad always, else while it is zoomed in. @param {number} dx pixels @param {number} dy */
        function moveMap(dx, dy) {
            if (mapExpanded() && mapView && (byPad || mapView !== mapFit)) {
                showMapSection(mapView.moved(dx, dy)); mapSettled = performance.now() + 60; drawMinimap();
            }
        }
        /** Set, move or clear the waypoint; persists and refreshes HUD/map. */
        function setWaypoint(wp) {
            S.waypoint = InselAdventure.MapRules.normalizeWaypoint(wp, MAP_RANGE);
            fillPlace();
            if (mapExpanded()) {
                refreshMapNotes();
            }
            drawMinimap();
            updateMapRing();
            game.saving.saveGame("action");
        }
        /** @param {{ x: number, z: number }} place */
        function placeWaypoint(place) {
            setWaypoint(place);
            const dist = Math.round(InselAdventure.MapRules.distance({ x: S.px, z: S.pz }, S.waypoint));
            toast(phrase("minimap.waypointSetDistAway", { dist }));
        }
        function removeWaypoint() {
            if (S.waypoint) {
                setWaypoint(null); toast(phrase("minimap.waypointRemoved"));
            }
        }
        /** A on the gamepad: the waypoint goes in the middle of the paper. */
        function placeInMiddle() {
            if (mapView && S.mode === "playing") {
                placeWaypoint({ x: mapView.x, z: mapView.z });
            }
        }
        /** The mark under a client point, in the view last drawn, or null. */
        function markAt(clientX, clientY) {
            if (!lastView) {
                return null;
            }
            const rect = $("mapCanvas").getBoundingClientRect(), x = clientX - rect.left, y = clientY - rect.top;
            const points = mapMarks().map(function (m) {
                return Object.assign(m, { px: lastView.px(m.x), py: lastView.py(m.z) });
            });
            return InselAdventure.Tips.pick(points, x, y, mapExpanded() ? 30 : 22);
        }
        /** Show the tooltip slip for the mark under the point; true if one was there. */
        function showMarkTip(clientX, clientY) {
            const mark = markAt(clientX, clientY);
            if (!mark) {
                InselAdventure.Tips.hide(); return false;
            }
            const away = Math.round(InselAdventure.MapRules.distance({ x: S.px, z: S.pz }, mark));
            InselAdventure.Tips.show(mark.tip.title, InselAdventure.sentences(mark.tip.text, away > 25 && phrase("minimap.awayAway", { away })), clientX, clientY);
            return true;
        }
        function mapClick(e) {
            if (swallowMapClick()) {
                return;
            }   // the release after a long-press tip
            if (S.mode !== "playing") {
                return;
            }
            if (!mapExpanded()) {
                toggleMap(true); return;
            }
            const rect = $("mapCanvas").getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
            if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
                return;
            }
            /* A finger tapping a mark reads its slip instead of moving the goal. */
            if (lastPointerType !== "mouse" && showMarkTip(e.clientX, e.clientY)) {
                return;
            }
            InselAdventure.Tips.hide();
            /* Tapping the marker itself clears it instead of moving it. */
            if (S.waypoint && Math.hypot(mapView.px(S.waypoint.x) - x, mapView.py(S.waypoint.z) - y) < 22) {
                removeWaypoint();
                return;
            }
            placeWaypoint(mapView.worldAt(x, y));
        }
        /* Moving and zooming the large map: drag, wheel or two fingers. A drag is no click. */
        const mapFingers = new Map();
        let mapDragged = false;
        $("mapCanvas").addEventListener("pointerdown", /** @this {any} */ function (e) {
            if (!mapExpanded()) {
                return;
            }
            if (!mapFingers.size) {
                mapDragged = false;
            }
            mapFingers.set(e.pointerId, { x: e.clientX, y: e.clientY, way: 0 });
            this.setPointerCapture(e.pointerId);
        });
        $("mapCanvas").addEventListener("pointermove", /** @this {any} */ function (e) {
            const finger = mapFingers.get(e.pointerId);
            if (!finger || !mapExpanded()) {
                return;
            }
            const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
            /** @type {any} */
            let other = null;
            mapFingers.forEach(function (f, id) {
                if (id !== e.pointerId) {
                    other = f;
                }
            });
            finger.way += Math.hypot(dx, dy);
            if (finger.way < 6 && !mapDragged) {
                return;
            }
            mapDragged = true;
            if (other) {
                const rect = this.getBoundingClientRect(), was = Math.hypot(finger.x - other.x, finger.y - other.y) || 1, is = Math.hypot(e.clientX - other.x, e.clientY - other.y) || 1;
                zoomMap(is / was, (e.clientX + other.x) / 2 - rect.left, (e.clientY + other.y) / 2 - rect.top);
            } else {
                moveMap(dx, dy);
            }
            finger.x = e.clientX; finger.y = e.clientY;
        });
        ["pointerup", "pointercancel"].forEach(function (type) {
            $("mapCanvas").addEventListener(type, function (e) {
                mapFingers.delete(e.pointerId);
            });
        });
        $("mapCanvas").addEventListener("wheel", /** @this {any} */ function (e) {
            if (!mapExpanded()) {
                return;
            }
            e.preventDefault();
            InselAdventure.Tips.hide();
            const rect = this.getBoundingClientRect();
            zoomMap(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), e.clientX - rect.left, e.clientY - rect.top);
        }, { passive: false });
        /* Tooltips on the marks: hover with the mouse, long-press with a finger
           (on the small map too, without opening it), tap on the large map. */
        $("mapCanvas").addEventListener("pointerdown", function (e) {
            lastPointerType = e.pointerType || "mouse";
        });
        $("mapCanvas").addEventListener("pointermove", function (e) {
            if (e.pointerType === "touch" || e.buttons) {
                return;
            }
            if (S.mode === "playing") {
                showMarkTip(e.clientX, e.clientY);
            }
        });
        $("mapCanvas").addEventListener("pointerleave", function () {
            InselAdventure.Tips.hide(); hideMapCoords();
        });
        /* In the debug mode the numbers of the place under the mouse ride
           along beside the pointer, in the same writing the "Ort" field
           takes, so a spot can be read off and typed back in. */
        $("mapCanvas").addEventListener("pointermove", /** @this {any} */ function (e) {
            const el = $("mapCoords");
            if (!el || e.pointerType === "touch" || e.buttons || !debugOn() || !mapExpanded() || !mapView) {
                hideMapCoords(); return;
            }
            const rect = this.getBoundingClientRect(), box = $("minimap").getBoundingClientRect();
            const x = e.clientX - rect.left, y = e.clientY - rect.top;
            if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
                hideMapCoords(); return;
            }
            el.textContent = InselAdventure.MapRules.placeText(mapView.worldAt(x, y));
            el.hidden = false;
            const mx = e.clientX - box.left, my = e.clientY - box.top;
            el.style.left = mx + "px";
            el.style.top = my + "px";
            el.style.transform = "translate(" + (mx > box.width - 170 ? "calc(-100% - 14px)" : "14px") + ", " +
        (my > box.height - 70 ? "calc(-100% - 14px)" : "14px") + ")";
        });
        swallowMapClick = InselAdventure.Tips.longPress($("mapCanvas"), function (e) {
            if (S.mode === "playing") {
                showMarkTip(e.clientX, e.clientY);
            }
        });
        /** Write to the page only what changed: even equal values cost work there. */
        function putStyle(el, name, value) {
            const had = el._put || (el._put = {});
            if (had[name] !== value) {
                el.style[name] = had[name] = value;
            }
        }
        /** The ring around the small map, north always on top: where the camera looks, and an
            arrow to the waypoint until the player is there. */
        const ring = { look: $("mapLook"), way: $("mapWay") };
        let arrived = true;
        /** @param {number} angle clockwise from north @returns {string} */
        function turned(angle) {
            return "rotate(" + angle.toFixed(3) + "rad)";
        }
        function updateMapRing() {
            const me = { x: S.px, z: S.pz }, goal = S.mode === "playing" ? S.waypoint : null;
            putStyle(ring.look, "transform", turned(-S.yaw));
            const there = !goal || InselAdventure.MapRules.distance(me, goal) <= InselAdventure.MapRules.ARRIVED_METRES;
            if (there !== arrived) {
                arrived = there;
                ring.way.classList.toggle("show", !there);
                if (goal && there) {
                    toast(phrase("minimap.waypointReached"));
                }
            }
            if (!there) {
                putStyle(ring.way, "transform", turned(InselAdventure.MapRules.bearing(me, goal)));
            }
        }

        return {
            MAP_RANGE, mapExpanded, drawMinimap, toggleMap, zoomMap, moveMap, setWaypoint, removeWaypoint, steerByPad, placeInMiddle, mapClick, refreshMapNotes, get mapDragged() {
                return mapDragged;
            }, set mapDragged(value) {
                mapDragged = value;
            }, putStyle, updateMapRing
        };
    }

    InselAdventure.Minimap = { create: create };
    InselAdventure.Minimap.sightTip = sightTip;
    InselAdventure.Minimap.ownTip = ownTip;
    InselAdventure.Minimap.sightSign = sightSign;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Minimap;
    }
})(typeof window !== "undefined" ? window : globalThis);
