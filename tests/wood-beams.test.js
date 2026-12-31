"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
["core.js", "wood-beams.js"].forEach((file) => require("../assets/js/" + file));
const { WoodBeams, GameData } = /** @type {any} */ (globalThis).InselAdventure;
const read = (/** @type {string} */ file) => fs.readFileSync(__dirname + "/../" + file, "utf8");

test("beams shine by day under trees, and cost nothing anywhere else", () => {
    const noon = WoodBeams.strength(1, 0, 1, 5);
    assert.equal(noon, 1);
    assert.ok(WoodBeams.strength(0.5, 0, 1, 5) < noon);
    assert.equal(WoodBeams.strength(0, 0, 1, 5), 0, "in the open");
    assert.equal(WoodBeams.strength(1, 1, 1, 0), 0, "at night");
    assert.equal(WoodBeams.strength(1, 0, 0, 5), 0, "under closed clouds");
});
test("the shader looks up as many points as the table says, and never the player's corner", () => {
    const text = WoodBeams.fragment("vec3 viewPos(vec2 uv) { return vec3(0.0); }");
    assert.match(text, new RegExp("i < " + GameData.light.beams.steps + ";"));
    assert.match(text, /step\(uCorner, max\(at\.x, at\.y\)\)/);
    assert.doesNotMatch(text, /undefined|NaN/);
});
test("beams stay inside the shadowed area, and the page loads them before the atmosphere", () => {
    const reach = Number((read("assets/js/atmosphere.js").match(/SHADOW_REACH = (\d+)/) || [])[1]);
    assert.ok(GameData.light.beams.reach < reach);
    const page = read("index.html");
    assert.ok(page.indexOf("js/wood-beams.js") > page.indexOf("data/light.js") && page.indexOf("js/wood-beams.js") < page.indexOf("js/atmosphere.js"));
});
