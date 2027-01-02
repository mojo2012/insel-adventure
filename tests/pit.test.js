"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { PitRules, Abilities, Entities, EntityWorld } = /** @type {any} */ (require("../assets/js/core.js"));
["player-animation.js"].forEach((file) => require("../assets/js/" + file));
const { PlayerAnimation } = /** @type {any} */ (globalThis).InselAdventure;
const { Growth, Hollow, Seep, WaterSource } = Abilities, Hole = Entities.get("hole");

/** Pits without pictures. */
function ground() {
    const clock = { now: 100 }, S = { px: 0, pz: 0 }, /** @type {any} */ work = { thrown: 0, at: [], sink: [] };
    const digging = { at: (/** @type {number} */ time) => {
        work.at.push(time); return time > 3.4;
    }, sink: (/** @type {number} */ from, /** @type {number} */ time) => {
        work.sink.push([from, time]); return time > 0.3;
    } };
    const group = () => ({ position: { x: 0, y: 5, z: 0 }, scale: { setScalar() {} }, userData: { heightAt: () => -0.5, digging }, add() {}, remove() {}, geometry: { dispose() {} }, material: { dispose() {} } });
    const world = new EntityWorld({
        S, absHours: () => clock.now, collisionGrid: { remove() {} },
        pits: { depthScale: (/** @type {any} */ hollow) => hollow.depth, thrown() {
            work.thrown++;
        }, reachesSea: () => false, hollow: group, dropModel() {}, pool: group, shoot: group, plant: group, trunk: () => ({}), hanging: () => null, showFruit() {}, forget() {}, updatePitCutouts() {} },
        shape: (/** @type {any} */ e) => {
            e.group = group();
        }, show() {}, hide() {}
    });
    /** @param {any[]} line of a save game */
    const read = (line) => world.place("hole", EntityWorld.read(Hole, line));
    return { world, clock, S, read, work };
}
const spade = { shovel: true, stamina: 100 };

function inv(values) {
    return Object.assign({ apple: 0, berry: 0, coconut: 0 }, values);
}
function site(values) {
    return Object.assign({
        height: 10, moisture: 0, slope: 0.1,
        freshDistance: 200, shoreDistance: 300, depth: 2
    }, values);
}

test("menu fruit options carry counts and disabled reasons", () => {
    const options = PitRules.fruitOptions(
        inv({ apple: 2, coconut: 1 }), false);
    const byType = Object.fromEntries(options.map((o) => [o.type, o]));
    assert.deepStrictEqual(
        [byType.apple.enabled, byType.apple.count, byType.apple.reason],
        [true, 2, null]);
    assert.deepStrictEqual(
        [byType.berry.enabled, byType.berry.reason], [false, "none"]);
    // Coconut inland: carried, but a palm only grows in the beach band.
    assert.deepStrictEqual(
        [byType.coconut.enabled, byType.coconut.reason],
        [false, "palmHabitat"]);
    const beach = PitRules.fruitOptions(inv({ coconut: 1 }), true);
    assert.strictEqual(beach.find((o) => o.type === "coconut").enabled, true);
});

test("planting consumes exactly one fruit, failures consume nothing", () => {
    const carried = inv({ apple: 2, berry: 1, coconut: 1 });
    assert.deepStrictEqual(PitRules.plant(carried, "apple", false),
        { ok: true, reason: null });
    assert.strictEqual(carried.apple, 1);
    assert.strictEqual(PitRules.plant(carried, "berry", false).ok, true);
    assert.strictEqual(carried.berry, 0);
    // No berries left, coconut inland, unknown fruit: nothing consumed.
    assert.strictEqual(PitRules.plant(carried, "berry", false).reason, "none");
    assert.strictEqual(
        PitRules.plant(carried, "coconut", false).reason, "palmHabitat");
    assert.strictEqual(PitRules.plant(carried, "stone", true).reason, "unknown");
    assert.deepStrictEqual(carried, { apple: 1, berry: 0, coconut: 1 });
    // On the beach the coconut plants and is consumed.
    assert.strictEqual(PitRules.plant(carried, "coconut", true).ok, true);
    assert.strictEqual(carried.coconut, 0);
});

