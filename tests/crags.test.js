"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Crags = require("../assets/js/crags.js");

function hill(slope) { return (x, z) => 60 - z * slope; }
function world(slope, more) {
  return Object.assign({ size: 1200, ground: hill(slope), noise: () => 0.3, free: () => true, low: -1e9, count: 60, seed: 5 }, more);
}

test("every shape is made of blocks, some of them jutting out over others", () => {
  for (const shape of Crags.build()) {
    assert.ok(shape.blocks.length >= 6, shape.kind.id);
    for (const b of shape.blocks) assert.ok(b.hx > 0 && b.hy > 0 && b.hz > 0);
    if (shape.kind.id === "slabs" || shape.kind.id === "pillars") continue;
    const over = shape.solids.some((a) => shape.solids.some((b) => a.y0 > 0 && b.y1 <= a.y0 + 0.2 && b.y1 > a.y0 - 1 &&
      a.x0 < b.x1 - 0.5 && a.x1 > b.x0 + 0.5 && a.z1 > b.z1 + 0.5));
    assert.ok(over, shape.kind.id + " has an overhang");
  }
});

test("crags stand on slopes, look downhill and keep apart", () => {
  const list = Crags.plan(world(0.9));
  assert.ok(list.length > 20, "got " + list.length);
  for (const c of list) assert.ok(Math.cos(c.face) > 0.9, "faces down the slope");
  /* Nothing hangs in the air where the ground falls away behind. */
  const ridge = (x, z) => 60 - Math.abs(z) * 0.9;
  for (const c of Crags.plan(world(0.9, { ground: ridge }))) assert.ok(Math.abs(c.z) > 1, "no wall astride a sharp ridge");
  assert.deepEqual(Crags.plan(world(0.9)), list, "the same every time");
  assert.equal(Crags.plan(world(0.05)).length, 0, "none on flat land");
  assert.equal(Crags.plan(world(0.9, { free: () => false })).length, 0);
});

test("one is stopped by the face, stands on top and passes below an overhang", () => {
  const field = new Crags.CragField([{ x: 100, y: 0, z: 50, face: 1.1, size: 1.2, shape: 0 }]), c = field.crags[0];
  const box = field.shapes[0].solids.filter((b) => b.y0 < 1.2 && b.y1 > 1 && !field.shapes[0].solids.some((o) => o !== b && o.y1 > b.y0 && o.y0 < 1.8 && o.z1 > b.z1 && o.x0 < b.x1 && o.x1 > b.x0))[0];
  const inside = Crags.CragField.outOf(c, (box.x0 + box.x1) / 2, box.z1 - 0.1);
  const out = field.resolve(inside.x, inside.z, 0, 0.42, 1.8), p = Crags.CragField.into(c, out.x, out.z);
  assert.ok(p.z > box.z1 + 0.3 || p.x < box.x0 || p.x > box.x1, "pushed out in front");
  const top = field.topAt(inside.x, inside.z);
  assert.ok(top > 1);
  assert.equal(field.floorAt(inside.x, inside.z, top + 0.1), top);
  assert.deepEqual(field.resolve(inside.x, inside.z, top, 0.42, 1.8), { x: inside.x, z: inside.z });
  assert.equal(field.floorAt(200, 200, 50), null);
  assert.ok(field.sight(out.x, 1, out.z, inside.x - out.x, 0, inside.z - out.z, 6) < 6);
  assert.equal(field.giveWay([{ x: 100, z: 50 }], 1).length, 1);
  assert.equal(field.topAt(inside.x, inside.z), null, "gone");
});
