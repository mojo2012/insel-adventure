"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("completing the last job clears the progress panel at once", () => {
    /* Regression: a rope stuck at 97 % / noch 1 s. updateCrafting
       only refreshed the panel on a 0.12 s timer while work remained;
       when the last job finished between two refreshes, the queue was
       empty, nothing was "changed" any more and the stale bar stayed.
       Completion itself must refresh, for every kind of job. */
    const crafting = read("assets/js/crafting.js");
    const complete = crafting.slice(crafting.indexOf("function completeCraftJob"),
        crafting.indexOf("function buildingGhost"));
    assert.match(complete, /refreshCraftPanel\(true\)/,
        "completion refreshes the panel immediately");
    const update = crafting.slice(crafting.indexOf("function updateCrafting"),
        crafting.indexOf("function craftWaitLabel"));
    assert.match(update, /craftQueue\.shift\(\);\s*completeCraftJob\(job\);/,
        "the finished job leaves the queue before completing");
    /* The large build already refreshed on completion; keep it. */
    const large = crafting.slice(crafting.indexOf("function completeLargeBuild"),
        crafting.indexOf("function updateCooking"));
    assert.match(large, /refreshCraftPanel\(true\)/);
});

test("a waiting job keeps saying what it waits for between rebuilds", () => {
    const crafting = read("assets/js/crafting.js");
    assert.match(crafting, /function craftWaitLabel\(job\)/);
    const { places } = require("../assets/js/core.js").Catalogs;
    assert.equal(places.forge.wait, "wartet an der Schmiede");
    assert.equal(places.smokehouse.wait, "wartet am Räucherofen");
    /* The in-place progress update carries the waiting label too,
       instead of overwriting it with a bare "noch X s". */
    assert.match(crafting, /label: craftWaitLabel\(craftQueue\[0\]\)/);
});