test("growth timing keeps the apple schedule and orders the fruits", () => {
    const apple = PitRules.fruitInfo("apple");
    assert.deepStrictEqual(
        [apple.matureDays, apple.harvest, apple.regrowHours], [4, 3, 24]);
    assert.ok(PitRules.fruitInfo("berry").matureDays < apple.matureDays);
    assert.ok(PitRules.fruitInfo("coconut").matureDays > apple.matureDays);
    assert.strictEqual(PitRules.fruitInfo("stone"), null);
});

test("groundwater chance follows terrain, moisture and freshwater distance", () => {
    const good = PitRules.waterChance(site({
        height: 5, moisture: 0.3, freshDistance: 25, slope: 0.1
    }));
    const meadow = PitRules.waterChance(site({
        height: 10, moisture: 0.2, freshDistance: 80, slope: 0.1
    }));
    const poor = PitRules.waterChance(site({
        height: 80, moisture: -0.5, freshDistance: 300, slope: 0.5
    }));
    assert.ok(good > 0.55, `good site chance ${good}`);
    assert.ok(meadow > poor && meadow < good, `meadow chance ${meadow}`);
    assert.ok(poor <= 0.05, `poor site chance ${poor}`);
    // Deeper helps, steeper and drier hurt, near fresh water helps.
    const base = site({ height: 12, moisture: 0.1, freshDistance: 90 });
    assert.ok(PitRules.waterChance({ ...base, depth: 3 }) >
            PitRules.waterChance({ ...base, depth: 2 }));
    assert.ok(PitRules.waterChance({ ...base, slope: 0.6 }) <
            PitRules.waterChance(base));
    assert.ok(PitRules.waterChance({ ...base, moisture: -0.6 }) <
            PitRules.waterChance(base));
    assert.ok(PitRules.waterChance({ ...base, freshDistance: 15 }) >
            PitRules.waterChance(base));
    assert.ok(PitRules.waterChance({ ...base, height: 90 }) <
            PitRules.waterChance(base));
    // Always a real, never certain chance.
    for (const height of [0, 20, 60, 160]) {
        for (const moisture of [-1, 0, 1]) {
            for (const freshDistance of [0, 50, 500]) {
                const chance = PitRules.waterChance(
                    site({ height, moisture, freshDistance, depth: 3 }));
                assert.ok(chance >= 0.03 && chance <= 0.92, `chance ${chance}`);
            }
        }
    }
});

test("water outcome: fresh seep, salt at the beach, or dry deeper hole", () => {
    const good = site({ height: 5, moisture: 0.3, freshDistance: 25 });
    assert.strictEqual(PitRules.waterOutcome(good, 0), "fresh");
    assert.strictEqual(PitRules.waterOutcome(good, 0.99), "dry");
    const beach = site({
        height: 1.5, shoreDistance: 10, freshDistance: 400, moisture: 0
    });
    assert.strictEqual(PitRules.isSaltSite(beach), true);
    assert.strictEqual(PitRules.waterOutcome(beach, 0), "salt");
    // Low but far inland is not a salt site; high near the coast neither.
    assert.strictEqual(PitRules.isSaltSite(site({
        height: 1.5, shoreDistance: 200 })), false);
    assert.strictEqual(PitRules.isSaltSite(site({
        height: 12, shoreDistance: 10 })), false);
    const poor = site({ height: 90, moisture: -0.6, freshDistance: 400, slope: 0.6 });
    assert.strictEqual(PitRules.waterOutcome(poor, 0.5), "dry");
});

