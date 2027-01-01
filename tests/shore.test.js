"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const { theIsland } = require("./island.js");
asset("islands/home/planting.js");
const { stoneOf } = asset("js/shingle.js");
const { planted: LIST, shore: RULES } = /** @type {any} */ (globalThis).InselAdventure.GameData;

/** All stones of some squares. @param {any} layer @param {number} height @param {number} gravel @returns {any[]} */
function strew(layer, height, gravel) {
    const out = [], beach = { height: () => height, gravel: () => gravel };
    for (let ix = -30; ix < 30; ix++) {
        for (let iz = -30; iz < 30; iz++) {
            const stone = stoneOf(layer, 0, ix, iz, beach);
            if (stone) {
                out.push(stone);
            }
        }
    }
    return out;
}

test("many loose stones lie on gravel, few on sand, none far up or deep down", () => {
    RULES.shingle.forEach((/** @type {any} */ layer) => {
        const gravel = strew(layer, 1, 1), sand = strew(layer, 1, 0);
        assert.ok(gravel.length > 10 * sand.length && sand.length > 20, gravel.length + " and " + sand.length);
        assert.equal(strew(layer, 9, 1).length + strew(layer, -4, 1).length, 0);
        assert.ok(gravel.every((one) => one.size >= layer.size[0] && one.size <= layer.size[1]));
        const small = gravel.filter((one) => one.size < (layer.size[0] + layer.size[1]) / 2);
        assert.ok(small.length > gravel.length / 2, "small ones are more frequent");
    });
});

test("a stone lies there again when one comes back, dark where the waves reach", () => {
    const [layer] = RULES.shingle, place = (/** @type {any} */ one) => [one.x, one.y, one.z, one.size];
    assert.deepEqual(strew(layer, 1, 1).map(place), strew(layer, 1, 1).map(place));
    assert.ok(strew(layer, 0.1, 1).every((one) => one.wet) && strew(layer, 1, 1).every((one) => !one.wet));
});

test("rocks of the shore stand by the sea, all along the coast, and leave room where one starts", () => {
    const land = theIsland(), around = new Set(), groups = LIST.filter((/** @type {any} */ group) => group.way === "shoreBlock");
    let count = 0;
    groups.forEach((/** @type {any} */ { at }) => {
        for (let i = 0; i < at.length; i += 4) {
            const [x, z, size] = at.slice(i, i + 3), angle = Math.atan2(z, x);
            assert.ok(Math.abs(land.coastRadius(angle) - Math.hypot(x, z)) < 60, x + ", " + z);
            assert.ok(size > 1 && size < 6);
            assert.ok(Math.hypot(x - land.spawn.x, z - land.spawn.z) > 9 + size);
            around.add(Math.floor(angle / Math.PI * 12)); count++;
        }
    });
    assert.ok(count > 3000);
    assert.equal(around.size, 24);
});
