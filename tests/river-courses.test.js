"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const RiverSurface = require("../assets/js/river-surface.js");
const { Trenches } = require("../assets/js/trenches.js");
const RiverCourses = require("../assets/js/river-courses.js");

/* A river runs along x on a terrace, 12 m wide, a metre below its banks. South of
   it (z > 0) the land rises to a low bank and then falls to the sea at z = 150. */
const SEG = 64, STEP = 6.4, SIZE = SEG * STEP;
function natural(x, z) {
    const river = 20 - (x + SIZE / 2) * 0.02, off = Math.abs(z);
    if (off <= 6.5) {
        return river - 1.4;
    }
    if (z < 0) {
        return river + 3;
    }
    return z < 26 ? river : Math.max(-3, river - (z - 26) * 0.17);
}
function island() {
    const heights = new Float32Array((SEG + 1) * (SEG + 1));
    for (let i = 0; i < heights.length; i++) {
        heights[i] = natural(-SIZE / 2 + (i % (SEG + 1)) * STEP, -SIZE / 2 + Math.floor(i / (SEG + 1)) * STEP);
    }
    const trenches = new Trenches({ heights, segments: SEG, size: SIZE, water: (x, z) => {
        const level = surface.levelAt(x, z);
        return level !== null && ground(x, z) < level ? level : null;
    } });
    const plain = (x, z) => {
        const gx = (x + SIZE / 2) / trenches.fine, gz = (z + SIZE / 2) / trenches.fine;
        return trenches.plain(Math.min(trenches.row - 1, Math.max(0, gx)), Math.min(trenches.row - 1, Math.max(0, gz)));
    };
    const ground = (x, z) => plain(x, z) - (trenches ? trenches.depthAt(x, z) : 0);
    const path = [];
    for (let x = -SIZE / 2 + 5; x <= SIZE / 2 - 5; x += 10) {
        path.push({ x, z: 0, bed: natural(x, 0), prog: 0.5 });
    }
    const surface = new RiverSurface([{ path, halfAt: () => 6 }], { ground, lakes: [] });
    const courses = new RiverCourses({ surface, trenches, lakes: [] });
    return { trenches, surface, courses, ground, river: surface.natural[0] };
}
/* A trench from the river to where the land falls away: rows of strokes side by side. */
const lead = (/** @type {any} */ land, rows = 5, strokes = 4, to = 34) => {
    for (let z = 5; z < to; z += 0.8) {
        for (let n = 0; n < rows; n++) {
            for (let k = 0; k < strokes; k++) {
                land.trenches.dig((n - (rows - 1) / 2) * 0.8, z);
            }
        }
    }
};
const across = (/** @type {any} */ p) => p.left.d + p.right.d;
const dam = (land, x = 20, to = 12) => {
    for (let z = -12; z <= to; z += 1.2) {
        for (let k = 0; k < 4; k++) {
            land.trenches.heap(x, z, land.surface.locate(x, 0, 1).level + 0.45);
        }
    }
};
const done = (land) => {
    land.courses.solve(); land.courses.settle();
};

test("untouched land keeps its rivers", () => {
    const land = island(), rivers = land.surface.rivers;
    done(land);
    assert.equal(land.courses.changed, false);
    assert.equal(land.surface.rivers, rivers);
});

test("a trench through the bank leads water down to the sea", () => {
    const land = island();
    lead(land);
    done(land);
    assert.equal(land.courses.streams.length, 1);
    const s = land.courses.streams[0];
    assert.ok(s.end.sea, "ends in the sea");
    assert.ok(s.length > 90, "length " + s.length);
    s.path.forEach((p, i) => i && assert.ok(p.bed <= s.path[i - 1].bed + 1e-9, "the bed only falls"));
    s.stations.forEach((p, i) => i && assert.ok(p.level <= s.stations[i - 1].level + 0.1, "so does the water"));
    assert.ok(s.stations[0].level <= s.from.level);
    let wet = 0;
    s.stations.forEach((p) => {
        const y = land.surface.levelAt(p.x, p.z); if (y !== null && y > land.ground(p.x, p.z)) {
            wet++;
        }
    });
    assert.ok(wet > s.stations.length * 0.9, wet + " of " + s.stations.length + " wet");
});

