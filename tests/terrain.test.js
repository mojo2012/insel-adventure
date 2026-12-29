"use strict";
const test = require("node:test");
const assert = require("node:assert");
require("../assets/js/core.js");
const { TerrainErosion } = require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-places.js");
const { GameConfig, TerrainModel } = require("../assets/js/terrain-model.js");

const terrain = new TerrainModel(new GameConfig("normal"));

function alongTrail(trail, visit) {
    for (let i = 0; i < trail.length - 1; i++) {
        const [ax, az] = trail[i], [bx, bz] = trail[i + 1], length = Math.hypot(bx - ax, bz - az);
        for (let s = 0; s < length; s += 2) {
            visit(ax + (bx - ax) * s / length, az + (bz - az) * s / length, (bx - ax) / length, (bz - az) / length);
        }
    }
}

test("the same island is built every time", () => {
    const again = new TerrainModel(new GameConfig("normal"));
    assert.deepStrictEqual(again.heights, terrain.heights);
    assert.ok(terrain.heights.every(Number.isFinite));
});

test("the player starts on dry, gentle ground by the sea", () => {
    const { x, z } = terrain.spawn, h = terrain.groundHeightAt(x, z);
    assert.ok(h > 0.8 && h < 5, "height " + h);
    assert.ok(terrain.slopeAt(x, z) < 0.3);
});

test("every trail can be walked without climbing or swimming", () => {
    terrain.trails.forEach((trail, index) => alongTrail(trail, (x, z, ux, uz) => {
        const grade = Math.abs(terrain.groundHeightAt(x + ux, z + uz) - terrain.groundHeightAt(x, z));
        assert.ok(grade < 1.55, `trail ${index} grade ${grade} at ${x},${z}`);
        assert.ok(terrain.waterDepthAt(x, z) < 1.3, `trail ${index} under water at ${x},${z}`);
    }));
});

test("streams do not run above the lake they flow into", () => {
    terrain.rivers.forEach((river) => river.path.forEach((p) => terrain.lakes.forEach((lake) => {
        if (Math.hypot(p.x - lake.x, p.z - lake.z) < lake.r * 0.95) {
            assert.ok(p.bed < lake.level, river.name);
        }
    })));
});

test("erosion leaves no hollows and keeps the base level", () => {
    const n = 24, heights = new Float32Array(n * n), fixed = new Uint8Array(n * n);
    for (let c = 0; c < n * n; c++) {
        const x = c % n, z = Math.floor(c / n);
        if (x === 0 || z === 0 || x === n - 1 || z === n - 1) {
            fixed[c] = 1;
        } else {
            heights[c] = 30 + 8 * Math.sin(x * 1.7) * Math.cos(z * 2.3);
        }
    }
    TerrainErosion.erode(heights, fixed, n, { rounds: 20, cutting: 0.05, creep: 0 });
    for (let c = 0; c < n * n; c++) {
        if (fixed[c]) {
            assert.strictEqual(heights[c], 0); continue;
        }
        const around = [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1].map((s) => heights[c + s]);
        assert.ok(Math.min(...around) < heights[c], "hollow at " + c);
    }
});

function riverShape(river) {
    let length = 0, maxStraight = 0, runStart = 0, runHead = null, acc = 0;
    for (let i = 1; i < river.path.length; i++) {
        const dx = river.path[i].x - river.path[i - 1].x;
        const dz = river.path[i].z - river.path[i - 1].z;
        const seg = Math.hypot(dx, dz), head = Math.atan2(dz, dx);
        length += seg; acc += seg;
        if (runHead === null) {
            runHead = head; runStart = acc - seg;
        }
        const turn = Math.abs(Math.atan2(Math.sin(head - runHead), Math.cos(head - runHead)));
        if (turn > 0.052) {
            maxStraight = Math.max(maxStraight, acc - runStart);
            runHead = head; runStart = acc - seg;
        }
    }
    maxStraight = Math.max(maxStraight, acc - runStart);
    const a = river.path[0], b = river.path[river.path.length - 1];
    return { sinuosity: length / Math.hypot(b.x - a.x, b.z - a.z), maxStraight };
}

test("rivers meander instead of running in straight lines", () => {
    terrain.rivers.forEach((river) => {
        const shape = riverShape(river);
        assert.ok(shape.sinuosity >= 1.03,
            `${river.name} sinuosity ${shape.sinuosity.toFixed(3)}`);
        assert.ok(shape.maxStraight <= 140,
            `${river.name} straight run ${Math.round(shape.maxStraight)} m`);
    });
    // The long lowland rivers swing the widest.
    ["Südfluss", "Westfluss", "Seeabfluss", "Vulkanfluss"].forEach((name) => {
        const river = terrain.rivers.find((r) => r.name === name);
        assert.ok(riverShape(river).sinuosity >= 1.09, name);
    });
});

