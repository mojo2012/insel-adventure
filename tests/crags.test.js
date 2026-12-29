"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @type {any} */ (globalThis).self = globalThis;
require("../assets/three.min.js");
require("../assets/gltf-loader.min.js");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
asset("js/core.js"); asset("js/mesh-tools.js"); asset("js/data/world.js");
const Crags = asset("js/crags.js"), { load } = asset("js/model-store.js");
const { read, MODELS } = require("../tools/models/pack.js");
const { groups } = require("../tools/models/crag-settle.js");
const THREE = globalThis.THREE, Capsule = asset("js/capsule.js");

/** @type {any[]} */
let shapes = [];
test.before(async () => {
    globalThis.InselAdventure.ModelData = read(MODELS);
    shapes = Crags.read(THREE, await load(THREE), globalThis.InselAdventure.GameData.world.crags);
});
const nameOf = (/** @type {any} */ shape) => shape.kind.model;

function hill(slope) {
    return (_x, z) => 60 - z * slope;
}
function world(slope, more) {
    return Object.assign({ shapes, size: 1200, ground: hill(slope), noise: () => 0.3, free: () => true, low: -1e9, count: 60, seed: 5 }, more);
}

test("every shape is made of blocks, some of them jutting out over others", () => {
    for (const shape of shapes) {
        assert.ok(shape.blocks.length >= 6, nameOf(shape));
        for (const b of shape.blocks) {
            assert.ok(b.hx > 0 && b.hy > 0 && b.hz > 0);
        }
        if (shape.kind.crest) {
            continue;
        }
        const over = shape.solids.some((a) => shape.solids.some((b) => a.y0 > 0 && b.y1 <= a.y0 + 0.2 && b.y1 > a.y0 - 1 &&
      a.x0 < b.x1 - 0.5 && a.x1 > b.x0 + 0.5 && a.z1 > b.z1 + 0.5));
        assert.ok(over, nameOf(shape) + " has an overhang");
    }
});

test("no block hangs loose in the air: each lies on its neighbours or stands with others", () => {
    for (const shape of shapes) {
        const names = groups(shape.surfaces, nameOf(shape)).loose.flat().map((/** @type {number} */ i) => "block " + (i + 1));
        assert.deepEqual(names, [], nameOf(shape) + ": run node tools/models/crag-settle.js");
    }
});

test("a block is where Blender moved it, also with its size applied to its corners", () => {
    const shape = new THREE.BoxGeometry(2, 2, 2), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.3));
    const moved = new THREE.Mesh(shape), applied = new THREE.Mesh(shape.clone().scale(3, 1, 2).translate(1, 0, 0));
    moved.name = "block-1"; moved.scale.set(3, 1, 2); moved.position.set(1, 5, 0).applyQuaternion(q); moved.quaternion.copy(q);
    applied.name = "block-2"; applied.position.set(0, 5, 0).applyQuaternion(q); applied.quaternion.copy(q);
    const file = new THREE.Group().add(applied, moved);
    file.updateMatrixWorld(true);
    const [a, b] = Crags.read(THREE, { file: () => file }, [{ model: "x", wide: 5 }])[0].blocks;
    for (const key of ["x", "y", "z", "hx", "hy", "hz", "dip"]) {
        assert.ok(Math.abs(a[key] - b[key]) < 1e-6, key + ": " + a[key] + " / " + b[key]);
    }
    assert.ok(Math.abs(a.dip - 0.3) < 1e-6 && Math.abs(a.hx - 3) < 1e-6);
});

test("crags stand on slopes, look downhill and keep apart", () => {
    const list = Crags.plan(world(0.9));
    assert.ok(list.length > 20, "got " + list.length);
    for (const c of list) {
        assert.ok(Math.cos(c.face) > 0.9, "faces down the slope");
    }
    /* Nothing hangs in the air where the ground falls away behind. */
    const ridge = (_x, z) => 60 - Math.abs(z) * 0.9;
    for (const c of Crags.plan(world(0.9, { ground: ridge }))) {
        assert.ok(Math.abs(c.z) > 1, "no wall astride a sharp ridge");
    }
    assert.deepEqual(Crags.plan(world(0.9)), list, "the same every time");
    assert.equal(Crags.plan(world(0.05)).length, 0, "none on flat land");
    assert.equal(Crags.plan(world(0.9, { free: () => false })).length, 0);
});

