"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
["core.js", "nature-models.js"].forEach((file) => require("../assets/js/" + file));
const { bleedLeaves } = /** @type {any} */ (globalThis).InselAdventure.NatureModels.textureTools;

/** A row of pixels, each red, green, blue, opacity. */
const row = (/** @type {number[][]} */ ...pixels) => new Uint8Array(pixels.flat());
const colour = (/** @type {Uint8Array} */ data, /** @type {number} */ x) => Array.from(data.slice(x * 4, x * 4 + 3));

test("the pale or dark edge of a leaf takes the colour of the leaf, its outline stays", () => {
    const data = row([40, 80, 20, 255], [250, 250, 250, 120], [0, 0, 0, 0], [0, 0, 0, 0]);
    bleedLeaves(data, 4, 1);
    for (let x = 0; x < 4; x++) {
        assert.deepEqual(colour(data, x), [40, 80, 20]);
    }
    assert.deepEqual([3, 7, 11, 15].map((i) => data[i]), [255, 120, 0, 0]);
});
test("every edge follows the leaf next to it, not the average of the whole picture", () => {
    const data = row([200, 0, 0, 255], [9, 9, 9, 0], [9, 9, 9, 0], [0, 200, 0, 255]);
    bleedLeaves(data, 4, 1);
    assert.deepEqual(colour(data, 1), [200, 0, 0]);
    assert.deepEqual(colour(data, 2), [0, 200, 0]);
});
test("a picture without any leaf stays as it is, whatever its size", () => {
    const data = new Uint8Array(3 * 5 * 4).fill(7);
    bleedLeaves(data, 3, 5);
    assert.ok(data.every((v) => v === 7));
});
