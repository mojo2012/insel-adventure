"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Tips = require("../assets/js/tooltips.js");
const Minimap = require("../assets/js/minimap.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("the tooltip slip stays on screen and flips below near the top", () => {
    assert.deepEqual(Tips.place(200, 60, 500, 300, 1000, 800), { left: 400, top: 226 });
    assert.equal(Tips.place(200, 60, 500, 40, 1000, 800).top, 58, "below the point near the top");
    assert.equal(Tips.place(200, 60, 30, 300, 1000, 800).left, 8, "clamped at the left edge");
    assert.equal(Tips.place(200, 60, 990, 300, 1000, 800).left, 792, "clamped at the right edge");
    assert.ok(Tips.place(200, 60, 500, 790, 1000, 800).top <= 800 - 60 - 8, "clamped at the bottom");
});

test("picking a mark takes the nearest one with a tip, inside the radius", () => {
    const marks = [
        { px: 100, py: 100, tip: { title: "Dorf" } },
        { px: 120, py: 100, tip: { title: "Mine" } },
        { px: 105, py: 100, tip: null },
    ];
    assert.equal(Tips.pick(marks, 118, 100, 30).tip.title, "Mine");
    assert.equal(Tips.pick(marks, 100, 100, 30).tip.title, "Dorf", "the tipless mark is skipped");
    assert.equal(Tips.pick(marks, 300, 300, 30), null, "nothing far away");
});

test("every discovered place explains itself in plain German", () => {
    const places = {
        village: /Fischerdorf/,
        fortress: /Bergfestung/,
        ship: /gestrandetes Schiff/,
        secondWreck: /gestrandetes Schiff/,
        sunTemple: /Tempel/,
        cave: /Höhle im Fels/,
        cliffCave2: /Höhle im Fels/,
        cave2: /See tief in der Höhle/,
        cave1: /Grab/,
        mine: /Mine mit Gleisen/,
        circle: /Kreis aus aufgerichteten Steinen/,
        lighthouse: /Leuchtturm/,
        volcano: /Vulkan mit seinem Krater/,
        lake: /große See/,
        peak: /hoher Felsen/,
        giantTree: /riesiger Baum/,
        arch1: /Bogen aus Fels/,
    };
    for (const [name, text] of Object.entries(places)) {
        const tip = Minimap.sightTip(name);
        assert.ok(tip.title.length > 2, name + " has a title");
        assert.match(tip.text, text, name);
    }
    assert.equal(Minimap.sightTip("secondWreck").title, "zweites Wrack");
    for (const symbol of ["house", "fire", "well", "work", "bed", "chest", "trap", "plant", "pond"]) {
        const tip = Minimap.ownTip(symbol, "");
        assert.ok(tip.title && tip.text, symbol + " explains itself");
    }
});

test("map marks carry tooltips; hover, tap and long-press show them", () => {
    const map = require("./app-source.js").spoken(read("assets/js/minimap.js"));
    assert.match(map, /if \(lm\.found\) \{\s*tip = sightTip\(lm\.id\);/, "discovered places get a tip");
    assert.match(map, /else if \(debug\) \{[\s\S]*?Noch nicht entdeckt/, "undiscovered places only in debug, and the tip says so");
    assert.match(map, /tip: ownTip\(symbol, text\)/, "own buildings get a tip");
    assert.match(map, /addEventListener\("pointermove"[\s\S]*?showMarkTip/, "mouse hover");
    assert.match(map, /Tips\.longPress\(\$\("mapCanvas"\)/, "touch long-press");
    assert.match(map, /lastPointerType !== "mouse" && showMarkTip/, "touch tap on a mark");
    assert.match(map, /swallowMapClick\(\)\) \{\s*return/, "long-press release sets no waypoint");
    const html = require("./page-source.js").html;
    assert.ok(html.indexOf("assets/js/tooltips.js") < html.indexOf("assets/js/minimap.js"), "tips load before the map");
    assert.ok(html.indexOf("assets/js/tooltips.js") < html.indexOf("assets/js/inventory-panel.js"), "tips load before the belt");
});

test("tool belt slots show name, key and short use, by hover and long-press", () => {
    const panel = require("./app-source.js").spoken(read("assets/js/inventory-panel.js"));
    assert.match(panel, /title: tool\.label \+ " · " \+ toolKey\(type\), text: InselAdventure\.sentences\(tool\.desc/, "name, key, use");
    assert.match(panel, /title: "Hand · Taste 0"/, "the hand explains itself too");
    assert.match(panel, /addEventListener\("mouseenter", show\)/, "hover");
    assert.match(panel, /addEventListener\("focus", show\)/, "keyboard focus");
    assert.match(panel, /Tips\.longPress\(el, show\)/, "touch long-press");
    assert.match(panel, /if \(swallow\(\)\) \{\s*return;/, "long-press does not equip");
    assert.match(panel, /el\.title = [^;]*title: tip\.title/, "accessible title");
    assert.match(panel, /setAttribute\("aria-label", el\.title\)/, "accessible label");
});
