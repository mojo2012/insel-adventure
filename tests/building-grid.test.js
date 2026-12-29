"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const G = require("../assets/js/building-grid.js");
const { Pieces, PieceAbilities } = globalThis.InselAdventure, { PartPlan, Swings, Slopes } = PieceAbilities;
const { SolidBoxes } = require("../assets/js/interiors.js");

const flat = { ground: () => 10, water: () => 0, blocked: () => null };
function base(rot = 0.4) {
    return new G.Base(100, 50, 10.3, rot);
}
function put(b, type, l, i, k, extra) {
    const p = b.make(type, { l, i, k, ...extra });
    assert.equal(b.refusal(p, flat), null, type + " at " + [l, i, k, p.a]);
    return b.add(p);
}
const edge = (i, k, dir) => G.edgeOf(i, k, dir);
/** One cell with four walls, the one towards +z a doorway. */
function room(b, i = 0, k = 0, l = 0) {
    if (!l) {
        put(b, "foundation", 0, i, k);
    }
    for (let d = 0; d < 4; d++) {
        const e = edge(i, k, d); if (!b.edge(e.a, e.i, e.k, l)) {
            put(b, d ? "wall" : "doorway", l, e.i, e.k, { a: e.a });
        }
    }
}
function boxes(b) {
    const s = new SolidBoxes(); b.solids(flat.ground).forEach((x) => s.add(x)); return s;
}

test("foundations snap edge to edge on the grid of the first one", () => {
    const b = base();
    put(b, "foundation", 0, 0, 0);
    assert.equal(b.refusal(b.make("foundation", { l: 0, i: 2, k: 0 }), flat), "noBase");
    assert.equal(b.refusal(b.make("foundation", { l: 0, i: 0, k: 0 }), flat), "taken");
    put(b, "foundation", 0, 1, 0);
    const a = b.toWorld(0, 0), c = b.toWorld(G.CELL, 0);
    assert.ok(Math.abs(Math.hypot(a.x - c.x, a.z - c.z) - G.CELL) < 1e-9);
    const back = b.toLocal(c.x, c.z);
    assert.ok(Math.abs(back.x - G.CELL) < 1e-9 && Math.abs(back.z) < 1e-9);
});

test("the ground decides where a foundation can stand", () => {
    const b = base(0), p = b.make("foundation", { l: 0, i: 0, k: 0 });
    assert.equal(b.refusal(p, { ...flat, ground: () => 10.4 }), "hill");
    assert.equal(b.refusal(p, { ...flat, ground: (x) => 9 + (x - 100) * 0.8 }), "steep");
    assert.equal(b.refusal(p, { ...flat, ground: () => 7 }), "drop");
    assert.equal(b.refusal(p, { ...flat, ground: () => 8, water: () => 9.5 }), "deep");
    assert.equal(b.refusal(p, { ...flat, ground: () => 8.6, water: () => 9.5 }), null, "in the shallows on posts");
    assert.equal(b.refusal(p, { ...flat, blocked: () => "Baum" }), "Baum");
    assert.ok(Math.abs(G.firstHeight(0, 0, 0, flat) - 10.3) < 1e-9);
});

test("nothing hangs in the air", () => {
    const b = base();
    put(b, "foundation", 0, 0, 0);
    assert.equal(b.refusal(b.make("floor", { l: 1, i: 0, k: 0 }), flat), "noWall");
    assert.equal(b.refusal(b.make("wall", { l: 0, i: 3, k: 3, a: 0 }), flat), "noFloor");
    assert.equal(b.refusal(b.make("door", { l: 0, i: 0, k: 0, a: 0 }), flat), "noDoorway");
    room(new G.Base(0, 0, 10.3, 0));
    const e = edge(0, 0, 2);
    put(b, "halfwall", 0, e.i, e.k, { a: e.a });
    assert.equal(b.refusal(b.make("floor", { l: 1, i: 0, k: 0 }), flat), "noWall", "a half wall carries nothing");
});

test("a floor reaches one cell beyond what carries it, not two", () => {
    const b = base();
    put(b, "foundation", 0, 0, 0);
    const e = edge(0, 0, 3);
    put(b, "wall", 0, e.i, e.k, { a: e.a });
    put(b, "floor", 1, 0, 0);
    put(b, "floor", 1, 1, 0);
    assert.equal(b.refusal(b.make("floor", { l: 1, i: 2, k: 0 }), flat), "noWall");
});

test("what carries something names everything that rests on it", () => {
    const b = base();
    put(b, "foundation", 0, 0, 0);
    const e = edge(0, 0, 0);
    const frame = put(b, "doorway", 0, e.i, e.k, { a: e.a }), door = put(b, "door", 0, e.i, e.k, { a: e.a });
    const floor = put(b, "floor", 1, 0, 0), wall = put(b, "wall", 1, e.i, e.k, { a: e.a });
    assert.deepEqual(new Set(b.dependents(frame)), new Set([door, floor, wall]));
    assert.deepEqual(b.dependents(door), []);
    b.remove(door);
    const f = edge(0, 0, 2);
    put(b, "wall", 0, f.i, f.k, { a: f.a });
    assert.deepEqual(b.dependents(frame), [], "the other wall carries the floor alone");
});

