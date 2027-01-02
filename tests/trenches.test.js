"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Trenches } = require("../assets/js/trenches.js");

/* 32 x 32 cells of 6.4 m; a river of level 5 runs along x < 0 with its banks at 5.5. */
function meadow(height, water) {
    const segments = 32, size = segments * 6.4, heights = new Float32Array(33 * 33);
    for (let i = 0; i < heights.length; i++) {
        heights[i] = height(-size / 2 + (i % 33) * 6.4, -size / 2 + Math.floor(i / 33) * 6.4);
    }
    return new Trenches({ heights, segments, size, water: water || ((x) => x < 0 ? 5 : null) });
}
function trench(t, from, to, strokes = 2) {
    for (let x = from; x <= to; x += 0.6) {
        for (let k = 0; k < strokes; k++) {
            t.dig(x, 3);
        }
    }
}
function run(t, seconds) {
    let n = 0; while (t.moving && n < seconds * 20) {
        t.flow(0.05); n++;
    } return n / 20;
}

test("nothing dug, nothing changed", () => {
    const t = meadow(() => 5.5);
    assert.equal(t.depthAt(3, 3), 0);
    assert.equal(t.levelAt(3, 3), null);
    assert.equal(t.near(3, 3, 5), false);
});

test("a stroke lowers the ground and leaves its cells closed at the rim", () => {
    const t = meadow(() => 5.5), changed = t.dig(20, 3);
    assert.ok(changed.size > 0);
    assert.ok(Math.abs(t.depthAt(20, 3) - 0.75) < 0.05);
    assert.equal(t.depthAt(22, 3), 0);
    for (let k = 0; k < 9; k++) {
        t.dig(20, 3);
    }
    assert.ok(Math.abs(t.depthAt(20, 3) - Trenches.MAX_DEPTH) < 0.03);
    assert.equal(t.dig(20, 3).size, 0, "deepest already");
    /* Every small point deeper than nothing lies in an open cell on all its sides. */
    t.dug.forEach((p) => [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([dx, dz]) =>
        assert.ok(t.open.has(t.cellOf(p.gx - dx, p.gz - dz)))));
});

test("a trench never reaches below the sea", () => {
    const t = meadow(() => 0.6, () => null);
    for (let k = 0; k < 6; k++) {
        t.dig(20, 3);
    }
    assert.ok(0.6 - t.depthAt(20, 3) > 0);
});

test("one may dig down the beach, until hardly any ground is left above the sea", () => {
    assert.ok(meadow(() => 0.6, () => null).aboveSea(20, 3));
    assert.ok(meadow(() => 0.2, () => null).aboveSea(20, 3));
    assert.ok(!meadow(() => 0.1, () => null).aboveSea(20, 3));
    assert.ok(!meadow(() => -1, () => null).aboveSea(20, 3));
});

test("water runs in from the river, bit by bit, and stands below the bank", () => {
    const t = meadow(() => 5.5);
    trench(t, 0, 24);
    t.flow(0.05);
    assert.equal(t.levelAt(20, 3), null, "not there yet");
    const seconds = run(t, 200);
    assert.ok(seconds > 8 && seconds < 90, "took " + seconds);
    assert.ok(Math.abs(t.levelAt(20, 3) - 5) < 0.01);
    assert.equal(t.levelAt(40, 3), null);
});

test("a trench without a river stays dry, and so does one that is too shallow", () => {
    const far = meadow(() => 5.5);
    trench(far, 10, 24);
    run(far, 60);
    assert.equal(far.levelAt(20, 3), null);
    const shallow = meadow(() => 7);
    trench(shallow, 0, 24);
    run(shallow, 60);
    assert.equal(shallow.levelAt(20, 3), null);
});

test("downhill the water follows the land instead of standing above it", () => {
    const t = meadow((x) => x > 8 ? 5.5 - (x - 8) * 0.1 : 5.5);
    trench(t, 0, 40);
    t.settle();
    for (let x = 1; x < 40; x += 1) {
        const level = t.levelAt(x, 3), ground = x > 8 ? 5.5 - (x - 8) * 0.1 : 5.5;
        assert.ok(level !== null, "wet at " + x);
        assert.ok(level < ground + 0.05, "at " + x + ": " + level + " above " + ground);
    }
});

