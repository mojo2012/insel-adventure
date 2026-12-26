"use strict";
/* Collecting has its own button everywhere interacting has one: F on the
   keyboard (rebindable, in the settings), a collect button on touch and
   LT on a gamepad. The prompt lights the button that applies. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("the collect button sits with the action button and is wired", () => {
  const html = read("index.html");
  assert.ok(html.includes('id="btnCollect"'), "collect button in the page");
  assert.ok(html.indexOf('id="btnCollect"') < html.indexOf('id="btnAct"'),
    "collect above the action button");
  const input = read("assets/js/player-input.js");
  assert.ok(input.includes('$("btnCollect").addEventListener("pointerdown"'));
  assert.ok(input.includes('holdPress("collectTouch")'), "holding it repeats");
  assert.ok(input.includes('isBound("collect", e.code)'), "its own key");
  assert.ok(!input.includes('isBound("eat"'), "no eat key any more");
  assert.ok(input.includes("tapped(6)"), "LT collects on a gamepad");
  assert.ok(input.includes("tapped(3)) eat()"), "Y still eats on a gamepad");
  const app = require("./app-source.js").appSource;
  assert.ok(app.includes("collect: actions.collect"), "the game hands collect to the input");
  assert.ok(app.includes("isCollect: actions.isCollect"), "and the prompt knows collectibles");
});

test("the prompt names the bound keys and lights the right button", () => {
  const prompt = read("assets/js/interaction-prompt.js");
  assert.ok(prompt.includes('$("btnCollect")'));
  assert.ok(prompt.includes('boundCode("collect")'));
  assert.ok(prompt.includes('boundCode("interact")'));
  assert.ok(prompt.includes("collectBtn.classList.toggle(\"ready\""));
  assert.ok(prompt.includes("actBtn.classList.toggle(\"ready\", !collectable)"));
});

test("the choice menu no longer collects", () => {
  const menu = read("assets/js/action-menu.js");
  assert.ok(!menu.includes("collect(node)"), "no collecting a node from G");
  assert.ok(!menu.includes("collectFishTrap(trapHere)"), "no emptying the trap from G");
  assert.ok(menu.includes("repairFishTrap(trapHere)"), "repairing stays in G");
  assert.ok(menu.includes("takeFishTrap(trapHere)"), "packing up stays in G");
});

test("holding F repeats through collect, holding E through interact", () => {
  const work = read("assets/js/work-moves.js");
  assert.ok(work.includes("game.actions.isCollect(S.nearAction)"));
  assert.ok(work.includes("game.actions.collect(source)"));
  assert.ok(work.includes("repeatAct(holdState.sources.mouse"));
});
