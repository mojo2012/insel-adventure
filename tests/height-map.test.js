"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const zlib = require("node:zlib");

const tool = require("../tools/height-map.js");
const IA = /** @type {any} */ (globalThis).InselAdventure, { HeightMap, GameConfig, TerrainModel, GameData } = IA;
const RANGE = GameData.world.ground;

/** The island from its files, with other ground or other spots if wanted. @param {{ ground?: any, spots?: any }} [other] */
function painted(other) {
    ["ground", "spots"].forEach((name) => require("../assets/islands/home/" + name + ".js"));
    const { ground, spots } = GameData;
    Object.assign(GameData, other);
    const land = new TerrainModel(new GameConfig(GameConfig.ISLAND));
    Object.assign(GameData, { ground, spots });
    return land;
}

test("a map comes out of its pack as it went in, however steep it is", () => {
    const greys = Uint16Array.from({ length: 49 }, (_none, i) => [0, 65535, 10000, 10001, 9000, 300, 65535][i * 5 % 7] || 0);
    assert.deepEqual(HeightMap.unpack(HeightMap.pack({ points: 7, greys })), { points: 7, greys });
    const { packed } = HeightMap.pack({ points: 7, greys });
    assert.throws(() => HeightMap.unpack({ points: 8, packed }), /too early/);
    assert.throws(() => HeightMap.unpack({ points: 6, packed }), /more points/);
});

test("a grey is a centimetre, and what is out of range is cut off", () => {
    const greys = HeightMap.greys([-100, 0, 12.344, 9999, -9999], RANGE);
    assert.deepEqual([...greys], [0, 10000, 11234, 65535, 0]);
    const back = HeightMap.heights(HeightMap.pack({ points: 2, greys: greys.slice(0, 4) }), RANGE);
    assert.ok(Math.abs(back[2] - 12.34) < 1e-4);
});

test("the picture is read whatever filter a program saved it with", () => {
    const greys = Uint16Array.from({ length: 25 }, (_none, i) => i * 7919 % 65536), picture = { points: 5, greys };
    assert.deepEqual(tool.read(tool.png(picture)), picture);
    /* Colours with 16 bit, one row for each of the five filters. */
    const wide = 5 * 6, rows = Buffer.alloc(5 * wide), raw = Buffer.alloc(5 * (wide + 1));
    greys.forEach((grey, i) => [0, 2, 4].forEach((c) => rows.writeUInt16BE(c ? 77 : grey, i * 6 + c)));
    const at = (/** @type {number} */ y, /** @type {number} */ i) => y < 0 || i < 0 ? 0 : rows[y * wide + i] || 0;
    for (let y = 0; y < 5; y++) {
        raw[y * (wide + 1)] = y;
        for (let i = 0; i < wide; i++) {
            const a = at(y, i - 6), b = at(y - 1, i), c = i < 6 ? 0 : at(y - 1, i - 6), p = a + b - c;
            const near = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
            raw[y * (wide + 1) + 1 + i] = at(y, i) - ([0, a, b, a + b >> 1, near][y] || 0);
        }
    }
    const grey = tool.png(picture), head = Buffer.from(grey.subarray(0, 33)), data = zlib.deflateSync(raw), length = Buffer.alloc(4);
    head[25] = 2;
    length.writeUInt32BE(data.length);
    assert.deepEqual(tool.read(Buffer.concat([head, length, Buffer.from("IDAT"), data, Buffer.alloc(4)])), picture);
    head[24] = 8;
    assert.throws(() => tool.read(Buffer.concat([head, length, Buffer.from("IDAT"), data, Buffer.alloc(4)])), /16 bit/);
});

test("the page gets the ground as it is in the picture (node tools/height-map.js)", () => {
    assert.ok(fs.readFileSync(tool.PACKED, "utf8") === tool.packed(fs.readFileSync(tool.PICTURE)), "ground.js is older than ground.png");
});

test("the island stands on the painted ground, and nothing mends it any more", () => {
    const land = painted(), before = Float32Array.from(land.heights);
    assert.equal(land.painted, true);
    land.finishGround();
    assert.deepEqual(land.heights, before);
    assert.ok(land.groundHeightAt(land.spawn.x, land.spawn.z) > 0.5, "one starts on dry land");
    for (const place of land.places.list) {
        assert.ok(place.inGround, place.id + " has its spot in spots.js");
    }
    assert.equal(new TerrainModel(new GameConfig("small")).painted, false, "other sizes are calculated");
});

test("what is painted is the ground one walks on", () => {
    painted();
    const { points, greys } = HeightMap.unpack(GameData.ground), at = 300 * points + 400;
    greys[at] = 40000;
    const land = painted({ ground: HeightMap.pack({ points, greys }) }), step = land.terrainStep, half = land.terrainSize / 2;
    assert.ok(Math.abs(land.groundHeightAt(400 * step - half, 300 * step - half) - 300) < 0.01);
});

test("a place that is not in spots.js finds its spot and shapes the ground there", () => {
    painted();
    const spots = { ...GameData.spots };
    delete spots.colliery;
    const land = painted({ spots }), before = Float32Array.from(land.heights), changed = land.places.open(), place = land.places.find("colliery")[0];
    assert.equal(place.inGround, false);
    assert.ok(Math.hypot(place.x - GameData.spots.colliery.x, place.z - GameData.spots.colliery.z) < 250);
    changed.forEach((/** @type {number} */ i) => assert.notEqual(land.heights[i], before[i]));
});