test("a dam cuts the water off, and the rest drains away", () => {
    const t = meadow(() => 5.5);
    trench(t, 0, 24);
    t.settle();
    for (let k = 0; k < 5; k++) {
        for (let z = 2; z <= 4; z += 0.5) {
            t.fill(6, z);
        }
    }
    assert.equal(t.depthAt(6, 3), 0);
    run(t, 60);
    assert.equal(t.levelAt(20, 3), null);
    assert.ok(t.levelAt(2, 3) !== null);
});

test("saving and loading keeps the shape; the newer state of a cell wins", () => {
    const t = meadow(() => 5.5);
    trench(t, 0, 10);
    const list = JSON.parse(JSON.stringify(t.serialize())), b = meadow(() => 5.5);
    assert.ok(b.restore(list).size > 0);
    for (let x = 0; x < 12; x += 0.7) {
        assert.equal(b.depthAt(x, 3), t.depthAt(x, 3));
    }
    assert.equal(b.restore(list).size, 0, "the same again changes nothing");
    for (let k = 0; k < 5; k++) {
        b.fill(6, 3);
    }
    t.restore(b.serialize());
    assert.equal(t.depthAt(6, 3), 0);
    b.restore(list);
    assert.equal(b.depthAt(6, 3), 0, "old news does not dig it up again");
});

test("water comes to rest at levels that do not fit a small float", () => {
    const t = meadow(() => 12.8001, (x) => x < 0 ? 12.3000001907 : null);
    trench(t, 0, 12);
    run(t, 120);
    assert.equal(t.moving, false);
});

test("broken saves are ignored", () => {
    const t = meadow(() => 5.5);
    for (const bad of [null, 7, "x", [null, [1], [-1, 1, ""], [1.5, 1, ""], [5, 1, "%%"], [5, 1, "AAAA"], [1e9, 1, ""]]]) {
        t.restore(bad);
    }
    assert.equal(t.size, 0);
});

/** What the pictures need of Three.js. @type {any} */
const THREE = {
    BufferGeometry: class {
        /** @type {any} */ attributes = {}; /** @param {string} name @param {any} attribute */ setAttribute(name, attribute) {
            this.attributes[name] = attribute;
        } setIndex() {} computeBoundingSphere() {} dispose() {}
    },
    BufferAttribute: class {
        /** @param {any} array */ constructor(array) {
            this.array = array;
        }
    },
    Mesh: class {
        userData = {}; /** @param {any} geometry */ constructor(geometry) {
            this.geometry = geometry;
        }
    }
};
THREE.Float32BufferAttribute = THREE.BufferAttribute;

test("the water of a trench goes on below the river and adds only the depth that was dug", () => {
    /* The river is 0.3 m deep at its shore x = 0. */
    const t = meadow((x) => x < 0 ? 4.7 : 5.5), plain = new Float32Array(33 * 33 * 4).fill(1);
    const view = Trenches.view(THREE, { trenches: t, scene: { add() {}, remove() {} }, cut() {}, ground: { normals: plain, colors: plain, cover: plain, soft: plain, relief: plain } });
    const cells = new Set();
    for (let x = -1.2; x <= 3; x += 0.6) {
        for (let k = 0; k < 2; k++) {
            t.dig(x, 3).forEach((c) => cells.add(c));
        }
    }
    t.settle(); view.refresh(cells);
    const { position, aDepth } = view.water.geometry.attributes;
    let inside = 0;
    for (let i = 0; i < position.array.length / 3; i++) {
        const x = position.array[i * 3], z = position.array[i * 3 + 2], gx = Math.round((x + t.land.size / 2) / t.fine), gz = Math.round((z + t.land.size / 2) / t.fine);
        if (x >= 0) {
            assert.equal(aDepth.array[i * 2 + 1], 0); continue;
        }
        if (t.depth(gx, gz) > 0.5) {
            inside++;
        }
        const above = Math.max(0, 5 - t.plain(gx, gz));
        assert.ok(Math.abs(aDepth.array[i * 2] - (5 - t.floor(gx, gz) - above)) < 1e-4);
    }
    assert.ok(inside > 3, "water under the river too");
});