test("stairs need an opening above and lead onto the next floor", () => {
    const b = base();
    room(b); put(b, "foundation", 0, 0, -1);
    b.remove(b.edge(0, 0, 0, 0));
    put(b, "stairs", 0, 0, 0, { d: 2 });
    assert.equal(b.refusal(b.make("floor", { l: 1, i: 0, k: 0 }), flat), "overStairs");
    const back = edge(0, -1, 2);
    put(b, "wall", 0, back.i, back.k, { a: back.a });
    put(b, "floor", 1, 0, -1);
    const s = boxes(b);
    let y = 10.3;
    for (let z = 1.4; z > -3; z -= 0.05) {
        const w = b.toWorld(0, z), top = s.floorAt(w.x, w.z, y);
        assert.ok(top !== null && Math.abs(top - y) < 0.3, "at " + z);
        y = top;
    }
    assert.ok(Math.abs(y - 13.3) < 1e-9);
    assert.equal(b.refusal(b.make("stairs", { l: 0, i: 0, k: -1, d: 0 }), flat), "underCover");
});

test("walls and closed doors block, frames and open doors let one through", () => {
    const b = base();
    room(b);
    const cross = (dir) => {
        const s = boxes(b), d = G.DIRS[dir];
        let at = b.toWorld(0, 0);
        for (let n = 0; n < 60; n++) {
            const to = b.toLocal(at.x, at.z), w = b.toWorld(to.x + d[0] * 0.05, to.z + d[1] * 0.05); at = s.resolve(w.x, w.z, 10.3, 0.42);
        }
        const l = b.toLocal(at.x, at.z);
        return l.x * d[0] + l.z * d[1];
    };
    assert.ok(cross(1) < 1.1); assert.ok(cross(2) < 1.1); assert.ok(cross(3) < 1.1);
    assert.ok(cross(0) > 2.5, "through the frame");
    const e = edge(0, 0, 0), door = put(b, "door", 0, e.i, e.k, { a: e.a });
    assert.ok(cross(0) < 1.1, "closed");
    door.get(Swings).open = true;
    assert.ok(cross(0) > 2.5, "open");
});

test("roofs cover, rise on in rows, and gables follow their slope", () => {
    const b = base();
    room(b); room(b, 0, 1);
    put(b, "roof", 1, 0, 0, { d: 0 }); put(b, "roof", 1, 0, 1, { d: 0 });
    assert.equal(b.cover(0, 0, 1).get(Slopes).rows(), 0);
    assert.equal(b.cover(0, 1, 1).get(Slopes).rows(), 1);
    const w = b.toWorld(0, 0), far = b.toWorld(9, 0);
    assert.ok(b.covered(w.x, w.z, 10.3) && !b.covered(far.x, far.z, 10.3) && !b.covered(w.x, w.z, 14.5));
    assert.deepEqual(b.gableLine(1, 0, 1, 1), [G.RISE, 2 * G.RISE]);
    put(b, "gable", 1, 0, 1, { a: 1 });
    assert.equal(b.refusal(b.make("gable", { l: 1, i: 0, k: 0, a: 0 }), flat), "noRoof", "nothing to close at the eaves");
    assert.equal(b.refusal(b.make("wall", { l: 1, i: 1, k: 5, a: 1 }), flat), "noFloor");
});

test("the look decides the slot, roofs turn their low side outwards", () => {
    const b = base(0);
    room(b); room(b, 1, 0);
    const c = b.toWorld(3, 0), ray = { x: c.x, y: 11.8, z: c.z, dx: 1, dy: 0, dz: 0, reach: 6 };
    b.remove(b.edge(1, 2, 0, 0));
    const hit = G.aim([b], "wall", ray, 2);
    assert.deepEqual([hit.piece.a, hit.piece.i, hit.piece.k, hit.piece.l], [1, 2, 0, 0]);
    assert.equal(G.aim([b], "wall", { ...ray, x: 900 }, 2), null);
    b.add(b.make("wall", { l: 0, a: 1, i: 2, k: 0 }));
    assert.equal(G.facing(b, b.make("roof", { i: 0, k: 0, l: 1 }), 1), 1, "rises towards the inner side");
    assert.equal(G.facing(b, b.make("stairs", { i: 0, k: 0, l: 0 }), Math.PI), 2);
});