test("one is stopped by the face, stands on top and passes below an overhang", () => {
    const field = new Crags.CragField([{ x: 100, y: 0, z: 50, face: 1.1, size: 1.2, shape: 0 }], shapes), c = field.crags[0];
    const box = field.shapes[0].solids.filter((b) => b.y0 < 1.2 && b.y1 > 1 && !field.shapes[0].solids.some((o) => o !== b && o.y1 > b.y0 && o.y0 < 1.8 && o.z1 > b.z1 && o.x0 < b.x1 && o.x1 > b.x0))[0];
    const inside = Crags.CragField.outOf(c, (box.x0 + box.x1) / 2, box.z1 - 0.1);
    const out = Capsule.settle(field, inside.x, inside.z, 3, () => 0, () => 1.8), p = Crags.CragField.into(c, out.x, out.z);
    assert.ok(p.z > box.z1 + 0.2 || p.x < box.x0 || p.x > box.x1, "pushed out in front of the drawn stone");
    const top = field.topAt(inside.x, inside.z);
    assert.ok(top > 1);
    assert.equal(field.floorAt(inside.x, inside.z, top + 0.1), top);
    const up = field.standAt(inside.x, inside.z, top);
    assert.ok(up !== null && Math.abs(up - top) < 0.4);
    assert.equal(Capsule.contact(field, inside.x, up, inside.z, up + 1.8), null, "free on top");
    assert.equal(field.floorAt(200, 200, 50), null);
    assert.ok(field.sight(out.x, 1, out.z, inside.x - out.x, 0, inside.z - out.z, 6) < 6);
    assert.equal(field.giveWay([{ x: 100, z: 50 }], 1).length, 1);
    assert.equal(field.topAt(inside.x, inside.z), null, "gone");
});

function triangles(shape, close) {
    const p = (close ? shape.near : shape.far).toNonIndexed().attributes.position.array, out = [];
    assert.ok(p.every(Number.isFinite), nameOf(shape));
    for (let i = 0; i < p.length; i += 9) {
        out.push([0, 3, 6].map((k) => [p[i + k], p[i + k + 1], p[i + k + 2]]));
    }
    return out;
}

test("from afar a crag is one uneven skin that is cheaper than its boxes and reaches as high", () => {
    for (const shape of shapes) {
        const skin = triangles(shape, false), top = Math.max(...skin.flat().map((p) => p[1])), high = Math.max(...shape.solids.map((b) => b.y1));
        assert.ok(Math.abs(top - high) < 1.3, nameOf(shape) + " ends at " + top + " instead of " + high);
        if (!shape.kind.crest) {
            assert.ok(skin.length < shape.blocks.length * 8, nameOf(shape) + ": " + skin.length);
        }
        /* No row of level steps: hardly any triangle lies flat. */
        const flat = skin.filter((t) => Math.max(...t.map((p) => p[1])) - Math.min(...t.map((p) => p[1])) < 0.02).length;
        assert.ok(flat < skin.length * 0.1, nameOf(shape) + ": " + flat + " flat of " + skin.length);
    }
});

test("rock on a ridge and every block close by is closed all around", () => {
    /* What faces one way must be matched by what faces the other. */
    function balance(list) {
        const sum = [0, 0, 0]; let all = 0;
        for (const [a, b, c] of list) {
            const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
            n.forEach((v, i) => {
                sum[i] += v;
            }); all += Math.hypot(...n);
        }
        return Math.hypot(...sum) / all;
    }
    for (const shape of shapes) {
        assert.ok(balance(triangles(shape, true)) < 0.02, nameOf(shape) + " close by");
        if (shape.kind.crest) {
            assert.ok(balance(triangles(shape, false)) < 0.02, nameOf(shape) + " from afar");
        }
    }
});

test("close by no gap opens along the edges of a block", () => {
    for (const shape of shapes) {
        const edges = new Map(), key = (p) => p.map((v) => Math.round(v * 100)).join(",");
        for (const t of triangles(shape, true)) {
            for (let i = 0; i < 3; i++) {
                const a = key(t[i]), b = key(t[(i + 1) % 3]);
                if (a !== b) {
                    edges.set(a + "|" + b, (edges.get(a + "|" + b) || 0) + 1); edges.set(b + "|" + a, (edges.get(b + "|" + a) || 0) - 1);
                }
            }
        }
        assert.equal([...edges.values()].filter((n) => n !== 0).length, 0, nameOf(shape));
    }
});

