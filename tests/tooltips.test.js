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
    "das verlassene Fischerdorf": /Fischerdorf/,
    "die Bergfestung": /Bergfestung/,
    "das Wrack der Morgenstern": /gestrandetes Schiff/,
    "das zweite Wrack im Nordwesten": /gestrandetes Schiff/,
    "der Sonnentempel": /Tempel/,
    "eine versteckte Höhle": /Höhle im Fels/,
    "die Höhlen im großen Kliff": /Höhle im Fels/,
    "der Höhlensee": /See tief in der Höhle/,
    "ein vergessenes Grab": /Grab/,
    "die alte Mine": /Mine mit Gleisen/,
    "der Steinkreis": /Kreis aus aufgerichteten Steinen/,
    "der Leuchtturm an der Nordküste": /Leuchtturm/,
    "der Vulkan mit Krater": /Vulkan mit seinem Krater/,
    "der große See": /große See/,
    "der Berggipfel": /hoher Felsen/,
    "der Riesenbaum": /riesiger Baum/,
    "das Felsentor": /Bogen aus Fels/,
  };
  for (const [name, text] of Object.entries(places)) {
    const tip = Minimap.sightTip(name);
    assert.ok(tip.title.length > 2, name + " has a title");
    assert.match(tip.text, text, name);
  }
  assert.equal(Minimap.sightTip("das zweite Wrack im Nordwesten").title, "zweites Wrack");
  for (const symbol of ["house", "fire", "well", "work", "bed", "chest", "trap", "plant", "pond"]) {
    const tip = Minimap.ownTip(symbol, "");
    assert.ok(tip.title && tip.text, symbol + " explains itself");
  }
});

test("map marks carry tooltips; hover, tap and long-press show them", () => {
  const map = read("assets/js/minimap.js");
  assert.match(map, /if \(lm\.found\) tip = sightTip\(lm\.name\);/, "discovered places get a tip");
  assert.match(map, /else if \(debug\) \{[\s\S]*?Noch nicht entdeckt/, "undiscovered places only in debug, and the tip says so");
  assert.match(map, /tip: ownTip\(symbol, text\)/, "own buildings get a tip");
  assert.match(map, /addEventListener\("pointermove"[\s\S]*?showMarkTip/, "mouse hover");
  assert.match(map, /Tips\.longPress\(\$\("mapCanvas"\)/, "touch long-press");
  assert.match(map, /lastPointerType !== "mouse" && showMarkTip/, "touch tap on a mark");
  assert.match(map, /swallowMapClick\(\)\) return/, "long-press release sets no waypoint");
  const html = read("index.html");
  assert.ok(html.indexOf("assets/js/tooltips.js") < html.indexOf("assets/js/minimap.js"), "tips load before the map");
  assert.ok(html.indexOf("assets/js/tooltips.js") < html.indexOf("assets/js/inventory-panel.js"), "tips load before the belt");
});

test("tool belt slots show name, key and short use, by hover and long-press", () => {
  const panel = read("assets/js/inventory-panel.js");
  assert.match(panel, /title: tool\.label \+ " · " \+ toolKey\(type\), text: tool\.desc/, "name, key, use");
  assert.match(panel, /title: "Hand · Taste 0"/, "the hand explains itself too");
  assert.match(panel, /addEventListener\("mouseenter", show\)/, "hover");
  assert.match(panel, /addEventListener\("focus", show\)/, "keyboard focus");
  assert.match(panel, /Tips\.longPress\(el, show\)/, "touch long-press");
  assert.match(panel, /if \(swallow\(\)\) return;/, "long-press does not equip");
  assert.match(panel, /el\.title = tip\.title/, "accessible title");
  assert.match(panel, /setAttribute\("aria-label", el\.title\)/, "accessible label");
});
