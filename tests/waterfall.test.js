"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const RiverSurface = require("../assets/js/river-surface.js");
const WaterCourse = require("../assets/js/waterfall.js");
const WaterMaterial = require("../assets/js/water-material.js");

/* A river along x, 8 m wide: calm, a chute from 100 to 130, a cliff of 24 m
   at 200 (80 degrees steep), calm again down to the sea. */
function bed(x) {
    return 45 - x * 0.02 - Math.min(Math.max(x - 100, 0), 30) * 0.3 - Math.min(Math.max(x - 200, 0), 4) * 6;
}
function ground(x, z) {
    const side = Math.abs(z), floor = bed(x);
    return side < 4 ? floor : floor + Math.min(side - 4, 6) * 0.5;
}
const path = [];
for (let x = 0; x <= 400; x += 2) {
    path.push({ x, z: 0, bed: bed(x), prog: x / 400 });
}
const rivers = new RiverSurface([{ path, halfAt: () => 4 }], { ground, lakes: [] }).rivers;
const plan = WaterCourse.plan(rivers, { ground }), cliff = plan.sites.find((s) => s.cliff);
const level = (x) => rivers[0].stations.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a).level;

test("the meshes are whole", () => {
    for (const m of plan.meshes) {
        const n = m.position.length / 3;
        assert.ok(m.position.every(Number.isFinite) && m.uv.every(Number.isFinite) && m.aFlow.every(Number.isFinite));
        assert.equal(m.aFlow.length, n * 4);
        assert.equal(m.aSun.length, n * 2);
        assert.ok(m.index.every((i) => i >= 0 && i < n));
    }
});

test("calm water is level, and the bed never shows through the middle", () => {
    const m = plan.meshes[0];
    for (let i = 0; i < m.position.length / 3; i++) {
        const [x, y, z] = m.position.slice(i * 3, i * 3 + 3), [foam, fall, across] = m.aFlow.slice(i * 4);
        if (fall < 0) {
            continue;
        }
        if (x < 90 && Math.abs(across) <= 1) {
            assert.ok(Math.abs(y - level(x)) < 0.1, "level at " + x);
        }
        if (x < 90) {
            assert.ok(foam < 0.3, "quiet at " + x);
        }
        if (Math.abs(z) < 2) {
            assert.ok(y > ground(x, z), "dry at " + x);
        }
    }
});

test("one fall at the cliff, from the river above to the river below", () => {
    assert.equal(plan.sites.filter((s) => s.cliff).length, 1);
    const fall = cliff.falls[0];
    assert.ok(fall.height > 20 && fall.height < 26, "height " + fall.height);
    for (const { points } of fall.paths) {
        const a = points[0], b = points[points.length - 1];
        assert.ok(Math.abs(a.y - level(a.x)) < 0.3, "leaves the lip at " + a.y);
        assert.ok(Math.abs(b.y - fall.foot) < 1, "reaches the foot at " + b.y);
    }
});

test("falling water speeds up, flies free and never goes into the rock", () => {
    for (const { points } of cliff.falls[0].paths) {
        let free = 0;
        points.forEach((p, i) => {
            assert.ok(p.y >= ground(p.x, p.z) - 0.05, "buried at " + p.x);
            assert.ok(p.x < 207, "leaps far beyond the foot");
            if (i) {
                assert.ok(p.y <= points[i - 1].y + 1e-6, "climbs");
            }
            if (p.y > ground(p.x, p.z) + 0.6) {
                free++;
            }
        });
        assert.ok(free > 5, "glued to the rock");
        assert.ok(Math.min(...points.map((p) => p.vy)) < -8, "too slow");
    }
});

test("a chute becomes steps with stones", () => {
    const steps = plan.sites.filter((s) => !s.cliff);
    assert.ok(steps.length && steps.every((s) => s.x > 90 && s.x < 140));
    assert.ok(plan.stones.some((s) => s.x > 98 && s.x < 135));
    assert.ok(plan.stones.every((s) => s.y - s.sy < ground(s.x, s.z)), "a stone hangs in the air");
});

test("no stone where the world says no", () => {
    assert.equal(WaterCourse.plan(rivers, { ground, free: () => false }).stones.length, 0);
});

test("drops start in the air above the ground and are gone when they land", () => {
    const data = WaterCourse.particles(cliff, ground, 400);
    assert.ok(data.count > 350 && data.count < 450);
    let drops = 0, mist = 0;
    for (let i = 0; i < data.count; i++) {
        const [x, y, z] = data.aFrom.slice(i * 4), [vx, vy, vz, life] = data.aVelocity.slice(i * 4);
        assert.ok(life > 0 && Number.isFinite(x + y + z + vx + vy + vz));
        if (data.aLook[i * 4 + 1]) {
            mist++; continue;
        }
        drops++;
        const t = life * 0.85, end = y + vy * t - 4.9 * t * t;
        assert.ok(end > ground(x + vx * t, z + vz * t) - 1.2, "falls through the ground");
    }
    assert.ok(mist < drops / 5, "mist is what costs: keep it scarce");
});

test("the same river gives the same plan, and quality only takes particles away", () => {
    assert.deepEqual(WaterCourse.plan(rivers, { ground }).stones, plan.stones);
    const [low, medium, high] = ["low", "medium", "high"].map((q) => WaterCourse.budget(cliff, q));
    assert.ok(low < medium && medium < high && high <= 900);
});

test("a pit in the bed is crossed on a sill of rock", () => {
    const holed = (x, z) => ground(x, z) - (x > 50 && x < 58 ? 20 : 0);
    const over = WaterCourse.plan(new RiverSurface([{ path, halfAt: () => 4 }], { ground: holed, lakes: [] }).rivers, { ground: holed });
    assert.equal(over.sills.length, 1);
    assert.equal(plan.sills.length, 0);
});

test("a mountain in the west takes the evening sun", () => {
    const open = WaterCourse.daylight(() => 0, 0, 0, 0), west = WaterCourse.daylight((x) => x < -40 ? 60 : 0, 0, 0, 0);
    assert.ok(open[0] < 0 && open[1] > Math.PI);
    assert.ok(west[1] < 2.6 && west[0] < 0);
});

test("the foam texture tiles", () => {
    const n = 64, data = WaterMaterial.lace(n);
    let seam = 0, inside = 0;
    for (let y = 0; y < n; y++) {
        seam += Math.abs(data[(y * n) * 4 + 3] - data[(y * n + n - 1) * 4 + 3]);
        inside += Math.abs(data[(y * n + 30) * 4 + 3] - data[(y * n + 31) * 4 + 3]);
    }
    assert.ok(seam < inside * 2.5 + n, seam + " / " + inside);
});
