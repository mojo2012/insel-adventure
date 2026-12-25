"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const PalmNuts = require("../assets/js/palm-nuts.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("a palm gives its ripe nuts one by one and they grow back", () => {
  const nuts = new PalmNuts();
  assert.equal(nuts.left(7, 2, 100), 2);
  assert.ok(nuts.take(7, 2, 100));
  assert.ok(nuts.take(7, 2, 101));
  assert.equal(nuts.take(7, 2, 102), false, "only green ones left");
  assert.equal(nuts.left(8, 2, 102), 2, "other palms are untouched");
  assert.equal(nuts.left(7, 2, 100.5 + PalmNuts.REGROW_HOURS), 1);
  assert.equal(nuts.left(7, 2, 102 + PalmNuts.REGROW_HOURS), 2);
  assert.equal(nuts.picked.size, 0, "nothing left to remember");
  assert.equal(nuts.left(7, 9, 0), PalmNuts.MOST);
  assert.equal(nuts.left(7, 0, 0), 0);
});

test("picked nuts survive saving, broken entries do not", () => {
  const nuts = new PalmNuts(), copy = new PalmNuts();
  nuts.take(3, 4, 10); nuts.take(3, 4, 11); nuts.take(5, 1, 12);
  copy.restore(JSON.parse(JSON.stringify(nuts.serialize())), 12);
  assert.equal(copy.left(3, 4, 12), 2);
  assert.equal(copy.left(5, 1, 12), 0);
  copy.restore([null, ["x", 20], [-1, 20], [4, "y", null, 1e9], [6]], 12);
  assert.equal(copy.picked.size, 0);
  copy.restore(undefined, 12);
  assert.equal(copy.picked.size, 0);
});

test("E harvests on a palm; descending is a separate deliberate control", () => {
  const app = require("./app-source.js").appSource;
  const html = read("index.html");
  // The palm branch comes before the generic tree slide in interact().
  const palmBranch = app.indexOf('climb.tree.type === "palm") harvestPalmNuts()');
  const slideToggle = app.indexOf("climb.slide = !climb.slide");
  assert.ok(palmBranch > 0 && slideToggle > palmBranch);
  // Harvest animation, inventory gain, crown depletion and persistence.
  assert.match(app, /climb\.pick = \{ t: 0, done: false, kind: "palm", dur: 0\.9 \}/);
  assert.match(app, /pickNut\(c\.tree\)/);
  assert.match(app, /showNuts\(palm\);\s+gainItem\("coconut"/);
  assert.match(app, /palmNuts: palmNuts\.serialize\(\)/);
  assert.match(app, /palmNuts\.restore\(/);
  // Standard-German prompt and the no-ripe-nuts message; player stays up.
  assert.match(app, /<b>E<\/b>: Kokosnüsse ernten \(noch /);
  assert.match(app, /<b>E<\/b>: Keine reifen Kokosnüsse/);
  assert.match(app, /Keine reifen Kokosnüsse an dieser Palme/);
  assert.match(app, /<b>S<\/b>: Hinunterklettern · <b>G<\/b>: Auswahl/);
  // G menu and the touch descend button are the deliberate way down.
  assert.match(app, /function openClimbMenu\(\)/);
  assert.match(app, /title: "Kokosnüsse ernten"/);
  assert.match(app, /title: "Hinunterrutschen"/);
  assert.match(html, /id="btnDescend"[^>]*>Hinunterrutschen</);
  assert.match(app, /\$\("btnDescend"\)\.addEventListener\("click"/);
  assert.match(app, /function descendTree\(\)/);
});
