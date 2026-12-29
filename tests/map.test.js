"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
require("../assets/js/paper-map.js");
const { MapRules, MapView, PaperMap } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RANGE = 2320;
const near = (a, b) => Math.abs(a - b) < 1e-9;

/* A round island of 300 m with one lake. */
const land = {
    range: 500, height: (x, z) => (300 - Math.hypot(x, z)) / 12, soft: () => 0,
    trees: [{ x: 50, z: 50 }], lakes: [], rivers: [],
};

test("a picture of the map converts both ways, fits the island and zooms at the pointer", () => {
    const view = MapView.fit(1200, 700, { x0: -300, x1: 300, z0: -300, z1: 300 }, [300, 20, 100, 20]);
    assert.ok(view.px(-300) >= 300 - 1e-6 && view.px(300) <= 1100 + 1e-6, "keeps the margins");
    assert.ok(near(view.py(-300), 20) && near(view.py(300), 680), "north is up, full height");
    const at = view.worldAt(420, 130);
    assert.ok(near(view.px(at.x), 420) && near(view.py(at.z), 130));
    const close = view.zoomed(3, 420, 130, view.s, view.s * 6), same = close.worldAt(420, 130);
    assert.ok(near(close.s, view.s * 3) && near(same.x, at.x) && near(same.z, at.z), "the point under the pointer stays");
    assert.equal(view.zoomed(0.1, 0, 0, view.s, view.s * 6).s, view.s, "never smaller than the whole island");
    const pushed = view.moved(99999, 0).kept({ x0: -300, x1: 300, z0: -300, z1: 300 });
    assert.equal(pushed.x, -300, "the island cannot be pushed out of the picture");
});

test("the coast is one closed line at sea level", () => {
    const paper = new PaperMap(land), coast = paper.coast.slice().sort((a, b) => b.length - a.length)[0];
    coast.forEach(([x, z]) => assert.ok(Math.abs(Math.hypot(x, z) - 300) < 6));
    assert.deepEqual(coast[0], coast[coast.length - 1]);
    assert.ok(Math.abs(paper.bounds.x0 + 300) < 8 && Math.abs(paper.bounds.z1 - 300) < 8);
});