test("seep refills slowly and stays weaker than a well", () => {
    const { world, clock, S, read } = ground();
    const seep = read([2, 0, null, 0, null, 2, 0, 100, null]).get(Seep);
    assert.equal(seep.settings.holds, 3);
    clock.now = 103;
    assert.ok(Math.abs(seep.sips() - 1) < 1e-9);
    seep.take(1);
    assert.ok(Math.abs(seep.sips()) < 1e-9);
    clock.now = 1000;
    assert.equal(seep.sips(), 3);
    clock.now = 900;
    assert.equal(seep.sips(), 3);
    // One drinks from it, but it is no endless source like a well; a dry hole is none at all.
    assert.equal(seep.endless, false);
    assert.equal(WaterSource.near(world), seep.entity);
    world.remove(seep.entity);
    read([2, 0, null, 0]);
    assert.equal(WaterSource.near(world), null);
    S.px = 50;
    read([2, 9, null, 0, null, 2, 2, 900, null]);
    assert.equal(WaterSource.near(world), null);
});

test("old pits come back open, planted ones as apple trees, broken ones not at all", () => {
    const { read } = ground();
    const open = read([10, 20, null, 0]);
    assert.deepEqual([open.x, open.z, open.get(Hollow).open, open.get(Hollow).depth, open.get(Growth).fruit, open.get(Seep).sips()], [10, 20, true, 1, null, null]);
    const planted = read([30, 20, 100, 150]);
    assert.deepEqual([planted.get(Growth).plantedAt, planted.get(Growth).fruit, planted.get(Seep).sips(), planted.get(Hollow).open], [100, "apple", null, false]);
    for (const line of [null, ["x", 20], [10]]) {
        assert.equal(EntityWorld.read(Hole, line), null);
    }
});

test("a hole keeps its line in the save game", () => {
    const { world, read } = ground();
    const lines = [
        [12.5, -40, null, 0, null, 3, 1.5, 100, null],         // water
        [1, 2, 90, 0, "coconut", 2, null, 0, null],            // planted
        [30, -8, null, 0, null, 2, null, 0, 1],                // a patch
        [60, 60, null, 0, null, 3, null, 0, null],             // dry: it has to stay dry
        [80, 60, null, 0, null, 1, null, 0, null, 0.5]         // knows the side of its heap
    ];
    lines.forEach(read);
    assert.deepEqual(JSON.parse(JSON.stringify(world.save())).holes, lines);
});

test("nothing in a line of the save game is trusted", () => {
    const { read } = ground();
    const wild = read([1, 2, null, 0, "stone", 99, 50, -3]);
    assert.deepEqual([wild.get(Growth).fruit, wild.get(Hollow).depth, wild.get(Seep).sips()], [null, 3, 3]);
    const stray = read([20, 2, null, 0, "apple", 2, 3, 50, 1]);
    assert.deepEqual([stray.get(Hollow).filled, stray.get(Growth).fruit, stray.get(Seep).sips()], [true, null, null]);
    const both = read([40, 2, 100, 0, "apple", 1, null, 0, 1]);
    assert.deepEqual([both.get(Hollow).filled, both.get(Growth).fruit], [false, "apple"]);
});

test("filling in needs an open hole, the shovel and stamina; deeper costs more", () => {
    const { read } = ground();
    const fresh = read([0, 0, null, 0]).get(Hollow), deep = read([10, 0, null, 0, null, 3, 1.5, 100]).get(Hollow);
    assert.deepEqual([fresh.filling(spade).enabled, fresh.filling(spade).reason], [true, null]);
    assert.ok(deep.filling(spade).enabled && deep.filling(spade).stamina > fresh.filling(spade).stamina);
    assert.equal(fresh.filling({ shovel: false, stamina: 100 }).reason, "shovel");
    assert.equal(fresh.filling({ shovel: true, stamina: fresh.filling(spade).stamina - 1 }).reason, "stamina");
    // What is planted is safe, and a patch stays as it is.
    const planted = read([20, 0, 5, 0, "berry"]), patch = read([30, 0, null, 0, null, 1, null, 0, 1]);
    for (const e of [planted, patch]) {
        assert.equal(e.get(Hollow).filling(spade).reason, "planted");
        assert.equal(e.get(Hollow).fillIn(), false);
    }
    assert.equal(planted.get(Growth).fruit, "berry");
});

