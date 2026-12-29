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
const lead = (land) => {
    for (let z = 5; z < 34; z += 0.8) {
        for (let k = 0; k < 4; k++) {
            land.trenches.dig(0, z);
        }
    }
};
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

test("a trench through the bank leads water down to the sea in a bed of its own", () => {
    const land = island();
    lead(land);
    done(land);
    assert.equal(land.courses.streams.length, 1);
    const s = land.courses.streams[0];
    assert.ok(s.end.sea, "ends in the sea");
    assert.ok(s.length > 90, "length " + s.length);
    s.path.forEach((p, i) => i && assert.ok(p.bed <= s.path[i - 1].bed + 1e-9, "the bed only falls"));
    s.stations.forEach((p, i) => i && assert.ok(p.level <= s.stations[i - 1].level + 1e-9, "so does the water"));
    assert.ok(s.stations[0].level <= s.from.level);
    let wet = 0;
    s.stations.forEach((p) => {
        const y = land.surface.levelAt(p.x, p.z); if (y !== null && y > land.ground(p.x, p.z)) {
            wet++;
        }
    });
    assert.ok(wet > s.stations.length * 0.9, wet + " of " + s.stations.length + " wet");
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
    assert.ok(seconds > 15 && seconds < 120, "took " + seconds);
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
        for (let k = 0; k < 5; k++) {
            land.trenches.fill(0, z);
        }
    }
    done(land);
    assert.equal(land.courses.changed, false);
    assert.equal(land.surface.levelAt(80, 0), level);
    assert.equal(land.trenches.depthAt(0, 80), 0, "the bed is gone too");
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