test("river beds only fall downstream and tributaries join their river", () => {
    terrain.rivers.forEach((river) => {
        for (let i = 1; i < river.path.length; i++) {
            assert.ok(river.path[i].bed <= river.path[i - 1].bed + 1e-9,
                `${river.name} bed rises at step ${i}`);
        }
        river.fords.forEach((ford) => {
            const dist = Math.min(...river.path.map((p) => Math.hypot(p.x - ford[0], p.z - ford[1])));
            assert.ok(dist < 12, `${river.name} ford ${dist.toFixed(1)} m from the channel`);
        });
        if (!river.joins) {
            return;
        }
        const main = terrain.rivers.find((r) => r.name === river.joins);
        const mouth = river.path[river.path.length - 1];
        let /** @type {any} */ nearest = null, best = 1e18;
        main.path.forEach((p) => {
            const d = Math.hypot(p.x - mouth.x, p.z - mouth.z);
            if (d < best) {
                best = d; nearest = p;
            }
        });
        assert.ok(best < 6, `${river.name} mouth ${best.toFixed(1)} m from ${main.name}`);
        assert.ok(mouth.bed >= nearest.bed - 0.1 && mouth.bed <= nearest.bed + 1.5,
            `${river.name} mouth bed ${mouth.bed} vs ${main.name} bed ${nearest.bed}`);
    });
});

test("channels are narrow at the source and wider downstream", () => {
    const half = (prog, width) => terrain.riverChannelHalfWidth(
        { valley: 90, ford: 0, prog, width });
    assert.ok(half(0, 1) < half(0.5, 1) && half(0.5, 1) < half(1, 1));
    assert.ok(half(1, 0.62) < half(1, 1), "tributary stays narrower than its main river");
});

test("river water covers the channel without turning into swimming depth", () => {
    terrain.rivers.forEach((river) => {
        if (river.dry) {
            return;
        }
        let samples = 0, covered = 0;
        river.path.forEach((p) => {
            const inLake = terrain.lakes.some((lake) =>
                Math.hypot(p.x - lake.x, p.z - lake.z) < lake.r);
            if (p.bed <= 0.4 || inLake) {
                return;
            }
            samples++;
            if (terrain.waterLevelAt(p.x, p.z) - terrain.groundHeightAt(p.x, p.z) > 0.25) {
                covered++;
            }
            assert.ok(terrain.waterDepthAt(p.x, p.z) <= 0.9,
                `${river.name} depth ${terrain.waterDepthAt(p.x, p.z)} at ${p.x},${p.z}`);
        });
        assert.ok(covered >= samples * 0.95,
            `${river.name} water covers ${covered}/${samples} channel samples`);
    });
});

test("dry bank inside a lake disc is dry land on every island size", () => {
    for (const size of ["small", "normal", "large", "huge"]) {
        const model = new TerrainModel(new GameConfig(size));
        let dry = 0, wet = 0;
        model.lakes.forEach((lake) => {
            for (let x = lake.x - lake.r; x < lake.x + lake.r; x += 7) {
                for (let z = lake.z - lake.r; z < lake.z + lake.r; z += 7) {
                    if (Math.hypot(x - lake.x, z - lake.z) >= lake.r) {
                        continue;
                    }
                    const ground = model.groundHeightAt(x, z);
                    const depth = model.waterDepthAt(x, z);
                    assert.ok(depth >= 0, `${size} negative depth at ${x},${z}`);
                    if (ground > lake.level + 0.3) {
                        dry++;
                        assert.strictEqual(depth, 0, `${size} dry bank depth at ${x},${z}`);
                        assert.strictEqual(model.waterLevelAt(x, z), 0,
                            `${size} dry bank must not report lake level at ${x},${z}`);
                    } else if (ground < lake.level - 0.5) {
                        wet++;
                        assert.ok(depth > 0.4, `${size} lake water depth at ${x},${z}`);
                        assert.strictEqual(model.waterLevelAt(x, z), lake.level);
                    }
                }
            }
        });
        assert.ok(dry > 50 && wet > 50, `${size} dry ${dry} wet ${wet}`);
    }
});