test("every place the game knows has a sign on the map", () => {
    const app = read("assets/js/minimap.js"), table = app.match(/const SIGHT_LOOKS = \{[\s\S]*?\};/)[0];
    const signs = [...table.matchAll(/: \["(\w+)"/g)].map((m) => m[1]);
    assert.ok(signs.length > 5);
    signs.push(...Object.values(globalThis.InselAdventure.Catalogs.sights).flatMap((look) => look.sign || []));
    signs.forEach((name) => assert.ok(PaperMap.SYMBOLS.includes(name), name));
});

test("waypoints are validated and clamped to the map", () => {
    assert.deepEqual(MapRules.normalizeWaypoint({ x: 10, z: -20 }, RANGE),
        { x: 10, z: -20 });
    assert.deepEqual(MapRules.normalizeWaypoint({ x: 99999, z: -99999 }, RANGE),
        { x: RANGE, z: -RANGE });
    assert.equal(MapRules.normalizeWaypoint(null, RANGE), null);
    assert.equal(MapRules.normalizeWaypoint({ x: "a", z: 1 }, RANGE), null);
    assert.equal(MapRules.normalizeWaypoint(undefined, RANGE), null);
});

test("F12 lands on the ground at the cross, or swimming in deep water", () => {
    const swim = 1.32;
    // Dry hill: feet on the ground there.
    assert.deepEqual(MapRules.teleportLanding(42, 0, 0, swim),
        { y: 42, depth: 0, swimming: false });
    // Shallow water: still standing on the bed, wading.
    assert.deepEqual(MapRules.teleportLanding(-0.5, 0, 0.5, swim),
        { y: -0.5, depth: 0.5, swimming: false });
    // Chest-deep and more: swimming at the surface, never on the bed.
    const deep = MapRules.teleportLanding(-8, 0, 8, swim);
    assert.equal(deep.swimming, true);
    assert.equal(deep.y, -0.95);
    assert.equal(deep.depth, 8);
    // A lake surface above sea level counts the same way.
    assert.equal(MapRules.teleportLanding(10, 14, 4, swim).y, 14 - 0.95);
    // A hut floor above the water stays dry even over a deep bed.
    assert.deepEqual(MapRules.teleportLanding(2, 0, 8, swim),
        { y: 2, depth: 0, swimming: false });
    // Exactly at the threshold one still stands; past it one swims.
    assert.equal(MapRules.teleportLanding(-swim, 0, swim, swim).swimming, false);
    assert.equal(MapRules.teleportLanding(-swim - 0.01, 0, swim + 0.01, swim).swimming, true);
});

test("F12 teleports to the waypoint and is kept from the browser", () => {
    const app = require("./app-source.js").appSource;
    const html = require("./page-source.js").html;
    assert.match(app, /e\.code === "F12"/);
    assert.match(app, /F12[\s\S]{0,400}e\.preventDefault\(\)/, "no devtools");
    assert.match(app, /function teleportToWaypoint\(\)/);
    assert.match(app, /!S\.waypoint\) \{\s*return false/, "no cross, nothing happens");
    assert.match(app, /standingHeight\(wp\.x, wp\.z\)/, "ground level at the cross");
    assert.match(app, /teleportLanding\(ground/);
    assert.match(app, /toggleMap\(false\)/, "the map closes on arrival");
    assert.match(app, /saveGame\("action"\)/, "the new place is saved");
    assert.match(html, /F12/, "the help says so");
    // Fingers have no F12: the map itself carries a "Zum Kreuz" button,
    // shown only while a cross is set, wired to the same teleport.
    assert.match(html, /id="btnWaypointGo"[^>]*hidden>Zum Kreuz</);
    assert.match(app, /\$\("btnWaypointGo"\)\.hidden = !S\.waypoint/);
    assert.match(app, /\$\("btnWaypointGo"\)\.addEventListener\("click"[\s\S]{0,200}teleportToWaypoint\(\)/);
});

test("the test helpers on the map live in the debug mode only", () => {
    const app = require("./app-source.js").appSource;
    const html = require("./page-source.js").html;
    const css = read("assets/css/fieldbook.css");
    // F12 belongs to the browser again while the debug mode is off: the
    // teleport, and with it preventDefault, only runs when it is on.
    assert.match(app, /e\.code === "F12" && gameSettings\.debug/);
    // "Zum Kreuz" and the "Ort" field stay hidden without it, and their
    // handlers refuse as well.
    assert.match(app, /\$\("btnWaypointGo"\)\.hidden = !S\.waypoint \|\| !debugOn\(\)/);
    assert.match(app, /\$\("mapJump"\)\.hidden = !debugOn\(\)/);
    assert.match(app, /if \(gameSettings\.debug\) \{\s*teleportToWaypoint\(\)/);
    assert.match(app, /if \(!gameSettings\.debug\) \{\s*return;/);
    assert.match(html, /<form id="mapJump"[^>]*hidden>/, "hidden from the start");
    assert.match(css, /#mapJump\[hidden\] \{ display: none; \}/);
    // The coordinates at the mouse: same writing the "Ort" field takes.
    assert.match(html, /id="mapCoords" hidden/);
    assert.match(app, /placeText\(mapView\.worldAt\(x, y\)\)/);
    assert.match(app, /!debugOn\(\) \|\| !mapExpanded\(\)/, "only on the large map, only in debug");
    // Every findable place and ruin stands on the debug map, even the
    // undiscovered ones: red writing, tooltip with name, the note that
    // it is still undiscovered, and its coordinates. Without debug only
    // found places (and the bare volcano sign) are drawn.
    const minimap = read("assets/js/minimap.js");
    assert.match(minimap, /if \(!lm\.found && !debug && sign !== "volcano"\) \{\s*return;/,
        "undiscovered places stay off the map without debug");
    assert.match(minimap, /red: !lm\.found && debug/, "undiscovered debug marks are written in red");
    assert.match(minimap, /text: lm\.found \|\| debug \? phrase\("sights\.titles\." \+ lm\.id\) : ""/,
        "undiscovered places are named in debug only");
    assert.match(minimap, /phrase\("minimap\.notDiscoveredYetPlace", \{ placeText: InselAdventure\.MapRules\.placeText\(lm\)/,
        "the debug tooltip gives the coordinates");
    assert.match(html, /alle findbaren Orte und Ruinen stehen auf der Karte/,
        "the settings note says so");
});

test("a place can be typed in as two numbers", () => {
    assert.deepEqual(MapRules.parsePlace("979 / -183"), { x: 979, z: -183 });
    assert.deepEqual(MapRules.parsePlace("Ort 979 / \u2212183, Build 213"), { x: 979, z: -183 });
    assert.deepEqual(MapRules.parsePlace("12.5,-7"), { x: 12.5, z: -7 });
    assert.equal(MapRules.parsePlace("979"), null);
    assert.equal(MapRules.parsePlace(""), null);
    const text = MapRules.placeText({ x: 978.6, z: -183.2 });
    assert.equal(text, "979 / \u2212183");
    assert.deepEqual(MapRules.parsePlace(text), { x: 979, z: -183 });
});

test("bearing runs clockwise from north; HUD arrow is camera-relative", () => {
    const from = { x: 0, z: 0 };
    assert.ok(near(MapRules.bearing(from, { x: 0, z: -100 }), 0), "north");
    assert.ok(near(MapRules.bearing(from, { x: 100, z: 0 }), Math.PI / 2), "east");
    assert.ok(near(Math.abs(MapRules.bearing(from, { x: 0, z: 100 })), Math.PI), "south");
    assert.ok(near(MapRules.bearing(from, { x: -100, z: 0 }), -Math.PI / 2), "west");
    assert.equal(MapRules.distance(from, { x: 300, z: 400 }), 500);
    // Camera yaw 0 looks north: east is 90 degrees to the right.
    assert.ok(near(MapRules.relativeBearing(Math.PI / 2, 0), Math.PI / 2));
    // Turning the camera to face east (yaw -PI/2) centres the arrow.
    assert.ok(near(MapRules.relativeBearing(Math.PI / 2, -Math.PI / 2), 0));
    // Behind stays behind, wrapped into -PI..PI.
    assert.ok(near(Math.abs(MapRules.relativeBearing(Math.PI, 0)), Math.PI));
    assert.ok(near(MapRules.relativeBearing(-Math.PI / 2, Math.PI), Math.PI / 2));
});

test("expanded map is crisp, waypoint persists and HUD shows the way", () => {
    const app = require("./app-source.js").appSource;
    const html = require("./page-source.js").html;
    assert.match(app, /devicePixelRatio/, "DPR-aware backing store");
    assert.match(html, /<script src="assets\/js\/paper-map\.js">/);
    assert.match(app, /waypoint: S\.waypoint \? \{ x: r1\(S\.waypoint\.x\)/, "saved");
    assert.match(app, /S\.waypoint = IA\.MapRules\.normalizeWaypoint\(d\.waypoint/);
    assert.match(app, /function mapClick\(e\)/);
    assert.match(app, /Wegpunkt gelöscht/, "marker tap clears");
    assert.match(html, /id="btnWaypointClear"[^>]*>Wegpunkt löschen</);
    assert.match(html, /id="waypointHud"/);
    assert.match(app, /Wegpunkt erreicht/);
    assert.match(app, /"Wegpunkt · \{dist\} m", \{ dist: Math\.round\(dist\)/);
    const fresh = IA.GameState.create({ x: 0, z: 0 }, 0);
    assert.equal(fresh.waypoint, null);
});
