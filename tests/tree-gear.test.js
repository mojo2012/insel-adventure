"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { aVineRock } = require("./a-vine-rock.js");
const { Catalogs, BirchRules } = require("../assets/js/core.js");
require("../assets/js/terrain-model.js");
const { ClimbRules, TreeSurface, SlopeSurface } = require("../assets/js/climbing.js");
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

/* A face of the land: flat, 76 degrees steep for a height, flat again. */
const land = (high) => (x) => 5 + Math.min(high, Math.max(0, x) * 4);
function onSlope(high) {
  const world = { ground: land(high) }, book = new TreeGear.GearBook();
  const wallAt = (at) => new SlopeSurface(world, at.tx + 0.1, at.tz);
  return { world, book, wallAt, find: (x, y) => TreeGear.LadderWay.find(book.pieces(), wallAt, x, y, 0) };
}
test("a ladder on a rock face leads over the edge and down again, without slipping", () => {
  const { world, book, wallAt, find } = onSlope(4.8), wall = SlopeSurface.find(world, -0.5, 0, 1, 0, false);
  const at = TreeGear.ladderOnRock(wall, world.ground, null);
  assert.ok(at.ty > 7.5 && at.x < 0.5 && Math.abs(at.a) > 3);
  for (let k = 0.2; k < 1; k += 0.1) {
    assert.ok(at.y + (at.ty - at.y) * k > world.ground(at.x + (at.tx - at.x) * k) - 0.35, "outside the rock at " + k);
  }
  book.set("w1", "ladder", at, 1);
  const up = find(-0.4, 5);
  assert.ok(up && !up.down && up.surface.leadsUp && up.surface.at().safe);
  let end = null, n = 0;
  while (!end && n++ < 1000) end = up.surface.move(0.04);
  assert.equal(end, "top");
  const edge = up.surface.exit("top");
  assert.ok(Math.abs(edge.y - 9.8) < 0.3);
  const back = find(edge.x, edge.y);
  assert.ok(back && back.down, "found again from above");
  end = null; n = 0;
  while (!end && n++ < 1000) end = back.surface.move(-0.04);
  assert.equal(end, "bottom");
  assert.ok(wallAt(at).atTop);
});

test("on a high face ladders stand on one another", () => {
  const { world, book, find } = onSlope(13), wall = SlopeSurface.find(world, -0.5, 0, 1, 0, false);
  book.set("w1", "ladder", TreeGear.ladderOnRock(wall, world.ground, null), 1);
  let way = find(-0.4, 5).surface, count = 1;
  while (!way.leadsUp && count < 8) {
    for (let i = 0; i < 800; i++) assert.equal(way.move(0.04), null, "never past the end of the ladder");
    assert.ok(way.perched);
    book.set("w" + ++count, "ladder", TreeGear.ladderOnRock(way.wall, world.ground, way.last), 1);
    way = find(-0.4, 5).surface;
  }
  assert.ok(count >= 3 && count <= 4, count + " ladders");
  let end = null, n = 0, last = way.at(), jump = 0;
  while (!end && n++ < 2000) { end = way.move(0.04); jump = Math.max(jump, Math.abs(way.at().x - last.x)); last = way.at(); }
  assert.equal(end, "top");
  assert.ok(jump < 0.15, "no jump between ladders: " + jump);
});

test("ladders reach the edge whatever the height of the face", () => {
  const VineRocks = require("../assets/js/vine-rocks.js"), { TowerSurface } = VineRocks;
  for (let high = 4.8; high < 14; high += 0.37) {
    const { world, book, find } = onSlope(high), wall = SlopeSurface.find(world, -0.5, 0, 1, 0, false);
    let below = null, way = null;
    for (let i = 0; i < 6 && !(way && way.leadsUp); i++) {
      const at = TreeGear.ladderOnRock(way ? way.wall : wall, world.ground, below);
      assert.ok(at, "face of " + high + ", ladder " + i);
      book.set("w" + i, "ladder", at, 1); below = at; way = find(-0.4, 5).surface;
    }
    assert.ok(way.leadsUp, "face of " + high);
    assert.ok(Math.abs(way.exit("top").y - 5 - high) < 0.4);
    const rock = aVineRock(VineRocks, { x: 0, z: 0, y: 5, vine: 0 }, 5 + high);
    let tower = new TowerSurface(rock, 1, 0, flat), last = null;
    for (let i = 0; i < 6 && !(last && tower.atTop); i++) {
      last = TreeGear.ladderOnRock(tower, flat, last);
      assert.ok(last, "tower of " + rock.h + ", ladder " + i);
      tower = new TowerSurface(rock, Math.atan2(last.tz, last.tx), last.ty - 5.9, flat);
    }
    assert.ok(tower.atTop);
  }
});

test("a ladder stands off an upright tower and touches it above", () => {
  const VineRocks = require("../assets/js/vine-rocks.js"), { TowerSurface } = VineRocks;
  const rock = aVineRock(VineRocks, { x: 0, z: 0, y: 5, vine: 0 }, 12);
  for (const a of [0, 1.5, 3, 4.4]) {
    const at = TreeGear.ladderOnRock(new TowerSurface(rock, a, 0, flat), flat, null);
    assert.ok(at, "holds at " + a);
    assert.ok(Math.hypot(at.x, at.z) > Math.hypot(at.tx, at.tz), "foot outside");
    for (let k = 0.2; k <= 1; k += 0.1) {
      const x = at.x + (at.tx - at.x) * k, z = at.z + (at.tz - at.z) * k, y = at.y + (at.ty - at.y) * k;
      assert.ok(Math.hypot(x, z) > rock.radiusAt(Math.atan2(z, x), y - 5) - 0.25, "outside the rock");
    }
  }
});