test("the ground sinks after a stroke instead of being lower at once", () => {
    const t = meadow(() => 5.5), plain = new Float32Array(33 * 33 * 4).fill(1);
    const view = Trenches.view(THREE, { trenches: t, scene: { add() {}, remove() {} }, cut() {}, ground: { normals: plain, colors: plain, cover: plain, soft: plain, relief: plain } });
    function lowest() {
        let low = 1e9;
        for (const { geometry } of view.tiles.values()) {
            for (let i = 1; i < geometry.attributes.position.array.length; i += 3) {
                low = Math.min(low, geometry.attributes.position.array[i]);
            }
        }
        return low;
    }
    view.refresh(t.dig(8, 3), true);
    assert.ok(Math.abs(lowest() - 5.5) < 1e-4, "still as before");
    view.update(0.17);
    const half = lowest();
    assert.ok(half < 5.4 && half > 4.85);
    view.refresh(t.dig(8, 3), true);
    assert.ok(Math.abs(lowest() - half) < 1e-4, "goes on from where it is");
    view.update(1);
    assert.ok(Math.abs(lowest() - (5.5 - 1.5)) < 0.02);
    view.refresh(t.fill(8, 3));
    assert.ok(lowest() > 4.5, "at once when nobody watches");
});

test("the relief of dug ground runs straight along the edges of a cell, as beside it", () => {
    const t = meadow(() => 5.5), row = 33, plain = new Float32Array(row * row * 4).fill(1), /** @type {any} */ relief = Float32Array.from({ length: row * row }, (_, i) => Math.sin(i * 7.3));
    const view = Trenches.view(THREE, { trenches: t, scene: { add() {}, remove() {} }, cut() {}, ground: { normals: plain, colors: plain, cover: plain, soft: plain, relief } });
    view.refresh(t.dig(8, 3));
    let edges = 0;
    for (const { geometry } of view.tiles.values()) {
        const { position, aRelief } = geometry.attributes;
        for (let i = 0; i < aRelief.array.length; i++) {
            const gx = (position.array[i * 3] + t.land.size / 2) / t.step, gz = (position.array[i * 3 + 2] + t.land.size / 2) / t.step, ix = Math.floor(gx + 1e-4), iz = Math.round(gz);
            if (Math.abs(gz - iz) < 1e-4 && ix < row - 1) {
                const a = iz * row + ix;
                assert.ok(Math.abs(aRelief.array[i] - (relief[a] + (relief[a + 1] - relief[a]) * (gx - ix))) < 1e-5);
                edges++;
            }
        }
    }
    assert.ok(edges > 30, "only " + edges);
});

test("a trench in sand stays sand, one in the meadow shows dark earth", () => {
    /** @param {number} meadowShare how much of the ground is meadow @returns {any} its colour, cover and soft ground at the deepest point */
    function dugIn(meadowShare) {
        const t = meadow(() => 5.5), points = 33 * 33, up = new Float32Array(points * 3), colors = new Float32Array(points * 3), cover = new Float32Array(points * 3), soft = new Uint8Array(points * 4);
        for (let i = 0; i < points; i++) {
            up[i * 3 + 1] = 1;
            colors.set([0.8, 0.7, 0.4], i * 3);
            cover.set([meadowShare, 1 - meadowShare, 0], i * 3);
            soft[i * 4 + 3] = 255;
        }
        const view = Trenches.view(THREE, { trenches: t, scene: { add() {}, remove() {} }, cut() {}, ground: { normals: up, colors, cover, soft, relief: new Float32Array(points) } });
        view.refresh(t.dig(8, 3));
        const { attributes } = [...view.tiles.values()][0].geometry, heights = attributes.position.array;
        let low = 0;
        for (let i = 0; i < heights.length / 3; i++) {
            if (heights[i * 3 + 1] < heights[low * 3 + 1]) {
                low = i;
            }
        }
        return { color: [...attributes.color.array.slice(low * 3, low * 3 + 3)], cover: [...attributes.aGround.array.slice(low * 3, low * 3 + 3)], soft: [...attributes.aSoft.array.slice(low * 4, low * 4 + 4)] };
    }
    const sand = dugIn(0), turf = dugIn(1);
    assert.ok(sand.color[0] > 0.3 && sand.color[0] < 0.7, "damp, so darker than the beach");
    assert.ok(Math.abs(sand.color[0] / sand.color[2] - 2) < 0.3, "still the colour of the sand");
    assert.deepEqual(sand.cover, [-1, 1, 0]);
    assert.deepEqual(sand.soft, [0, 0, 0, 255], "no mud");
    assert.ok(turf.color[0] < 0.11);
    assert.deepEqual(turf.cover, [0, 0, 0]);
    assert.deepEqual(turf.soft, [255, 0, 0, 255]);
});

/** A trench along x = 0 with its earth thrown to +x. @param {any} t */
function walled(t) {
    for (let z = 4; z <= 12; z += 1) {
        t.dig(4, z, { x: 1, z: 0 });
    }
}