test("filling in leaves a patch without water, for good", () => {
    const { world, clock, read } = ground();
    const e = read([0, 0, null, 0, null, 2, 2, 100]), other = read([40, 0, 100, 0, "apple"]);
    assert.equal(e.get(Hollow).fillIn(), true);
    clock.now = 500;
    assert.deepEqual([e.get(Hollow).filled, e.get(Seep).sips(), e.get(Growth).fruit], [true, null, null]);
    assert.equal(world.with(Hollow).length, 2);
    assert.equal(other.get(Growth).fruit, "apple");
    assert.equal(world.save().holes[0][8], 1);
});

test("digging deeper stops at the last stage, and water that is struck stays", () => {
    const { read } = ground();
    const e = read([0, 0, null, 0]);
    e.get(Hollow).deepen();
    e.get(Seep).strike();
    for (let i = 0; i < 4; i++) {
        e.get(Hollow).deepen();
    }
    assert.deepEqual([e.get(Hollow).depth, e.get(Seep).sips()], [3, 2]);
});

test("a new hole takes three strokes, each throws earth once, and it opens without the digger too", () => {
    const { world, work } = ground(), { digHole } = PlayerAnimation.ACTIONS;
    const hollow = world.place("hole", { x: 0, z: 0, saved: [null, { side: 0 }] }).get(Hollow);
    hollow.rise(digHole.every);
    assert.equal(work.thrown, 1, "the first one at once");
    for (let i = 0; i < 80; i++) {
        hollow.update(0.05);
    }
    assert.equal(work.thrown, 3);
    assert.equal(digHole.beats.length, hollow.settings.strokes);
    assert.equal(hollow.digging, null, "finished");
    const calls = work.at.length;
    hollow.update(0.05);
    assert.equal(work.at.length, calls);
});

test("digging deeper lets the bottom sink from where it was", () => {
    const { world, work } = ground(), hollow = world.place("hole", { x: 0, z: 0, saved: [null, { side: 0 }] }).get(Hollow);
    hollow.deepen();
    assert.deepEqual(work.sink[0], [0.5, 0]);
    for (let i = 0; i < 10; i++) {
        hollow.update(0.05);
    }
    assert.equal(hollow.digging, null);
    assert.equal(work.thrown, 0);
});

test("planting covers the hole; it grows from a shoot to a plant that bears again and again", () => {
    const { clock, read } = ground();
    const e = read([0, 0, null, 0]), growth = e.get(Growth);
    assert.deepEqual([growth.stage, growth.age, growth.ripe], [null, -1, false]);
    growth.plant("berry");
    assert.deepEqual([e.get(Hollow).open, growth.stage, growth.ripe], [false, "shoot", false]);
    clock.now += growth.info.sproutDays * 24 + 1;
    e.emit("later");
    assert.deepEqual([growth.stage, growth.ripe], ["plant", false]);
    clock.now += growth.info.matureDays * 24;
    e.emit("later");
    assert.deepEqual([growth.ripe, growth.scale, !!growth.collider], [true, 1, true]);
    growth.harvested();
    assert.equal(growth.ripe, false);
    clock.now += growth.info.regrowHours;
    assert.equal(growth.ripe, true);
});

test("digging finds the patch it replaces, never an open or planted hole", () => {
    const { world, read } = ground();
    const patch = read([10, 20, null, 0, null, 1, null, 0, 1]);
    read([80, 80, null, 0, null, 1, null, 0, 1]);
    read([11, 21, 5, 0, "berry"]);
    read([9, 19, null, 0, null, 2]);
    assert.equal(Hollow.patchNear(world, 10.4, 20.2, 1.6), patch);
    world.remove(patch);
    assert.equal(Hollow.patchNear(world, 10, 20, 1.6), null);
    assert.equal(world.with(Hollow).length, 3);
});

