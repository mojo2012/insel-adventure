"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const PerfMeter = require("../assets/js/perf-meter.js");

test("the test finds what each part of the picture costs", () => {
  const cost = { alles: 20, Schatten: 15, Gras: 18 }, run = new PerfMeter.Test(Object.keys(cost).map((name) => ({ name })));
  const seen = [];
  let drift = 0;
  for (let i = 0; !run.done && i < 5000; i++) {
    if (seen[seen.length - 1] !== run.current.name) seen.push(run.current.name);
    run.add(cost[run.current.name] + (i % 50 === 0 ? 40 : 0) + (drift += 1e-4), 4);
  }
  assert.ok(run.done);
  assert.deepEqual(seen, ["alles", "Schatten", "alles", "Gras", "alles"], "the full picture between all others");
  const result = run.result();
  assert.deepEqual(result.parts.map((p) => p.name), ["Schatten", "Gras"]);
  assert.ok(Math.abs(result.parts[0].saves - 5) < 0.05 && Math.abs(result.parts[1].saves - 2) < 0.05, "hiccups and drift do not count");
  assert.equal(PerfMeter.report(result, ["x"])[2], "  Schatten: 5,0 ms");
});

test("the game offers the meter only when asked", () => {
  const game = require("node:fs").readFileSync(require("node:path").join(__dirname, "../assets/js/game-app.js"), "utf8");
  assert.match(game, /get\("perf"\)\) \(function/);
});