test("the earth of a trench lies beside it as a wall and goes back in", () => {
    const t = meadow(() => 5.5), at = 4 + Trenches.ASIDE;
    walled(t);
    for (let z = 5; z <= 11; z += 0.5) {
        const high = -t.depthAt(at, z);
        assert.ok(high > 0.2 && high <= 0.43, "one wall without gaps, " + high + " m at " + z);
    }
    assert.equal(t.depthAt(4 - Trenches.ASIDE, 8), 0, "nothing on the other side");
    assert.ok(t.walled(at, 8, 0.5) && !t.walled(4 - Trenches.ASIDE, 8, 0.5));
    assert.deepEqual(t.heaped(), [], "no dam for the rivers");
    for (let k = 0; k < 5; k++) {
        t.dig(4, 8, { x: 1, z: 0 });
    }
    assert.ok(-t.depthAt(at, 8) <= 0.43, "never a barrier");
    const before = -t.depthAt(at, 8);
    t.fill(4, 8);
    assert.ok(t.walled(at, 5, 0.5), "the wall further off stays");
    let left = 0;
    for (let z = 6; z <= 10; z += 0.5) {
        left = Math.max(left, -t.depthAt(at, z));
    }
    assert.ok(-t.depthAt(at, 8) < before || left < before);
    for (let round = 0; round < 6; round++) {
        for (let z = 3; z <= 13; z += 1) {
            t.fill(4, z);
        }
    }
    assert.equal(t.depthAt(4, 8), 0, "filled, also when the wall is used up");
});

test("a stroke on the wall only shovels it away", () => {
    const t = meadow(() => 5.5), at = 4 + Trenches.ASIDE;
    walled(t);
    t.dig(at, 8, { x: 1, z: 0 });
    assert.ok(Math.abs(t.depthAt(at, 8)) < 1e-6);
    assert.equal(t.depthAt(at + Trenches.ASIDE, 8), 0);
});

test("earth thrown into a river is gone", () => {
    const t = meadow((/** @type {number} */ x) => x < 0 ? 4.7 : 5.5);
    t.dig(2, 3, { x: -1, z: 0 });
    for (let x = -4; x < -0.4; x += 0.4) {
        assert.equal(t.depthAt(x, 3), 0);
    }
});

test("walls are saved, and older saves without them still load", () => {
    const t = meadow(() => 5.5), at = 4 + Trenches.ASIDE;
    walled(t);
    const list = JSON.parse(JSON.stringify(t.serialize())), b = meadow(() => 5.5), c = meadow(() => 5.5);
    b.restore(list);
    assert.equal(b.depthAt(at, 8), t.depthAt(at, 8));
    assert.equal(b.restore(list).size, 0);
    c.restore(list.map((/** @type {any[]} */ entry) => entry.slice(0, 3)));
    assert.equal(c.depthAt(at, 8), 0);
    assert.equal(c.depthAt(4, 8), t.depthAt(4, 8));
});

test("a pit sinks into the trench only as deep as it was", () => {
    const t = meadow(() => 5.5);
    t.sink(20, 3, 0.62);
    assert.ok(Math.abs(t.depthAt(20, 3) - 0.62) < 0.05);
    assert.equal(t.sink(20, 3, 0.62).size, 0, "nothing more gives");
    t.dig(20, 3); t.sink(20, 3, 0.62);
    assert.ok(t.depthAt(20, 3) > 1.2, "a deeper trench stays as it is");
});

test("where a new course only ends as a film on the floor, the trench keeps its water", () => {
    /** @type {any} */
    let t = null;
    /* The river left of x = 0; a course that came out of the trench and thins out to a film at x = 10. */
    t = meadow(() => 5.5, (/** @type {number} */ x, /** @type {number} */ z) => x < 0 ? 5 : t && x > 9 && x < 11 && Math.abs(z - 3) < 1 ? 5.5 - t.depthAt(x, z) + 0.14 : null);
    trench(t, -1, 20, 3);
    const touched = new Set();
    for (let gx = Math.round((9 + t.land.size / 2) / t.fine); t.x(gx) < 11; gx++) {
        t.wash(gx, Math.round((3 + t.land.size / 2) / t.fine), 0.06, touched);
    }
    t.rivers.clear(); t.survey(); t.settle();
    assert.ok(t.levelAt(10, 3) > 4.5, `no hole in the water: ${t.levelAt(10, 3)}`);
});