test("plants on a ledge stand on the stone one sees, most of them with room around", () => {
    let all = 0, found = 0, roomy = 0;
    for (const shape of shapes) {
        for (const p of shape.ledges) {
            all++;
            if (!p.spot) {
                continue;
            }
            found++;
            if (p.spot.room >= 0.4) {
                roomy++;
            }
            assert.ok(p.spot.top < p.y + 0.7 && p.spot.top > p.y - 1.3, nameOf(shape));
        }
    }
    assert.ok(found > all * 0.8, found + " of " + all);
    assert.ok(roomy > all * 0.6, roomy + " of " + all + " with room");
});

/** One crag of the given blocks [x0, x1, y0, y1, z0, z1] at the origin. */
function rockOf(...blocks) {
    const field = new Crags.CragField([{ x: 0, y: 0, z: 0, face: 0, size: 1, shape: 0 }], shapes);
    /* Corners numbered 1 for x, 2 for y, 4 for z; every face looks outwards. */
    const faces = [[2, 6, 7, 3], [0, 1, 5, 4], [0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5]];
    const drawn = blocks.map(([x0, x1, y0, y1, z0, z1]) => faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap((/** @type {any} */ k) => [k & 1 ? x1 : x0, k & 2 ? y1 : y0, k & 4 ? z1 : z0])));
    field.shapes = [{ reach: 20, solids: blocks.map(([x0, x1, y0, y1, z0, z1]) => ({ x0, x1, y0, y1, z0, z1 })), surfaces: drawn, bounds: blocks.map(([x0, x1, y0, y1, z0, z1]) => ({ x0, x1, y0, y1, z0, z1 })) }];
    return field;
}
test("a broken corner is no invisible wall", () => {
    /* Drawn stone only in the back half of its box: the front half is air. */
    const field = rockOf([-3, 3, 0, 2, 0, 3]);
    field.shapes[0].surfaces = field.shapes[0].surfaces.map((/** @type {number[]} */ corners) => corners.map((v, i) => i % 3 === 2 ? v - 1.5 : v));
    field.shapes[0].bounds = [{ x0: -3, x1: 3, y0: 0, y1: 2, z0: -1.5, z1: 1.5 }];
    assert.equal(Capsule.contact(field, 0, 0, 2, 1.7), null, "free where the box is, but no stone");
    assert.ok(Capsule.contact(field, 0, 0, 1.8, 1.7), "stopped by the drawn face");
});
test("stone is found up to the border of a cell and over it", () => {
    const field = new Crags.CragField([{ x: 25.9, y: 0, z: 5, face: 0, size: 1, shape: 0 }], [{ reach: 6, surfaces: [], bounds: [] }]);
    assert.equal(field.at(31.9, 5).length, 1);
    assert.equal(field.at(32.3, 5).length, 1, "a body just past it still touches");
});
test("the blocks of the files are closed and look outwards all over", () => {
    for (const shape of shapes) {
        for (const c of shape.surfaces) {
            const edges = new Map(), at = (/** @type {number} */ i) => [0, 1, 2].map((k) => Math.round(c[i + k] * 200)).join();
            let volume = 0;
            for (let i = 0; i < c.length; i += 9) {
                const p = [at(i), at(i + 3), at(i + 6)];
                p.forEach((a, k) => {
                    const b = p[(k + 1) % 3]; if (a !== b) {
                        edges.set(a + "|" + b, (edges.get(a + "|" + b) || 0) + 1); edges.set(b + "|" + a, (edges.get(b + "|" + a) || 0) - 1);
                    }
                });
                volume += c[i] * (c[i + 4] * c[i + 8] - c[i + 5] * c[i + 7]) + c[i + 1] * (c[i + 5] * c[i + 6] - c[i + 3] * c[i + 8]) + c[i + 2] * (c[i + 3] * c[i + 7] - c[i + 4] * c[i + 6]);
            }
            assert.ok([...edges.values()].every((n) => n === 0), nameOf(shape) + " has a face the wrong way round");
            assert.ok(volume > 0, nameOf(shape) + " is inside out");
        }
    }
});
test("turned the wrong way round a block is still solid from outside", () => {
    const field = rockOf([-3, 3, 0, 2, 0, 3]), right = field.standAt(0, 1.5, 2.5);
    const turned = rockOf([-3, 3, 0, 2, 0, 3]);
    turned.shapes[0].surfaces = turned.shapes[0].surfaces.map((/** @type {number[]} */ c) => c.map((_, i) => Number(c[i % 9 < 3 ? i : i % 9 < 6 ? i + 3 : i - 3])));
    assert.ok(right !== null && Math.abs(right - 2) < 0.02);
    assert.equal(turned.standAt(0, 1.5, 2.5), right);
});

