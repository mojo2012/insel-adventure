"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const IA = require("../assets/js/core.js");
const { MapRules } = IA;
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RANGE = 2320;
const near = (a, b) => Math.abs(a - b) < 1e-9;

test("map fractions and world metres convert both ways", () => {
  assert.deepEqual(MapRules.worldFromFraction(0.5, 0.5, RANGE), { x: 0, z: 0 });
  assert.deepEqual(MapRules.worldFromFraction(0, 0, RANGE),
    { x: -RANGE, z: -RANGE }, "top-left is north-west");
  assert.deepEqual(MapRules.worldFromFraction(1, 1, RANGE),
    { x: RANGE, z: RANGE });
  for (const [x, z] of [[-800, 300], [1234, -987], [0, -2320]]) {
    const f = MapRules.fractionFromWorld(x, z, RANGE);
    const w = MapRules.worldFromFraction(f.fx, f.fy, RANGE);
    assert.ok(near(w.x, x) && near(w.z, z), x + "," + z);
  }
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
  const html = read("index.html");
  assert.match(app, /devicePixelRatio/, "DPR-aware backing store");
  assert.match(app, /var SIZE = 1024/, "high-resolution map base");
  assert.match(app, /waypoint: S\.waypoint \? \{ x: r1\(S\.waypoint\.x\)/, "saved");
  assert.match(app, /S\.waypoint = IA\.MapRules\.normalizeWaypoint\(d\.waypoint/);
  assert.match(app, /function mapClick\(e\)/);
  assert.match(app, /Wegpunkt gelöscht/, "marker tap clears");
  assert.match(html, /id="btnWaypointClear"[^>]*>Wegpunkt löschen</);
  assert.match(html, /id="waypointHud"/);
  assert.match(app, /Wegpunkt erreicht/);
  assert.match(app, /"Wegpunkt · " \+ Math\.round\(dist\) \+ " m"/);
  const fresh = IA.GameState.create({ x: 0, z: 0 }, 0);
  assert.equal(fresh.waypoint, null);
});
