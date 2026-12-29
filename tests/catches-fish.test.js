"use strict";
/* The fish trap in the world: laying, emptying, repairing and taking it along (CatchesFish). */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const { Entities, EntityWorld, Abilities, FishTrapRules, Catalogs } = asset("js/core.js");
const MP = asset("js/multiplayer.js");
const { CatchesFish } = Abilities, words = Catalogs.things.fishTrap;

/** Water one metre deep everywhere, without pictures. */
function shallows() {
    const S = { px: 0, pz: 0, face: 0, playTime: 0, mode: "playing", totals: { food: 0, sea: 0 }, inv: /** @type {any} */ ({ fishTrap: 2, reed: 2, branch: 1 }) };
    const clock = { now: 100 }, said = /** @type {string[]} */ ([]), water = { depth: 1 };
    const world = new EntityWorld({
        S, sfx: new Proxy({}, { get: () => () => {} }), ICONS: {}, toast: (/** @type {string} */ text) => said.push(text), refreshHUD() {}, bumpChip() {}, saveGame() {}, recordDiscovery() {},
        absHours: () => clock.now, controlHeading: () => 0, waterDepthAt: () => water.depth, waterLevelAt: () => 0, groundH: () => -1, fishSeen: () => 0,
        canAfford: (/** @type {any} */ cost) => Object.keys(cost).every((key) => S.inv[key] >= cost[key]),
        payCost: (/** @type {any} */ cost) => Object.keys(cost).forEach((key) => {
            S.inv[key] -= cost[key];
        }),
        shape: (/** @type {any} */ e) => {
            const parts = /** @type {any} */ ({});
            e.group = {}; e.part = (/** @type {string} */ name) => parts[name] = parts[name] || { visible: true, scale: {}, position: {}, rotation: {} };
        }, show() {}, hide() {}
    });
    return { world, S, clock, said, water };
}

test("a trap is laid in front of the player, not into deep water and not beside another", () => {
    const { world, S, said, water } = shallows();
    water.depth = 3;
    CatchesFish.lay(world, "fishTrap");
    assert.deepEqual([said.pop(), CatchesFish.offer(world)], [words.notHere, null]);
    water.depth = 1;
    assert.equal(CatchesFish.offer(world).prompt, words.layPromptSea);
    CatchesFish.lay(world, CatchesFish.thingOf("fishTrap"));
    assert.deepEqual([said.pop(), S.inv.fishTrap, world.list[0].z], [words.laidSea, 1, 2.4]);
    CatchesFish.lay(world, "fishTrap");
    assert.deepEqual([said.pop(), S.inv.fishTrap], [words.tooClose, 1]);
    assert.equal(CatchesFish.near(world), world.list[0]);
    S.pz = -10;
    assert.equal(CatchesFish.near(world), null);
});

test("it fills by itself, shows what is inside and is emptied into the inventory", () => {
    const { world, S, clock } = shallows();
    CatchesFish.lay(world, "fishTrap");
    const trap = world.list[0], catches = trap.get(CatchesFish);
    assert.equal(trap.part("catch1").visible, false);
    clock.now += 48;
    world.update(0.6);
    assert.deepEqual([catches.total, trap.part("catch4").visible], [FishTrapRules.MAX_CATCH, true]);
    catches.empty();
    assert.deepEqual([S.inv.fish + S.inv.crab, S.totals.sea, S.totals.food, catches.total], [4, 4, 4, 0]);
});

test("a worn one is repaired, or only branches are left of it", () => {
    const { world, S, clock, said } = shallows();
    CatchesFish.lay(world, "fishTrap");
    const trap = world.list[0], catches = trap.get(CatchesFish);
    assert.equal(trap.actions()[0].enabled, false, "still good");
    clock.now += 24 * 9;
    assert.equal(CatchesFish.near(world), trap);
    assert.deepEqual([catches.broken, catches.prompt()], [true, words.wornPrompt]);
    trap.actions()[0].run();
    assert.deepEqual([catches.broken, S.inv.reed, S.inv.branch], [false, 0, 0]);
    clock.now += 24 * 9;
    catches.pack();
    assert.deepEqual([S.inv.branch, S.inv.fishTrap, world.list.length], [2, 1, 0]);
    assert.ok(String(said.pop()).startsWith(words.packedWorn));
});

test("old saves with all numbers in one row still load, and nothing changes twice", () => {
    const old = { fishTraps: [[1, 2, 0.5, 1, 2.5, 1, 1, 4, 90, 0.2, 3], [5, 5, 0, [1, 0, 2, 0, 6, 90, 0, 0]], ["x"], null] }, Trap = Entities.get("fishTrap");
    EntityWorld.upgrade(old); EntityWorld.upgrade(old);
    const at = EntityWorld.read(Trap, old.fishTraps[0]), { world } = shallows();
    assert.equal(at.y, undefined, "in the water, not on a floor");
    const trap = world.place("fishTrap", at), { state } = trap.get(CatchesFish);
    assert.deepEqual([trap.rot, state.habitat, state.quality, state.fish, state.crab, state.durability, state.lastHour], [0.5, "sea", 2.5, 1, 1, 4, 90]);
    assert.equal(EntityWorld.read(Trap, old.fishTraps[2]), null);
    assert.equal(world.save().fishTraps[0].length, 4);
});

test("in multiplayer everyone has their own traps", () => {
    assert.ok(!MP.WORLD_KEYS.includes("fishTraps") && MP.WORLD_KEYS.includes("chests"));
});
