"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Catalogs, BirchRules } = require("../assets/js/core.js");
const { ClimbRules, TreeSurface } = require("../assets/js/climbing.js");
const TreeGear = require("../assets/js/tree-gear.js");
const MP = require("../assets/js/multiplayer.js");

const flat = () => 5;
const trunk = (height, bend = 0.4) => ({ height, radius: (t) => 0.3 * (1 - t * 0.5), axis: (t) => ({ x: 20 + t * bend, y: 4.9 + t * height, z: 7 }) });
function climb(s, limit = 5000) {
  let time = 0, tired = 0, last = s.at(), jump = 0;
  while (!s.perched && limit--) {
    const rule = ClimbRules[s.at().kind];
    s.move(rule.speed / 60, 0); time += 1 / 60; tired += rule.stamina / 60;
    const at = s.at();
    jump = Math.max(jump, Math.hypot(at.x - last.x, at.z - last.z)); last = at;
  }
  return { time, tired, jump };
}

test("rope is made of grass or of reeds, the ladder needs rope", () => {
  assert.deepEqual(BirchRules.recipeOption("rope", { inv: { grassTuft: 4 } }).cost, { grassTuft: 4 });
  assert.deepEqual(BirchRules.recipeOption("rope", { inv: { reed: 3, grassTuft: 1 } }).cost, { reed: 3 });
  assert.equal(BirchRules.recipeOption("rope", { inv: { reed: 2, grassTuft: 3 } }).reason, "material");
  assert.ok(Catalogs.recipes.ladder.cost.rope > 0 && Catalogs.buildings.well.cost.rope > 0);
});

test("a ladder touches the trunk, its foot stands on the ground beside it", () => {
  const at = TreeGear.ladderAt(trunk(9), 0, flat);
  assert.equal(at.y, 5);
  assert.ok(at.x > 21 && at.ty > 9 && at.ty < 10.5);
  assert.ok(Math.hypot(at.x - at.tx, at.ty - at.y) <= TreeGear.LADDER);
  assert.ok(TreeGear.ladderAt(trunk(3), 1, flat).ty < 8, "not above a small tree");
  assert.equal(TreeGear.ladderAt(trunk(9), 0, (x) => x > 20.5 ? 2 : 5), null, "no hold on a drop");
});

test("ladder and rope make the climb quicker, easier and without jumps", () => {
  const t = trunk(11, 1.2), bare = new TreeSurface(t, 21.5, 7, flat);
  const rope = TreeGear.ropeAt(t, 0, bare.top + 1.35, flat), ladder = TreeGear.ladderAt(t, 0, flat);
  const plain = climb(bare);
  for (const gear of [{ ladder }, { rope }, { ladder, rope }]) {
    const s = new TreeSurface(t, 18, 9, flat).equip(gear), ride = climb(s);
    assert.ok(ride.time < plain.time * 0.8 && ride.tired < plain.tired * 0.8, Object.keys(gear).join());
    assert.ok(ride.jump < 0.15, Object.keys(gear) + " " + ride.jump);
    assert.ok(Math.abs(s.at().y - bare.at().y) < 0.06, "same crown");
    let end = null, n = 0;
    while (!end && n++ < 3000) end = s.move(-0.03, 0.02);
    assert.equal(end, "bottom");
    assert.ok(Math.abs(s.at().y - 5) < 0.2);
  }
});

test("a rope hangs clear of a trunk that leans towards it", () => {
  const t = { height: 8, radius: () => 0.2, axis: (k) => ({ x: 1 - k, y: k * 8, z: 0 }) };
  const at = TreeGear.ropeAt(t, 0, 7, () => 0);
  assert.ok(at.x < -0.05 && at.y < 0.3 && at.ty === 7, "under the lean, not a metre off on the other side");
  assert.ok(TreeGear.ropeAt(trunk(9), 0, 12, flat).x > 20.2, "on the chosen side of a straight trunk");
});

test("the book tells about changes, survives saving and lets the latest change win", () => {
  const seen = [], book = new TreeGear.GearBook((id, e) => seen.push(id + (e.at ? "+" : "-")));
  const at = TreeGear.ladderAt(trunk(9), 0, flat);
  book.set("r12", "ladder", at, 10);
  const early = JSON.parse(JSON.stringify(book.serialize()));
  const other = new TreeGear.GearBook();
  other.merge(early);
  assert.ok(Math.abs(other.get("r12", "ladder").ty - at.ty) < 0.001);
  other.set("r12", "ladder", null, 10);
  book.merge(other.serialize());
  assert.equal(book.on("r12"), null, "taken down by the other player");
  book.merge(early);
  assert.equal(book.on("r12"), null, "an old message does not bring it back");
  assert.deepEqual(seen, ["ladder:r12+", "ladder:r12-"]);
  book.merge([null, ["x"], ["r1", 7, 1], ["r1", 0, NaN], ["r1", 0, 5, 1, 2], "no"]);
  assert.equal(book.pieces().length, 0);
  assert.ok(MP.WORLD_KEYS.includes("treeGear"));
});