test("one stands on the stone one sees, not on the corner of its box", () => {
    const field = new Crags.CragField([{ x: 0, y: 0, z: 0, face: 0, size: 1, shape: 0 }], shapes);
    let broken = 0, standing = 0;
    for (const b of field.shapes[0].solids) {
        for (let x = b.x0 + 0.05; x < b.x1; x += 0.2) {
            for (let z = b.z0 + 0.05; z < b.z1; z += 0.2) {
                const floor = field.floorAt(x, z, b.y1);
                if (floor === null || floor < b.y1 - 0.3) {
                    broken++;
                } else {
                    standing++;
                }
                assert.ok(floor === null || floor <= b.y1 + 0.65, "never above the box at " + x + "/" + z);
            }
        }
    }
    assert.ok(standing > 0, "the top still carries");
    assert.ok(broken > 0, "turned and broken corners carry nobody");
});

/**
 * Heights from where to where the drawn stone of a shape is solid above (x, z).
 * @param {any} shape @param {number} x @param {number} z @returns {{ low: number, high: number }[]}
 */
function solidAt(shape, x, z) {
    return shape.surfaces.map((/** @type {any} */ s) => {
        const /** @type {number[]} */ hits = [];
        for (let i = 0; i < s.length; i += 9) {
            const [ax, , az, bx, , bz, cx, , cz] = s.slice(i, i + 9), area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
            if (Math.abs(area) < 1e-6) {
                continue;
            }
            const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / area, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / area;
            if (u >= 0 && v >= 0 && u + v <= 1) {
                hits.push(u * s[i + 1] + v * s[i + 4] + (1 - u - v) * s[i + 7]);
            }
        }
        return hits.length > 1 ? { low: Math.min(...hits), high: Math.max(...hits) } : null;
    }).filter(Boolean);
}
test("nobody sinks into the stone, not where it reaches past its box and not at a steep edge", () => {
    const field = new Crags.CragField([{ x: 0, y: 0, z: 0, face: 0, size: 1, shape: 3 }], shapes), shape = /** @type {any} */ (field.shapes[3]);
    let stood = 0;
    for (let x = -9; x <= 9; x += 0.7) {
        for (let z = -14; z <= 4; z += 0.7) {
            const tops = solidAt(shape, x, z).map((span) => span.high);
            if (!tops.length) {
                continue;
            }
            const top = Math.max(...tops);
            assert.ok(Math.abs(Number(field.floorAt(x, z, top)) - top) < 1e-6, "sinks at " + x + "/" + z);
            stood++;
        }
    }
    assert.ok(stood > 200, stood + " places");
});
test("the sight ends at the stone one sees and is free beside it", () => {
    const field = new Crags.CragField([{ x: 0, y: 0, z: 0, face: 0, size: 1, shape: 0 }], shapes), shape = /** @type {any} */ (field.shapes[0]);
    let through = 0, stopped = 0;
    for (const b of shape.solids) {
        for (let x = b.x0 + 0.1; x < b.x1; x += 0.25) {
            const y = (b.y0 + b.y1) / 2, free = field.sight(x, y, b.z1 + 3, 0, 0, -1, 6);
            if (free >= 6) {
                through++; continue;
            }
            stopped++;
            /* Up to there the ray is in the open. */
            for (let s = 0; s < free; s += 0.3) {
                assert.ok(!solidAt(shape, x, b.z1 + 3 - s).some((span) => span.low < y - 0.01 && span.high > y + 0.01) || s === 0, "in the stone at " + s + " of " + free);
            }
        }
    }
    assert.ok(stopped > 100 && through < stopped, stopped + " stopped, " + through + " through");
    const top = Number(field.topAt(0, -6));
    assert.equal(field.sight(0, top + 1.55, -6, 0, 1, 0, 20), 20, "nothing above the top");
});
