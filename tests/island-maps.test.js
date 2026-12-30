"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const zlib = require("node:zlib");

const tool = require("../tools/island-maps.js");
["soil", "soft-ground"].forEach((name) => require("../assets/js/" + name + ".js"));
const IA = /** @type {any} */ (globalThis).InselAdventure, { IslandMaps, GameConfig, TerrainModel, GameData, PlantCover, Soil, SoftGround } = IA;
const RANGE = GameData.world.ground;

/** The island from its files, with other ground or other spots if wanted. @param {{ maps?: any, spots?: any }} [other] */
function painted(other) {
    ["maps", "spots"].forEach((name) => require("../assets/islands/home/" + name + ".js"));
    const { maps, spots } = GameData;
    Object.assign(GameData, other);
    const land = new TerrainModel(new GameConfig(GameConfig.ISLAND));
    Object.assign(GameData, { maps, spots });
    return land;
}

test("a map comes out of its pack as it went in, however steep it is", () => {
    const greys = Uint16Array.from({ length: 49 }, (_none, i) => [0, 65535, 10000, 10001, 9000, 300, 65535][i * 5 % 7] || 0);
    assert.deepEqual(IslandMaps.unpack(IslandMaps.pack({ points: 7, greys })), { points: 7, greys });
    const { packed } = IslandMaps.pack({ points: 7, greys });
    assert.throws(() => IslandMaps.unpack({ points: 8, packed }), /too early/);
    assert.throws(() => IslandMaps.unpack({ points: 6, packed }), /more points/);
});

test("a grey is a centimetre, and what is out of range is cut off", () => {
    const greys = IslandMaps.greys([-100, 0, 12.344, 9999, -9999], RANGE);
    assert.deepEqual([...greys], [0, 10000, 11234, 65535, 0]);
    const back = IslandMaps.heights(IslandMaps.pack({ points: 2, greys: greys.slice(0, 4) }), RANGE);
    assert.ok(Math.abs(back[2] - 12.34) < 1e-4);
});

test("the picture is read whatever filter a program saved it with", () => {
    const greys = Uint16Array.from({ length: 25 }, (_none, i) => i * 7919 % 65536), picture = { points: 5, greys };
    assert.deepEqual(tool.read(tool.png([picture])), [picture]);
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
    const grey = tool.png([picture]), head = Buffer.from(grey.subarray(0, 33)), data = zlib.deflateSync(raw), length = Buffer.alloc(4);
    head[25] = 2;
    length.writeUInt32BE(data.length);
    assert.deepEqual(tool.read(Buffer.concat([head, length, Buffer.from("IDAT"), data, Buffer.alloc(4)])), [picture]);
    head[24] = 8;
    assert.throws(() => tool.read(Buffer.concat([head, length, Buffer.from("IDAT"), data, Buffer.alloc(4)])), /16 bit/);
});

test("the page gets the maps as they are in the pictures (node tools/island-maps.js)", () => {
    assert.ok(fs.readFileSync(tool.PACKED, "utf8") === tool.packed(tool.pictures()), "maps.js is older than a picture beside it");
});

test("a picture with 8 bit is good enough for how dense something is, one with 16 is read as well", () => {
    const greys = Uint16Array.from({ length: 25 }, (_none, i) => i * 10), picture = { points: 5, greys };
    assert.deepEqual(tool.read(tool.png([picture], 8), 8), [picture]);
    assert.deepEqual(tool.read(tool.png([{ points: 5, greys: greys.map((grey) => grey * 257) }]), 8), [picture]);
    assert.throws(() => tool.read(tool.png([picture], 8)), /16 bit/);
    assert.throws(() => tool.read(tool.png([picture], 8), 8, "soil.png", 3), /soil.png has to be in colours/);
    const colours = [picture, { points: 5, greys: greys.map((grey) => 255 - grey) }, picture];
    assert.deepEqual(tool.read(tool.png(colours, 8), 8, "soil.png", 3), colours);
});

test("between the points of a picture it goes evenly from one to the other", () => {
    const shades = new IslandMaps.Shades(IslandMaps.pack({ points: 3, greys: Uint16Array.from([0, 0, 0, 0, 255, 0, 0, 0, 51]) }), 10);
    assert.equal(shades.at(0, 0), 1);
    assert.equal(shades.at(5, 0), 0.5);
    assert.ok(Math.abs(shades.at(10, 10) - 0.2) < 1e-9);
    assert.ok(Math.abs(shades.at(500, 500) - 0.2) < 1e-9, "beyond the edge it stays as at the edge");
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
    const { points, greys } = IslandMaps.unpack(GameData.maps.ground), at = 300 * points + 400;
    greys[at] = 40000;
    const land = painted({ maps: { ground: IslandMaps.pack({ points, greys }) } }), step = land.terrainStep, half = land.terrainSize / 2;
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

test("forest grows where it is painted, but never on a place", () => {
    const plain = painted(), points = PlantCover.forestPoints(plain), white = IslandMaps.pack({ points, greys: new Uint16Array(points * points).fill(255) });
    const land = painted({ maps: { ...GameData.maps, forest: white, tallGrass: undefined } }), place = land.places.find("village")[0];
    assert.equal(land.forestMaskAt(0, 0), 1);
    assert.equal(land.forestMaskAt(place.x, place.z), 0);
    assert.equal(land.cover.tallGrassAt(0, 0), 0, "nothing grows without a picture");
});

test("the ground is made of what is painted, whatever such a place usually has", () => {
    const land = painted(), at = 353 * 352, { points } = GameData.maps.snow;
    const all = (/** @type {number} */ grey) => IslandMaps.pack({ points, greys: new Uint16Array(points * points).fill(grey) });
    const { snow, meadow } = withMaps(() => new Soil(land).paintedAt(at), { snow: all(255), meadow: all(51) });
    assert.deepEqual([snow, meadow], [1, 0.2]);
    const soil = withMaps(() => new Soil(land), { snow: undefined }), sea = soil.usual(soil.spot(0));
    assert.equal(soil.paintedAt(at).snow, 0, "none without a picture");
    assert.deepEqual([sea.meadow, sea.loose, sea.scree], [0, 0.9, 0]);
});

test("mud lies where it is painted, but not where a place needs the ground", () => {
    const land = painted(), { points } = GameData.maps.mud, all = { mud: IslandMaps.pack({ points, greys: new Uint16Array(points * points).fill(255) }) };
    const place = land.places.find("village")[0], ground = withMaps(() => SoftGround.onIsland(land, (/** @type {number} */ x) => x < 500), all);
    assert.equal(ground.at(-300, 300).mud, 1);
    assert.equal(ground.at(place.x, place.z).mud, 0);
    assert.equal(ground.at(520, 0).mud, 0, "kept free by the game");
});

/** Does something with other maps. @template T @param {() => T} work @param {any} other @returns {any} */
function withMaps(work, other) {
    const { maps } = GameData;
    GameData.maps = { ...maps, ...other };
    try {
        return work();
    } finally {
        GameData.maps = maps;
    }
}
