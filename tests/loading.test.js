"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const app = fs.readFileSync(path.join(__dirname, "../assets/js/game-app.js"), "utf8");

test("the loading screen comes first, the menu only when the island is ready", () => {
  assert.match(html, /<div class="overlay open" id="loadingOverlay"/);
  assert.match(html, /id="loadBar"[^>]*|role="progressbar"/);
  assert.match(html, /<div class="overlay" id="menuOverlay">/);
  assert.doesNotMatch(html, /id="btnStart"[^>]*disabled/);
  assert.doesNotMatch(html, /loadNote/);
  const finish = app.slice(app.indexOf("requestAnimationFrame(frame);"));
  assert.ok(finish.indexOf('loadStep(100, "Bereit!")') <
    finish.indexOf('$("menuOverlay").classList.add("open")'));
  assert.match(app, /function startGame\(\) \{\n  if \(!islandReady\) return;/);
});

test("the bar moves at real generation steps, in order", () => {
  const steps = [...app.matchAll(/await loadStep\((\d+),/g)]
    .map((m) => Number(m[1]));
  assert.ok(steps.length >= 12, "enough steps: " + steps.length);
  // The restart steps (55, 100) sit between the boot steps in file order.
  const bootSteps = steps.filter((pct, i) =>
    !(pct === 55 || (pct === 100 && steps[i - 1] === 55)));
  for (let i = 1; i < bootSteps.length; i++) {
    assert.ok(bootSteps[i] >= bootSteps[i - 1],
      "monotonic: " + bootSteps.join(","));
  }
  assert.equal(steps[steps.length - 1], 100);
  assert.match(app, /async function boot\(\)/);
});

test("restart and island-size changes show the loading screen too", () => {
  assert.match(app, /async function confirmRestart\(\)/);
  assert.match(app, /showLoading\(35, "Neue Insel wird aufgebaut …"\)/);
  assert.match(app, /function navigateToIslandSize\(sizeId\) \{\n  showLoading\(/);
  assert.ok((app.match(/showLoading\(8,/g) || []).length >= 4,
    "every reload path shows the bar");
});
