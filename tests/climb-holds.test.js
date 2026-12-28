"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
["core", "climb-holds"].forEach((name) => require("../assets/js/" + name + ".js"));
const { ClimbHolds, HoldRays } = /** @type {any} */ (globalThis).InselAdventure;

/** @typedef {(x: number, y: number, z: number) => number} Depth */
/** A wall as ClimbHolds feels it. depth above 0: inside the rock. @param {Depth} depth */
const wall = (depth) => ({ radius: 0, feel: (/** @type {number[]} */ ...ray) => HoldRays.march(depth, ...ray) });
/** Flat, 0.4 m before the climber, who looks along +z. @type {Depth} */
const flat = (_x, _y, z) => z - 0.4;

/** Climbs for some seconds; calls look(seen, frame, before) after every step. @param {any} on @param {{ up?: number, side?: number, time?: number }} way @param {(seen: any, frame: any, before: any) => void} look */
function climb(on, { up = 0, side = 0, time = 3 }, look) {
  const holds = new ClimbHolds(), dt = 1 / 60;
  let before = null;
  for (let t = 0; t < time; t += dt) {
    const frame = { x: side * t, y: 5 + up * t, z: 0, face: 0, lean: 0 }, seen = holds.update(dt, frame, on);
    look(seen, frame, before);
    before = { seen, frame };
  }
  return holds;
}
const LIMBS = ["handL", "handR", "footL", "footR"];

test("a hold stays where it is while the body moves past, and two limbs always hold", () => {
  for (const way of [{ up: 0.8 }, { up: -0.8 }, { side: 0.5 }, { up: 1.3 }]) {
    let least = 4, reached = 0;
    climb(wall(flat), way, (seen, frame, before) => {
      if (!before) return;
      const still = LIMBS.filter((l) => Math.hypot(seen[l].at.x + frame.x - before.seen[l].at.x - before.frame.x, seen[l].at.y + frame.y - before.seen[l].at.y - before.frame.y, seen[l].at.z - before.seen[l].at.z) < 1e-6).length;
      least = Math.min(least, still);
      if (still < 4) reached++;
    });
    assert.ok(least >= 2, JSON.stringify(way) + ": only " + least + " limbs hold");
    assert.ok(reached > 20, JSON.stringify(way) + ": they do reach for the next hold");
  }
});
test("hands stay between chest and full reach, feet below the hips", () => {
  climb(wall(flat), { up: 1.3 }, (seen) => {
    for (const l of ["handL", "handR"]) assert.ok(seen[l].at.y > 1.0 && seen[l].at.y < 1.95, l + " at " + seen[l].at.y);
    for (const l of ["footL", "footR"]) assert.ok(seen[l].at.y > -0.15 && seen[l].at.y < 0.8, l + " at " + seen[l].at.y);
    assert.ok(seen.handL.at.x > 0 && seen.handR.at.x < 0, "the arms do not cross");
  });
});
test("whoever hangs still does not fidget", () => {
  const places = new Set();
  climb(wall(flat), {}, (seen) => places.add(LIMBS.map((l) => seen[l].at.y.toFixed(4)).join()));
  assert.equal(places.size, 1);
});
test("hands lie on the stone wherever it is, also around a corner", () => {
  /* Rock only to the left of x = -0.1, and leaning back. */
  const on = wall((x, y, z) => Math.min(z - 0.4 - (y - 6) * 0.2, x + 0.1));
  const seen = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, on);
  for (const l of ["handL", "handR"]) {
    assert.ok(seen[l].at.x > -0.11, l + " beside the rock: " + seen[l].at.x);
    assert.ok(seen[l].n.z < -0.9, l + " faces the climber");
    const deep = 0.4 + (seen[l].at.y + 0.085 - 1) * 0.2;
    assert.ok(Math.abs(seen[l].at.z + 0.028 - deep) < 0.02, l + " at " + seen[l].at.z + " of " + deep);
  }
});
test("the body follows the rock: near before a wall, bent where it leans over", () => {
  const far = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall((_x, _y, z) => z - 0.7));
  const near = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall(flat));
  assert.ok(Math.abs(far.hips - near.hips - 0.3) < 0.02);
  const roof = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall((_x, y, z) => z - (y > 6.1 ? 0.35 : 0.6)));
  assert.ok(roof.pitch < near.pitch, "leans back below rock that juts out");
});
test("feet stand on a ledge rather than against the wall", () => {
  /* Below y = 5.3 the rock comes 0.15 closer. */
  const seen = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall((_x, y, z) => y < 5.3 ? z - 0.35 : z - 0.5));
  for (const l of ["footL", "footR"]) assert.ok(seen[l].n.y > 0.8 && Math.abs(seen[l].at.y - 0.39) < 0.03, l + " at " + seen[l].at.y);
});
test("without rock hands wait near the body, and a trunk is held around", () => {
  const none = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall(() => -1));
  for (const l of LIMBS) assert.ok(none[l].n === null && none[l].at.z < 0.5);
  const trunk = new ClimbHolds().update(1 / 60, { x: 3, y: 5, z: 2, face: 1, lean: 0.1 }, { radius: 0.2, feel: null });
  assert.ok(trunk.handL.n.x > 0.5 && trunk.handR.n.x < -0.5, "palms from both sides");
});
test("rays find the first face that looks at them, and nothing from inside", () => {
  const face = [-1, -1, 2, 0, 1, 2, 1, -1, 2], behind = [-1, -1, 1, 1, -1, 1, 0, 1, 1];
  const hit = HoldRays.strike(face.concat(behind), 0, 0, 0, 0, 0, 1, 5);
  assert.equal(hit.far, 2);
  assert.ok(hit.nz < -0.99);
  assert.equal(HoldRays.strike(face, 0, 0, 0, 0, 0, 1, 1.5), null);
  assert.equal(HoldRays.march(flat, 0, 0, 1, 0, 0, 1, 1), null);
});
