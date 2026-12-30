"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
["core.js", "atmosphere.js"].forEach((file) => require("../assets/js/" + file));
const { GameData } = /** @type {any} */ (globalThis).InselAdventure;
const read = (/** @type {string} */ file) => fs.readFileSync(__dirname + "/../" + file, "utf8");

test("the look of the light comes from its table, which the page loads first", () => {
    const page = read("index.html");
    for (const user of ["atmosphere.js", "nature-models.js"]) {
        assert.ok(page.indexOf("data/light.js") > 0 && page.indexOf("data/light.js") < page.indexOf("js/" + user), user);
        assert.match(read("assets/js/" + user), /GameData\.light/);
    }
});
test("shade is cooler than sunlight, and the tops of crowns are brighter than their undersides", () => {
    const { shade, sunny } = GameData.light.grade, { above, below } = GameData.light.leaves;
    assert.ok(shade[2] > shade[0] && sunny[0] > sunny[2]);
    assert.ok(above.every((/** @type {number} */ n, /** @type {number} */ i) => n > below[i]));
});
test("light passed on in a crown stays weaker than sun shining through it", () => {
    const { towards, turned, passed } = GameData.light.leaves;
    for (const i of [0, 1, 2]) {
        assert.ok(passed[i] < turned[i] && turned[i] < towards.light[i]);
    }
});