test("steps lead from the ground to the edge of a foundation", () => {
    const b = base(0);
    put(b, "foundation", 0, 0, 0); put(b, "foundation", 0, 1, 0);
    const inner = edge(0, 0, 1), outer = edge(0, 0, 2), low = { ...flat, ground: (_x, z) => z < 48.5 ? 8.8 : 10 };
    assert.equal(b.refusal(b.make("steps", { l: 0, i: inner.i, k: inner.k, a: inner.a, d: 0 }), low), "notOutside");
    const p = b.make("steps", { l: 0, i: outer.i, k: outer.k, a: outer.a });
    p.turnTo(p.facing(0, 0));
    assert.equal(b.refusal(p, low), null);
    b.add(p);
    const s = new SolidBoxes(); b.solids(low.ground).forEach((x) => s.add(x));
    let y = 8.8;
    for (let z = 46.4; z < 50; z += 0.05) {
        const top = Math.max(low.ground(100, z), s.floorAt(100, z, y) ?? 0); assert.ok(top - y < 0.5); y = top;
    }
    assert.equal(y, 10.3);
    assert.equal(b.refusal(b.make("foundation", { l: 0, i: 0, k: -1 }), flat), "onSteps");
});

test("prices: refunds and upgrades never create material", () => {
    for (const Kind of Pieces.all()) {
        const plan = Pieces.ability(Kind.id, PartPlan), costs = plan.settings.cost;
        assert.equal(costs.length, G.TIERS.length);
        costs.forEach((cost, tier) => {
            const back = plan.refund(tier);
            let paid = 0, got = 0;
            for (const item in cost) {
                assert.ok(back[item] <= cost[item]); paid += cost[item]; got += back[item];
            }
            assert.ok(got <= paid);
            const up = plan.upgrade(tier);
            if (tier === 2) {
                return assert.equal(up, null);
            }
            /* Tearing down and building anew is not cheaper than upgrading. */
            for (const item in costs[tier + 1]) {
                assert.ok((up[item] || 0) >= costs[tier + 1][item] - (back[item] || 0));
            }
        });
    }
});

test("a base survives saving, damaged saves do no harm", () => {
    const b = base();
    room(b);
    const e = edge(0, 0, 0);
    put(b, "door", 0, e.i, e.k, { a: e.a }).get(Swings).open = true;
    put(b, "roof", 1, 0, 0, { d: 3, tier: 2 });
    const data = JSON.parse(JSON.stringify(b.serialize())), again = G.Base.restore(data);
    assert.deepEqual(again.serialize(), data);
    assert.equal(again.pieces.size, b.pieces.size);
    assert.equal(again.pieces.get(again.make("door", { l: 0, ...e }).key).get(Swings).open, true);
    assert.equal(G.Base.restore(null), null);
    assert.equal(G.Base.restore([1, 2, 3, 0, "x"]), null);
    assert.equal(G.Base.restore([1, 2, 3, 0, [[1, 0, 0, 0, 0, 0, 0, 0]]]), null, "a wall without a foundation");
    data[4].push([99, 0, 0, 0, 0, 0, 0, 0], "junk", [0, 7, 0, 5, 5, 0, 0, 0], [6, 0, 4, 0, 0, 0, 0, 0]);
    assert.equal(G.Base.restore(data).pieces.size, b.pieces.size);
});

test("a corner roof is highest where its two slopes meet", () => {
    const b = base(0);
    room(b);
    put(b, "corner", 1, 0, 0, { d: 0 });
    const s = boxes(b), at = (x, z) => {
        const w = b.toWorld(x, z); return s.floorAt(w.x, w.z, 99);
    };
    assert.ok(at(1.4, 1.4) > at(-1.4, 1.4) + 1 && at(1.4, 1.4) > at(1.4, -1.4) + 1);
    assert.ok(Math.abs(at(-1.4, 0) - 13.4) < 0.4);
});

test("a new kind of piece needs a class only, and a wrong one says what is wrong", () => {
    const { Piece } = globalThis.InselAdventure, { OnEdge, Bears, Deck } = PieceAbilities, cost = [{ wood: 1 }, { wood: 2 }, { stone: 1 }];
    /** @param {any} about */
    const add = (about) => {
        class Arch extends Piece {} return Pieces.add(Object.assign(Arch, { id: "arch", model: "building/wall", number: 50, abilities: [new PartPlan({ time: 1, cost, icon: "M0 0" }), new OnEdge({ aim: 1 }), new Bears()] }, about));
    };
    assert.throws(() => add({ number: 1 }), /"arch" is saved as 1, like "wall"/);
    assert.throws(() => add({ number: 1.5 }), /number has to be a whole number from 0 to 999/);
    assert.throws(() => add({ abilities: [new PartPlan({ time: 1, cost: [{}], icon: "M0 0" })] }), /PartPlan\.cost has to be a list of 3 values/);
    add({});
    const b = base(), e = edge(0, 0, 0);
    put(b, "foundation", 0, 0, 0);
    const arch = put(b, "arch", 0, e.i, e.k, { a: e.a }), floor = put(b, "floor", 1, 0, 0);
    assert.ok(floor.has(Deck));
    assert.deepEqual(b.dependents(arch), [floor], "it carries like a wall");
    assert.deepEqual(G.Base.restore(JSON.parse(JSON.stringify(b.serialize()))).serialize(), b.serialize());
});