test("the water runs only as wide as somebody dug", () => {
    for (const { rows, dug } of [{ rows: 1, dug: 2.6 }, { rows: 3, dug: 4.2 }, { rows: 5, dug: 5.8 }]) {
        const land = island();
        lead(land, rows); done(land);
        const [s] = land.courses.streams;
        /* The first stations lie in the river itself. */
        s.stations.slice(3).forEach((/** @type {any} */ p) => assert.ok(across(p) <= dug + 1.5, rows + " rows: " + across(p) + " m of water at " + p.z));
        const p = s.stations.find((/** @type {any} */ q) => q.z > 40);
        for (const side of [-1, 1]) {
            assert.equal(land.surface.levelAt(p.x - p.tz * side * (dug / 2 + 2), p.z + p.tx * side * (dug / 2 + 2)), null, "dry land beside it");
        }
    }
});

test("a small trench lets out a rill that seeps away, a bigger one gets further", () => {
    const lengths = [[1, 1], [1, 4], [5, 4]].map(([rows, strokes]) => {
        const land = island();
        lead(land, rows, strokes); done(land);
        return land.courses.streams[0].length;
    });
    assert.ok(lengths[0] < lengths[1] && lengths[1] < lengths[2], lengths.join());
    const small = island(), level = small.surface.levelAt(80, 0);
    lead(small, 1, 1); done(small);
    assert.ok(small.courses.streams[0].end.sink);
    assert.ok(small.surface.levelAt(80, 0) > level - 0.1, "the river hardly notices");
});

test("one stroke beside the river is a puddle, not a new river", () => {
    const land = island();
    land.trenches.dig(0, 7.4); done(land);
    assert.equal(land.courses.streams.length, 0);
});

test("a new course leaves the bed of the river alone and keeps the trench beside it free of other water", () => {
    const land = island();
    lead(land, 3); done(land);
    const t = land.trenches, [s] = land.courses.streams;
    t.dug.forEach((/** @type {any} */ p) => {
        const near = s.path.some((/** @type {any} */ q) => Math.hypot(q.x - t.x(p.gx), q.z - t.x(p.gz)) < 1);
        assert.ok(!near || t.level(p.gx, p.gz) === Trenches.DRY || land.courses.covered(p.gx, p.gz));
    });
    for (let z = 0; z < 5; z++) {
        assert.ok(Math.abs(land.ground(0, z) - natural(0, z)) < 0.9, "bed at " + z);
    }
});

test("land nobody dug keeps its ground, the water only lies on it", () => {
    const land = island(), same = island();
    lead(land); lead(same); done(land);
    const [s] = land.courses.streams;
    let flooded = 0;
    for (let z = -5; z < 150; z += 1.3) {
        for (let x = -12; x <= 12; x += 1.3) {
            assert.equal(land.ground(x, z), same.ground(x, z), "ground at " + x + "/" + z);
        }
    }
    s.stations.filter((/** @type {any} */ p) => p.z > 45 && p.z < 120).forEach((/** @type {any} */ p) => {
        const deep = (land.surface.levelAt(p.x, p.z) ?? 0) - land.ground(p.x, p.z);
        assert.ok(deep > 0.1 && deep < 0.6, deep + " m deep at " + p.z); flooded++;
    });
    assert.ok(flooded > 10);
});

test("the old river falls below the way out, but not above it", () => {
    const land = island(), above = land.surface.levelAt(-80, 0), below = land.surface.levelAt(80, 0);
    lead(land);
    done(land);
    assert.ok(Math.abs(land.surface.levelAt(-80, 0) - above) < 0.02);
    const now = land.surface.levelAt(80, 0);
    assert.ok(now < below - 0.05 && now > land.ground(80, 0), now + " of " + below);
});

test("the water needs time to get there", () => {
    const land = island();
    lead(land);
    land.courses.solve();
    const s = land.courses.streams[0], end = s.path[s.path.length - 5];
    assert.equal(land.surface.levelAt(end.x, end.z), null);
    let seconds = 0;
    while (land.courses.moving && seconds < 300) {
        land.courses.flow(0.1); seconds += 0.1;
    }
    assert.ok(seconds > 8 && seconds < 40, "took " + seconds);
    assert.ok(land.surface.levelAt(end.x, end.z) !== null);
});

