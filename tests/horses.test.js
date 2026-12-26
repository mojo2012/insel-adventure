"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
require("../assets/js/core.js");
const { LAND, LandAnimal, horseMeadow } = require("../assets/js/wildlife-rules.js");

function random(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const open = () => true;
const read = (p) => fs.readFileSync(__dirname + "/../" + p, "utf8");

test("horses live only on open meadows near a river", () => {
  const meadow = { height: 14, slope: 0.12, shore: 180, forest: 0.08, water: false, river: 42, moisture: 0.1 };
  assert.equal(horseMeadow(meadow), true);
  for (const bad of [
    { forest: 0.6 },            // deep forest
    { river: 240 },             // no river in reach
    { river: 999 },             // no river at all
    { river: 4 },               // in the river bed itself
    { shore: 8 },               // beach
    { slope: 0.6 },             // steep
    { height: 120 },            // high mountains
    { height: 1 },              // shore band
    { water: true },
    { moisture: -0.8 }          // parched ground
  ]) assert.equal(horseMeadow(Object.assign({}, meadow, bad)), false, JSON.stringify(bad));
});

test("horses are very shy: watch from afar, gallop off early", () => {
  const r = LAND.horse;
  assert.ok(r.notice >= 35 && r.flee >= 20, "notice/flee distances");
  assert.ok(r.run > LAND.deer.run, "gallop faster than a deer runs");
  assert.ok(r.trot > r.walk && r.trot < r.run, "a trot between walk and gallop");
  const a = new LandAnimal("horse", { x: 0, z: 0 }, random(5));
  const player = { x: a.x + 32, z: a.z, speed: 3 };
  a.step(0.05, { player, passable: open });
  assert.equal(a.state, "alert", "watches at 32 m");
  player.x = a.x + 20;
  assert.equal(a.step(0.05, { player, passable: open }), "alarm", "bolts at 20 m");
  let peak = 0, least = 1e9;
  for (let i = 0; i < 300; i++) {
    a.step(0.05, { player, passable: open });
    peak = Math.max(peak, a.speed);
    if (i > 30) least = Math.min(least, Math.hypot(a.x - player.x, a.z - player.z));
  }
  assert.ok(peak > 9, "gallops: " + peak);
  assert.ok(least > 28, "gets well away: " + least);
  assert.notEqual(a.state, "flee", "calms down again");
});

test("a thirsty horse trots to the bank, drinks head down, then grazes", () => {
  const home = { x: 0, z: 0, drink: { x: 46, z: 0, face: Math.PI / 2 } };
  const a = new LandAnimal("horse", home, random(9));
  a.x = 0; a.z = 0; a.thirst = 0.01;
  const player = { x: 400, z: 400, speed: 0 };
  const seen = new Set();
  let peak = 0, drankAt = null;
  for (let i = 0; i < 4000 && !(seen.has("drink") && a.state === "graze"); i++) {
    a.step(0.05, { player, passable: open });
    seen.add(a.state);
    peak = Math.max(peak, a.speed);
    if (a.state === "drink" && !drankAt) drankAt = { x: a.x, z: a.z, heading: a.heading };
  }
  assert.ok(seen.has("drinkWalk") && seen.has("drink"), "went and drank: " + [...seen]);
  assert.ok(peak > LAND.horse.walk + 1, "trotted the long way: " + peak);
  assert.ok(Math.hypot(drankAt.x - 46, drankAt.z) < 4.5, "at the bank");
  assert.ok(a.thirst > 40, "thirst reset after drinking");
});

test("somebody near the bank keeps a horse from drinking", () => {
  const home = { x: 0, z: 0, drink: { x: 20, z: 0, face: Math.PI / 2 } };
  const a = new LandAnimal("horse", home, random(4));
  a.x = 0; a.z = 0; a.thirst = 0.01;
  const player = { x: 26, z: 0, speed: 0 };
  for (let i = 0; i < 200; i++) a.step(0.05, { player, passable: open });
  assert.notEqual(a.state, "drink");
  assert.notEqual(a.state, "drinkWalk");
});

test("the herd model, coats and wiring are in place", () => {
  const models = read("assets/js/animal-models.js");
  for (const coat of ["bay", "black", "chestnut", "grey", "white", "pinto", "palomino", "buckskin"])
    assert.match(models, new RegExp(coat + ": \\{ body:"), coat);
  assert.match(models, /horse: \{/);
  assert.match(models, /trotPhase: \[0, 0\.5, 0\.5, 0\]/, "diagonal trot");
  const wildlife = read("assets/js/wildlife.js");
  assert.match(wildlife, /horseMeadow\(q \? o\.spot\(hx, hz\) : spot\)/, "meadow spawn check");
  assert.match(wildlife, /o\.drinkSpot\(home\)/, "no drink spot, no herd");
  assert.match(wildlife, /state === "drink" \? 1\.14/, "head down to drink");
  assert.match(wildlife, /"iguana", "horse", "shark"/, "prepared while loading");
  const app = read("assets/js/island-animals.js");
  assert.match(app, /drinkSpot: function \(pasture\)/);
  assert.match(app, /horseAlarm:/);
  assert.match(app, /hoof:/);
  const hunting = read("assets/js/hunting-actions.js");
  assert.match(hunting, /a\.kind === "horse"/, "horses are not game");
});

test("a herd spawns on a meadow even when the animal cap is full", () => {
  const IA = globalThis.InselAdventure;
  IA.AnimalModels = { create: () => ({
    build() {},
    make: () => ({ root: { visible: false }, bones: [], rest: [], spec: { gait: {} },
      mesh: { skeleton: { dispose() {} } } })
  }) };
  require("../assets/js/wildlife.js");
  const THREE = { Group: class { add() {} remove() {} } };
  const meadow = { height: 14, slope: 0.12, shore: 180, forest: 0.08, water: false, river: 42, moisture: 0.1 };
  const wildlife = IA.Wildlife.create(THREE, {
    ground: () => 14, depth: () => 0, spot: () => meadow, passable: () => true,
    homes: [], drinkSpot: (home) => ({ x: home.x + 30, z: home.z, face: 0 }),
    quality: "low", sound: null, missing: () => 0
  });
  /* Low quality caps at 14 animals; deer herds around would fill that,
     the horse herd must still come. */
  for (let i = 0; i < 6; i++) wildlife.populate(400, 1200, true);
  const horses = wildlife.list().filter((a) => a.kind === "horse");
  assert.ok(horses.length >= 3, "a herd is there: " + horses.length);
  assert.ok(horses.every((a) => Math.hypot(a.brain.x - 400, a.brain.z - 1200) < 200));
  const source = read("assets/js/wildlife.js");
  assert.match(source, /random\(\) < 0\.85/, "most meadow cells are tried");
  assert.match(source, /for \(var q = 0; q < 8; q\+\+\)/, "several tries per cell");
  assert.match(source, /count >= most && wanted\[i\]\[1\] !== "horse"/, "the cap never keeps horses away");
});

test("the inventory shows live vitals under the detail", () => {
  const html = require("./page-source.js").html;
  const detail = html.indexOf('id="invDetail"'), vitals = html.indexOf('id="invVitals"'), finds = html.indexOf('id="findsTitle"');
  assert.ok(detail > 0 && vitals > detail && finds > vitals, "vitals between detail and finds");
  for (const id of ["invHealthFill", "invHungerFill", "invThirstFill", "invStaminaFill",
                    "invHealthNum", "invHungerNum", "invThirstNum", "invStaminaNum"])
    assert.ok(html.includes('id="' + id + '"'), id);
  for (const label of ["Gesundheit", "Hunger", "Durst", "Ausdauer"])
    assert.ok(html.includes(">" + label + "<"), label);
  const panel = read("assets/js/inventory-panel.js");
  assert.match(panel, /function updateInvVitals\(\)/);
  /* Updated before the signature early-return, so bars move live even
     when the grid itself does not change. */
  const refresh = panel.slice(panel.indexOf("function refreshInventoryPanel"));
  assert.ok(refresh.indexOf("updateInvVitals();") < refresh.indexOf("invSignature) return;"),
    "vitals update on every refresh");
  assert.match(panel, /\["invHealth", S\.health/, "reads the live state");
});
