"use strict";
/* Campfire and well: things of entities/ that warm, cook and give water. */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const { Entities, EntityWorld, Abilities } = asset("js/core.js");
const WorldEdits = asset("js/world-edits.js");
const { Fire, WaterSource, Heap } = Abilities;

/** A world without pictures; lit: what the fires were told, night: is it dark. */
function camp() {
    const S = { px: 0, pz: 0 }, sky = { dark: false }, lit = /** @type {any[]} */ ([]), solid = /** @type {any[]} */ ([]), leaning = /** @type {any[]} */ ([]);
    const world = new EntityWorld({
        S, shape: (/** @type {any} */ e) => {
            e.group = { scale: { x: 1, y: 1, z: 1 } }; e.body = e.kind === "well" ? { radius: 1.6 } : null;
        }, show() {}, hide() {},
        lean: (/** @type {any} */ e, /** @type {number} */ sunk) => leaning.push([e.kind, sunk]),
        collisionGrid: { add: (/** @type {number} */ _x, /** @type {number} */ _z, /** @type {number} */ r) => solid.push(r), remove() {} },
        air: () => ({ wind: 0, rain: 0, dark: sky.dark }),
        kindle: (/** @type {any} */ _e, /** @type {number} */ seed) => ({ lamp: { intensity: 0 }, flames: { group: { visible: true }, update: (/** @type {number} */ _dt, /** @type {any} */ air) => {
            lit.push([seed, air.distance]); return 1;
        } } })
    });
    return { world, S, sky, lit, solid, leaning };
}

test("a fire is brighter at night and out of sight it is not drawn", () => {
    const { world, S, sky, lit, solid, leaning } = camp(), fire = world.place("fire", { x: 3, z: 4 }), own = fire.get(Fire);
    assert.deepEqual([solid, leaning], [[1.25], [["fire", fire.get(Heap).settings.sunk]]]);
    world.update(0.1);
    assert.equal(own.lamp.intensity, own.settings.light.day);
    assert.equal(lit[0][1], 5);
    sky.dark = true; world.update(0.1);
    assert.equal(own.lamp.intensity, own.settings.light.night);
    S.px = 1000; world.update(0.1);
    assert.deepEqual([own.lamp.intensity, own.flames.group.visible, lit.length], [0, false, 2]);
});

test("two fires do not flicker in step, the same one always burns alike", () => {
    const { world, lit } = camp();
    world.place("fire", { x: 3, z: 4 }); world.place("fire", { x: 8, z: 4 });
    world.update(0.1); world.update(0.1);
    assert.notEqual(lit[0][0], lit[1][0]);
    assert.equal(lit[0][0], lit[2][0]);
});

test("one cooks at the nearest fire in reach and is warm a little farther away", () => {
    const { world, S } = camp(), near = world.place("fire", { x: 3, z: 0 });
    world.place("fire", { x: -4, z: 0 });
    assert.equal(Fire.near(world), near);
    S.px = 9;
    assert.deepEqual([Fire.near(world), Fire.warms(world)], [null, true]);
    S.px = 13;
    assert.equal(Fire.warms(world), false);
});

test("one drinks at a well in reach, and it has its own words", () => {
    const { world, S } = camp(), well = world.place("well", { x: 3, z: 0, rot: 1 });
    assert.equal(WaterSource.near(world), well);
    assert.ok(well.get(WaterSource).says("drunk").length > 5);
    S.px = -1;
    assert.equal(WaterSource.near(world), null);
});

test("fires of old saves have no turn, and changes from outside can still move them", () => {
    const Campfire = Entities.get("fire");
    assert.deepEqual(EntityWorld.read(Campfire, [1, 2]), { x: 1, z: 2, rot: 0, y: undefined, saved: [] });
    const world = { from: { x: 0, z: 0 }, depth: () => 0, ground: () => 2, floor: () => 3, trees: () => [] };
    const { data } = WorldEdits.apply({ inv: {}, tools: {}, fires: [[1, 2]] }, [{ do: "move", id: "fire:1:2", x: 5, z: 6 }], world);
    assert.deepEqual(data.fires, [[5, 6, 0]], "on the ground, not on a floor");
});
