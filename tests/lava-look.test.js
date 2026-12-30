"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
// @ts-ignore
require("../assets/js/lava-look.js");

const { LavaLook, GameData } = /** @type {any} */ (globalThis).InselAdventure, look = GameData.lavaLook;

const root = path.join(__dirname, "..");

test("both pictures of the crust are packed into one, with the slope of the skin", () => {
    const size = 4, plates = new Uint8Array(size * size * 4), crust = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
        plates[i * 4] = i; crust[i * 4] = i % size === 1 ? 255 : 0;       // a ridge along the second column
    }
    const out = LavaLook.pack(plates, crust, size);
    assert.equal(out.length, size * size * 4);
    assert.equal(out[5 * 4], 5);
    assert.equal(out[5 * 4 + 1], 255);
    assert.ok(out[4 * 4 + 2] > 128, "rises towards the ridge");
    assert.ok(out[6 * 4 + 2] < 128, "falls behind it");
    assert.equal(out[5 * 4 + 3], 128, "level along it");
    assert.equal(out[7 * 4 + 2], 128, "the picture goes on over its edge");
});

test("heat opens the cracks, and red shines the most", () => {
    assert.ok(look.open[0] < look.open[1]);
    assert.ok(look.hot[0] > look.hot[1] && look.hot[1] > look.hot[2]);
    for (const flow of [look.lake, look.stream, look.pool, look.fall]) {
        assert.ok(flow.beat > 0 && flow.tile[0] > 0 && flow.tile[1] > 0);
        /* Further, and the two copies would show plates torn apart. */
        assert.ok(flow.rush * flow.beat < flow.tile[1] / 2);
    }
    assert.ok(look.stream.drift > 0 && look.fall.drift > 0 && !look.lake.drift && !look.pool.drift);
});

test("the pictures come before the lava, and that before all that draws it", () => {
    const page = fs.readFileSync(path.join(root, "index.html"), "utf8");
    /** @param {string} name */
    const at = (name) => page.indexOf("assets/js/" + name + '"');
    assert.match(fs.readFileSync(path.join(root, "assets/js/lava-textures.js"), "utf8"), /plates: "data:image\/webp;base64,[\s\S]*crust: "data:image\/webp;base64,/);
    assert.ok(at("data/lava-look.js") > 0 && at("lava-textures.js") > 0 && at("lava-textures.js") < at("lava-look.js"));
    for (const user of ["fire-temple.js", "volcano-lava.js", "lava-contact.js", "game-app.js"]) {
        assert.ok(at("lava-look.js") < at(user), user);
    }
});