test("with a dam below the way out the old bed falls dry, and fills again without it", () => {
    const land = island();
    lead(land); dam(land);
    done(land);
    assert.equal(land.courses.dams.length, 1);
    assert.ok(land.courses.dams[0].held);
    assert.equal(land.surface.levelAt(80, 0), null, "dry below");
    assert.ok(land.surface.levelAt(-20, 0) > land.ground(-20, 0), "water above");
    for (let z = -13; z <= 13; z += 0.8) {
        for (let k = 0; k < 5; k++) {
            if (land.trenches.depthAt(20, z) < -0.05) {
                land.trenches.dig(20, z);
            }
        }
    }
    done(land);
    assert.equal(land.courses.dams.length, 0);
    assert.ok(land.surface.levelAt(80, 0) > land.ground(80, 0));
});

test("a dam alone backs the river up, and it runs over the top", () => {
    const land = island(), before = land.surface.levelAt(8, 0), below = land.surface.levelAt(80, 0);
    dam(land);
    done(land);
    assert.equal(land.courses.dams.length, 1);
    assert.ok(land.surface.levelAt(8, 0) > before + 0.1, land.surface.levelAt(8, 0) + " was " + before);
    assert.ok(Math.abs(land.surface.levelAt(80, 0) - below) < 0.02);
});

test("a dam with a gap holds nothing back", () => {
    const land = island();
    dam(land, 20, 2);
    done(land);
    assert.equal(land.courses.dams.length, 0);
});

test("filling the trench in brings the river back", () => {
    const land = island(), level = land.surface.levelAt(80, 0);
    lead(land); done(land);
    for (let z = 4; z < 36; z += 0.6) {
        for (let k = 0; k < 25; k++) {
            land.trenches.fill((k % 5 - 2) * 0.8, z);
        }
    }
    done(land);
    assert.equal(land.courses.changed, false);
    assert.equal(land.surface.levelAt(80, 0), level);
    assert.equal(land.trenches.depthAt(0, 80), 0, "nothing is left of it");
});

test("the same earth gives the same rivers to everybody", () => {
    const a = island(), b = island();
    lead(a); dam(a); done(a);
    b.trenches.restore(JSON.parse(JSON.stringify(a.trenches.serialize())));
    done(b);
    assert.deepEqual(b.courses.streams[0].path, a.courses.streams[0].path);
    assert.equal(b.courses.dams.length, 1);
    assert.equal(b.trenches.serialize().length, a.trenches.serialize().length, "washed out beds are not saved");
});

test("outside of a bend there is no water beyond the cross lines of the river", () => {
    /* East, then north: two stations whose cross lines stand upright on the way there. */
    const a = { x: 0, z: 0, tx: 1, tz: 0 }, b = { x: 3, z: 0, tx: 1, tz: 0 };
    assert.deepEqual(RiverSurface.between(a, b, 1.5, 2), { t: 0.5, off: 2 });
    assert.deepEqual(RiverSurface.between(a, b, 1.5, -2), { t: 0.5, off: -2 });
    assert.equal(RiverSurface.between(a, b, 9, 5), null, "past the end");
    assert.equal(RiverSurface.between(a, b, -4, 5), null, "before the start");
});

test("on flat land the shore of a river moves only little by little", () => {
    const station = (/** @type {number} */ d, /** @type {boolean} */ open) => ({ pool: null, level: 1.14, floor: 1, left: { d, open }, right: { d: 20, open: true } });
    /* A bump of a few centimetres stops the water at one station and not at the next. */
    const list = [station(20, true), station(9, false), station(20, true), station(20, true), station(9, false)];
    RiverSurface.even(list);
    const shore = list.map((p) => p.left.d);
    assert.ok(shore.every((d, i) => !i || Math.abs(d - Number(shore[i - 1])) <= 1), "no teeth: " + shore);
    /* A real bank stays where it is. */
    const deep = Object.assign(station(9, false), { level: 2 });
    RiverSurface.even([station(20, true), deep, station(20, true)]);
    assert.deepEqual(deep.left, { d: 9, open: false });
});

test("between a film and full water the surface climbs as it is drawn", () => {
    const land = island(), full = { x: 0, z: 0, tx: 1, tz: 0, level: 9, left: { d: 4, open: false }, right: { d: 4, open: false } };
    assert.equal(land.surface.heightAt(full, "right", 0.5, 0, 2), 9);
    const film = Object.assign({}, full, { level: 1e3, right: { d: 4, open: true } });
    assert.ok(Math.abs(land.surface.heightAt(film, "right", 1, 0, 4) - land.surface.world.ground(0, 4) - 0.14) < 1e-9);
});