test("lake inflow and outflow meet the lake without a level step", () => {
    for (const size of ["small", "normal", "large", "huge"]) {
        const model = new TerrainModel(new GameConfig(size));
        const lake = model.lakes[0];
        model.rivers.forEach((river) => {
            if (river.dry) {
                return;
            }
            [river.path[0], river.path[river.path.length - 1]].forEach((end) => {
                if (Math.hypot(end.x - lake.x, end.z - lake.z) >= lake.r) {
                    return;
                }
                /* The channel end is below lake level, so the blended ribbon
                   surface and the depth model agree at the transition. */
                assert.ok(end.bed < lake.level, `${size} ${river.name} bed ${end.bed}`);
                assert.ok(model.waterDepthAt(end.x, end.z) > 0,
                    `${size} ${river.name} mouth is wet`);
            });
        });
    }
});

test("swim depth only exists in real water at the lake shore", () => {
    const lake = terrain.lakes[0];
    let swim = 0, wade = 0, dry = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
        for (let r = lake.r * 0.2; r < lake.r * 1.15; r += 4) {
            const x = lake.x + Math.cos(a) * r, z = lake.z + Math.sin(a) * r;
            const depth = terrain.waterDepthAt(x, z);
            const ground = terrain.groundHeightAt(x, z);
            if (depth > 1.32) {
                swim++; assert.ok(ground < lake.level - 1.3);
            } else if (depth > 0.25) {
                wade++;
            } else {
                dry++;
            }
            /* Inside the disc, ground above lake level is dry; outside it
               the inflow river legitimately runs higher than the lake. */
            if (r < lake.r && ground > lake.level) {
                assert.strictEqual(depth, 0);
            }
        }
    }
    assert.ok(swim > 20 && wade > 20 && dry > 20, `swim ${swim} wade ${wade} dry ${dry}`);
});

test("flattening the foot of the cliff wall touches nothing but that strip", () => {
    const model = new TerrainModel(new GameConfig("normal")), before = Float32Array.from(model.heights);
    const changed = model.settleCliffFoot(), row = model.terrainSegments + 1;
    assert.ok(changed.length > 10, "spikes were there");
    const touched = new Set(changed);
    before.forEach((h, i) => {
        if (!touched.has(i)) {
            assert.equal(model.heights[i], h);
        }
    });
    changed.forEach((i) => {
        const x = -model.terrainSize / 2 + (i % row) * model.terrainStep, z = -model.terrainSize / 2 + Math.floor(i / row) * model.terrainStep;
        assert.ok(model.places.cliffFoot(x, z));
        assert.ok(model.heights[i] <= before[i] + 0.01, "only ever lower");
    });
});

test("no single point of a river bed is left far below its surroundings", () => {
    const model = new TerrainModel(new GameConfig("normal")), before = Float32Array.from(model.heights), changed = model.fillRiverPits();
    assert.ok(changed.length > 0 && changed.length < 40, "changed " + changed.length);
    const touched = new Set(changed);
    before.forEach((h, i) => {
        if (touched.has(i)) {
            assert.ok(model.heights[i] > h + 5);
        } else {
            assert.equal(model.heights[i], h);
        }
    });
    assert.equal(model.fillRiverPits().length, 0);
});

test("no sea shows through the banks of a river, on an island of any size", () => {
    for (const size of ["small", "normal", "large"]) {
        const land = new TerrainModel(new GameConfig(size)), row = land.terrainSegments + 1, step = land.terrainStep, half = land.terrainSize / 2;
        land.fillRiverPits();
        const before = Float32Array.from(land.heights), changed = new Set(land.mendRiverShores()), h = land.heights;
        assert.ok(changed.size > 50 && changed.size < 3000, size + ": " + changed.size);
        for (let i = 0; i < h.length; i++) {
            if (!changed.has(i)) {
                assert.equal(h[i], before[i]); continue;
            }
            assert.ok(h[i] > before[i] && h[i] < 4, "only raised, and never high");
        }
        for (let i = row; i < h.length - row; i++) {
            if (h[i] >= 0) {
                continue;
            }
            const x = i % row * step - half, z = Math.floor(i / row) * step - half, river = land.riverInfo(x, z);
            if (!river || river.dry || river.bed < 0.3 || river.bed > 1.5 || land.inLake(x, z, 20)) {
                continue;
            }
            const out = river.dist - land.riverChannelHalfWidth(river);
            assert.ok(out < 0 || out > step * 1.5, `${size}: hole ${h[i].toFixed(1)} beside the river at ${x | 0},${z | 0}`);
        }
    }
});
