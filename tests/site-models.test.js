"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { SolidBoxes } = require("../assets/js/interiors.js");
require("../assets/js/site-models.js");
const { temple, TEMPLE_TOP } = globalThis.InselAdventure.SiteModels;

/* The temple builder with a recording kit: every drawn block and every
   solid box, in the frame of the place. */
function buildTemple() {
  const blocks = [], boxes = new SolidBoxes();
  let seed = 1234567;
  const kit = {
    r: () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; },
    block: (x, y, z, hx, hy, hz, rot, bevel, o) => blocks.push({ x, y, z, hx, hy, hz, rot: rot || 0, o: o || {} }),
    relief: () => {}, shrub: () => {}, vine: () => {}, pot: () => {}
  };
  const site = {
    kit,
    ground: () => 0,
    solid: (x, z, hx, hz, rot, y0, y1, y2) => boxes.add({ x, z, hx, hz, rot, y0, y1, y2 }),
    gate: (x, z, y, draw) => draw(kit)
  };
  temple(site);
  return { blocks, boxes };
}

/* Is a point inside a drawn block? Tilt and bevel are small enough to ignore. */
function drawn(blocks, x, y, z) {
  return blocks.some((b) => {
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot);
    return Math.abs(dx * c - dz * s) <= b.hx && Math.abs(dx * s + dz * c) <= b.hz && Math.abs(y - b.y) <= b.hy;
  });
}

test("the sun temple is a filled pyramid, not a hollow shell", () => {
  const { blocks, boxes } = buildTemple();
  const TIERS = 5, TIER = TEMPLE_TOP / TIERS, BASE = 16, BACK = 2;
  for (let i = 0; i < TIERS; i++) {
    const half = BASE - i * BACK, y = i * TIER + TIER / 2;
    for (let x = -half + 1.2; x <= half - 1.2; x += 2.4)
      for (let z = -half + 1.2; z <= half - 1.2; z += 2.4) {
        assert.ok(drawn(blocks, x, y, z),
          "hollow inside tier " + i + " at " + x.toFixed(1) + "/" + y.toFixed(1) + "/" + z.toFixed(1));
        assert.equal(boxes.open(x, y, z, 0), false,
          "no collision inside tier " + i + " at " + x.toFixed(1) + "/" + z.toFixed(1));
      }
    // The terrace on top of the tier is ground to stand on, at the drawn height.
    assert.equal(boxes.floorAt(half - 1, 0, i * TIER + TIER), i * TIER + TIER);
  }
  // Under the foot of the stairs, in front of the lowest tier, is fill too.
  for (const [x, y, z] of [[0, 0.8, 16.6], [1.8, 0.4, 17.4], [-1.8, 0.2, 17.8]])
    assert.ok(drawn(blocks, x, y, z), "hollow under the stairs at " + x + "/" + y + "/" + z);
});
