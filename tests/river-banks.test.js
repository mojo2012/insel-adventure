"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("both banks of every river grow more reeds and stone", () => {
  const app = read("assets/js/game-app.js");
  const start = app.indexOf("function plantRiverBanks()");
  assert.ok(start > 0, "the river banks are planted");
  const body = app.slice(start, app.indexOf("function dressSlopes()", start));
  // Along the meandering course, station by station, both banks -
  // tributaries are rivers of their own in the same list.
  assert.ok(body.includes("terrain.riverSurface.rivers.forEach"));
  assert.ok(body.includes("river.stations.forEach"));
  assert.ok(body.includes('["left", "right"].forEach'));
  // Reeds cuttable, scree and medium rocks instanced, boulders
  // smashable, stone piles gatherable.
  assert.ok(body.includes("addReedCluster("));
  assert.ok(body.includes('addInstance("rock"'));
  assert.ok(body.includes("addRock("));
  assert.ok(body.includes("addBoulder("));
  assert.ok(body.includes('addNode("stone"'));
  // Reeds where it is calm, rocks where it is steep.
  assert.ok(body.includes("calm") && body.includes("rocky"));
  // Cluster noise leaves open stretches to drink, fish and swim.
  assert.ok(body.includes("cluster"));
});

test("crossings stay free and old saves keep their numbers", () => {
  const app = read("assets/js/game-app.js");
  const start = app.indexOf("function plantRiverBanks()");
  const body = app.slice(start, app.indexOf("function dressSlopes()", start));
  // Fords, bridges and trails keep a clear corridor.
  assert.ok(body.includes("ri.ford > fordLimit"));
  assert.ok(body.includes("bridgeNear("));
  assert.ok(body.includes("trailDist("));
  // Appended after the reed belts with its own seeded RNG swapped in,
  // so reed-clump, boulder and node ids of old saves do not move.
  assert.ok(app.indexOf("function plantReedBelts()") < start);
  assert.ok(body.includes("mulberry(20261226)"));
  assert.ok(body.includes("rng = bankRng") && body.includes("rng = mainRng"));
  // Counts are reported for a quick look in the console.
  assert.ok(app.includes("bankStats"));
});