test("digging is blocked by stumps, trunks, buildings and rocks, not by a brown patch", () => {
    const spot = { x: 0, z: 0 };
    // A stump whose footprint overlaps the pit mouth plus heap.
    assert.equal(PitRules.digBlock(spot, [{ kind: "stump", x: 1.6, z: 0, r: 0.6 }]), "stump");
    assert.equal(PitRules.digBlock(spot, [{ kind: "stump", x: 2.2, z: 0, r: 0.6 }]), null);
    // A giant stump blocks from further away than a birch stump.
    assert.equal(PitRules.digBlock(spot, [{ kind: "stump", x: 3.4, z: 0, r: 2.6 }]), "stump");
    assert.equal(PitRules.digBlock(spot, [{ kind: "stump", x: 1.5, z: 0, r: 0.18 }]), null);
    // Lying trunk capsule, deadwood included.
    assert.equal(PitRules.digBlock(spot, [{
        kind: "lying", x: 5, z: 0, r: 0.3, ax: 0.5, az: 3, bx: 0.5, bz: -3
    }]), "lying");
    // Building rectangle and rock.
    assert.equal(PitRules.digBlock(spot, [{
        kind: "building", x: 4, z: 0, rot: 0, hw: 3, hd: 2
    }]), "building");
    assert.equal(PitRules.digBlock(spot, [{ kind: "rock", x: 0, z: 1.8, r: 0.8 }]), "rock");
    assert.equal(PitRules.digBlock(spot, [{ kind: "tree", x: -1.3, z: 0, r: 0.3 }]), "tree");
    assert.equal(PitRules.digBlock(spot, [{ kind: "pit", x: 2.0, z: 0, r: 1.25 }]), "pit");
    // Re-digging right on a filled-in patch is allowed; beside it is not.
    const patch = { kind: "patch", x: 0.4, z: 0, r: 0.95, allow: 1.25 };
    assert.equal(PitRules.digBlock(spot, [patch]), null);
    assert.equal(PitRules.digBlock({ x: 1.8, z: 0 }, [patch]), "patch");
    assert.equal(PitRules.digBlock(spot, []), null);
});

test("save cleanup turns an overlapping open pit into the brown patch", () => {
    const app = require("./app-source.js").appSource;
    assert.match(app, /function cleanupOverlappingPits\(\)/);
    assert.match(app, /cleanupOverlappingPits\(\);/);
    assert.match(app, /if \(!hole\.get\(Hollow\)\.open\) \{\s*return;/);
    assert.match(app, /Hier ist ein Baumstumpf im Weg\./);
});

test("a pit that was levelled leaves no trace, and the others hear of it", () => {
    const { read, world } = ground(), hole = read([3, 4, null, null, 0, 2, 1, 100, null]), hollow = hole.get(Hollow);
    hollow.vanish();
    assert.strictEqual(hollow.model, null);
    assert.strictEqual(hollow.open, false);
    assert.strictEqual(hole.get(Seep).sips(), null, "its water is gone");
    assert.strictEqual(hole.entry()[8], 2);
    /* Another player still has the open pit. */
    const other = read([3, 4, null, null, 0, 1, null, null, null]);
    other.merge(EntityWorld.read(Hole, hole.entry()).saved);
    assert.strictEqual(other.get(Hollow).level, true);
    /* A planted one is safe. */
    const planted = read([9, 9, 90, null, "apple", 1, null, null, null]);
    planted.get(Hollow).vanish();
    assert.strictEqual(planted.get(Hollow).level, false);
    /* After a while nobody has to be told any more. */
    world.update(hollow.settings.trace + 1); world.update(hollow.settings.trace + 1);
    assert.deepStrictEqual(world.with(Hollow), [planted]);
});
