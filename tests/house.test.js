"use strict";
/* Hut and house of old saves: one goes in, sleeps there and stands on the roof (House). */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const { Entities, EntityWorld, Abilities, SleepRules, Catalogs } = asset("js/core.js");
const WorldEdits = asset("js/world-edits.js");
const { House, Placement } = Abilities;

/** A slope that rises towards +x, without pictures. */
function village() {
    const S = { px: 100, py: 0, pz: 100 }, material = { clone: () => ({ opacity: 1 }) };
    const world = new EntityWorld({
        S, groundH: (/** @type {number} */ x) => 5 + x * 0.1, show() {}, hide() {}, lean() {}, collisionGrid: { add() {} }, kindle: () => ({}),
        shape: (/** @type {any} */ e) => {
            const parts = /** @type {any} */ ({ ramp: { rotation: {}, scale: {} }, roof: { traverse: (/** @type {any} */ see) => see({ isMesh: true, material }) } });
            e.stood = e.stands(); e.group = {}; e.part = (/** @type {string} */ name) => parts[name];
        }
    });
    return { world, S };
}

test("the floor is above the highest ground and the foot reaches down to the lowest", () => {
    const { world } = village(), hut = world.place("hut", { x: 0, z: 0 }), house = hut.get(House);
    assert.ok(Math.abs(house.floorY - (5 + 0.43 + 0.12)) < 1e-9);
    assert.ok(Math.abs(hut.stood.foot - (0.86 + 0.12)) < 1e-9);
    assert.equal(world.place("fire", { x: 50, z: 0 }).stands(), undefined);
});

test("one gets in through the door only, and stands on the floor or on the roof", () => {
    const { world, S } = village(), hut = world.place("hut", { x: 0, z: 0 }), house = hut.get(House);
    S.py = house.floorY;
    assert.deepEqual(House.pushOut(world, 0, 3.7), { x: 0, z: 3.7 }, "the doorway");
    assert.ok(Math.abs(House.pushOut(world, 3, 3.6).z - (3.7 - 0.52)) < 1e-9, "the wall beside it");
    assert.ok(Math.abs(House.pushOut(world, -4.4, 0).x - (-4.3 - 0.52)) < 1e-9);
    assert.equal(House.groundAt(world, 0, 0, house.floorY), house.floorY);
    assert.ok(House.groundAt(world, 0, 0, house.floorY + 7) > house.floorY + 5, "the ridge");
    assert.equal(House.groundAt(world, 8, 0, 20), -Infinity);
    S.py = house.floorY + 6;
    assert.deepEqual(House.pushOut(world, 3, 3.6), { x: 3, z: 3.6 }, "no walls on the roof");
});

test("the roof fades while one is inside, only of this house", () => {
    const { world, S } = village(), hut = world.place("hut", { x: 0, z: 0 }).get(House), other = world.place("house", { x: 40, z: 0 }).get(House);
    world.update(0.1);
    assert.deepEqual([hut.fade, House.around(world), House.near(world)], [1, null, null]);
    Object.assign(S, { px: 0, pz: 0, py: hut.floorY });
    for (let i = 0; i < 40; i++) {
        world.update(0.1);
    }
    assert.equal(House.around(world), hut);
    assert.ok(hut.roofs[0].opacity < 0.2 && !hut.roofs[0].depthWrite && other.fade === 1);
    Object.assign(S, { px: 0, pz: 5.5 });
    assert.deepEqual([House.around(world), House.near(world)], [null, hut]);
});

test("old saves keep hut and house in one list", () => {
    const old = { huts: [[1, 2, 0.5, "hut"], [30, 4, 1, "house"], [9, 9, 0]] };
    EntityWorld.upgrade(old); EntityWorld.upgrade(old);
    assert.deepEqual(old, { huts: [[1, 2, 0.5, "hut"], [9, 9, 0]], houses: [[30, 4, 1]] });
    assert.deepEqual(EntityWorld.read(Entities.get("hut"), old.huts[0]), { x: 1, z: 2, rot: 0.5, y: undefined, saved: [] });
});

test("nobody builds them any more, but they can be moved and slept in", () => {
    assert.ok(!Catalogs.buildOrder.includes("hut") && !Catalogs.buildOrder.includes("house") && Catalogs.buildings.hut.buildTime);
    assert.throws(() => WorldEdits.apply({ huts: [] }, [{ do: "build", kind: "hut", x: 1, z: 1 }], {}), /Cannot build/);
    assert.deepEqual(Entities.settings("house", Placement).area, [5.8, 4.9]);
    const night = () => ({ day: 3, hour: 20, hunger: 60, thirst: 60, stamina: 10, health: 40, announced: {} });
    const /** @type {any} */ hut = night(), /** @type {any} */ house = night(), plan = SleepRules.plans(hut)[4];
    SleepRules.apply(hut, plan, "hut", { sheltered: true }); SleepRules.apply(house, plan, "house", { sheltered: true });
    assert.ok(house.health > hut.health && hut.health > 40);
});
