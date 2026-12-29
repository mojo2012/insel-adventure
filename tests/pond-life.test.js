"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js");
const Pond = require("../assets/js/pond-life.js");
const { Animals, AnimalAbilities } = /** @type {any} */ (globalThis).InselAdventure;
const net = Animals.settings("frog", AnimalAbilities.Netted), BACK_HOURS = Animals.settings("frog", AnimalAbilities.Hops).backHours;
const { Catalogs, CabinetStorage, GameState, ItemCatalog, StarterKit } = IA;

/* A straight river along z, 10 m wide, 0.8 m deep, its surface 5 m above the sea. */
const river = (flow = 0.001, level = 5) => ({
    levelAt: (x) => Math.abs(x) < 5 ? level : 0,
    depthAt: (x) => Math.abs(x) < 5 ? 0.8 * Math.min(1, (5 - Math.abs(x)) / 1.5) : 0,
    groundAt: (x) => Math.abs(x) < 5 ? level - 0.8 * Math.min(1, (5 - Math.abs(x)) / 1.5) : level + 0.2,
    flowAt: () => flow
});
const colonies = (world) => {
    const out = [];
    for (let cz = 0; cz < 20; cz++) {
        for (const cx of [-1, 0]) {
            const c = Pond.colony(world, cx, cz); if (c) {
                out.push({ c, cx, cz });
            }
        }
    }
    return out;
};
const seeded = (seed) => IA.SeededRandom.source(seed);

test("water lilies need calm, shallow fresh water near the bank", () => {
    const good = { level: 5, depth: 0.8, flow: 0.002, shore: 2 };
    assert.ok(Pond.lilySite(good) > 0.9);
    assert.equal(Pond.lilySite({ ...good, flow: 0.05 }), 0, "rapids");
    assert.equal(Pond.lilySite({ ...good, level: 0 }), 0, "sea and river mouth");
    assert.equal(Pond.lilySite({ ...good, depth: 3 }), 0, "deep");
    assert.equal(Pond.lilySite({ ...good, depth: 0.1 }), 0, "too shallow");
    assert.equal(Pond.lilySite({ ...good, shore: 9 }), 0, "middle of a lake");
    assert.equal(Pond.lilySite({ ...good, blocked: true }), 0, "rocks and bridges");
});

test("colonies grow in slow rivers only, always in the same place, leaves afloat", () => {
    const world = river(), found = colonies(world);
    assert.ok(found.length > 8, "colonies " + found.length);
    assert.equal(colonies(river(0.05)).length, 0);
    assert.equal(colonies(river(0.001, 0.1)).length, 0);
    assert.deepEqual(Pond.colony(world, found[0].cx, found[0].cz), found[0].c);
    found.forEach(({ c }) => c.pads.forEach((p) => {
        assert.ok(world.depthAt(p.x) >= 0.22);
        assert.ok(Math.abs(p.y - 5) < 0.01);
    }));
    assert.ok(found.some(({ c }) => c.pads.some((p) => p.flower)));
});

function frogs(world, seed) {
    const pond = new Pond.Pond(world, seeded(seed));
    for (let cz = 0; cz < 6; cz++) {
        for (const cx of [-1, 0]) {
            pond.cell(cx, cz);
        }
    }
    pond.gather(0, 70, 200);
    return pond;
}

test("frogs hop about and stay on leaves, bank or water surface", () => {
    const world = river(), pond = frogs(world, 3);
    assert.ok(pond.frogs.length > 2);
    let hops = 0, swims = 0;
    pond.frogs.forEach((f) => {
        const x = f.x, z = f.z;
        for (let i = 0; i < 60 * 120; i++) {
            f.update(1 / 60, null);
            assert.ok(Number.isFinite(f.x + f.y + f.z + f.stretch));
            if (f.hop) {
                hops++;
            } else if (f.mode === "swim") {
                swims++;
            }
            assert.ok(f.y > 4.8 && f.y < 6, "height " + f.y);
        }
        assert.ok(Math.hypot(f.x - x, f.z - z) < 25, "stays at home");
    });
    assert.ok(hops > 100 && swims > 0);
});

test("a runner drives frogs off, someone crouching gets close", () => {
    const run = Pond.Frog.alarmAt({ speed: 6, noise: 1 }), walk = Pond.Frog.alarmAt({ speed: 2.5, noise: 1 }), sneak = Pond.Frog.alarmAt({ speed: 1, noise: 0.35 });
    assert.ok(run > 4 && run > walk);
    assert.ok(walk > net.reach, "walking up wakes it before the net reaches");
    assert.ok(sneak < net.reach * 0.6);
    const pond = frogs(river(), 5), frog = pond.frogs[0];
    let splash = false;
    for (let i = 0; i < 60 * 8 && !frog.hidden; i++) {
        splash = frog.update(1 / 60, { x: frog.x + 1, z: frog.z, speed: 5, noise: 1 }) === "splash" || splash;
    }
    assert.ok(frog.hidden, "dives");
    for (let i = 0; i < 60 * 20; i++) {
        frog.update(1 / 60, null);
    }
    assert.ok(!frog.hidden, "comes up again");
});

test("the net catches the frog under it; it returns after a day and is saved", () => {
    const pond = frogs(river(), 7), frog = pond.frogs[0], before = pond.frogs.length;
    pond.now = 100;
    assert.equal(pond.net(frog.x + 3, frog.z + 40), null);
    assert.equal(pond.net(frog.x + 0.3, frog.z), frog);
    assert.equal(pond.gather(0, 70, 200).length, before - 1);
    const copy = frogs(river(), 7);
    copy.restore(JSON.parse(JSON.stringify(pond.serialize())), 101);
    assert.equal(copy.gather(0, 70, 200).length, before - 1);
    copy.restore("broken", 101);
    assert.equal(copy.gather(0, 70, 200).length, before);
    pond.now = 100 + BACK_HOURS;
    assert.equal(pond.gather(0, 70, 200).length, before);
});

test("net and frog belong to the game", () => {
    assert.equal(Catalogs.tools.net.label, "Kescher");
    assert.ok(Catalogs.toolOrder.includes("net"));
    for (const type of Object.keys(Catalogs.tools.net.cost)) {
        assert.ok(Catalogs.items[type], type);
    }
    assert.ok(CabinetStorage.ITEMS.includes("frog"));
    assert.ok(ItemCatalog.HIDDEN_UNTIL_FOUND.includes("frog"));
    const state = GameState.create({ x: 0, z: 0 }, 0);
    assert.equal(state.tools.net, true);
    assert.equal(state.inv.frog, 0);
    state.tools.net = false;
    assert.equal(StarterKit.migrateTool(state, "net", false), true);
    assert.equal(state.tools.net, true);
});
