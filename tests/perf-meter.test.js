"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const PerfMeter = require("../assets/js/perf-meter.js");

test("the test finds what each part of the picture costs", () => {
    const cost = { alles: 20, Schatten: 15, Gras: 18 }, run = new PerfMeter.Test(Object.keys(cost).map((name) => ({ name })));
    const seen = [];
    let drift = 0;
    for (let i = 0; !run.done && i < 5000; i++) {
        if (seen[seen.length - 1] !== run.current.name) {
            seen.push(run.current.name);
        }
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
    const game = require("./app-source.js").appSource;
    assert.match(game, /get\("perf"\);\s*\}\)\(\)\) \{\s*togglePerf\(\)/);
    assert.match(game, /"KeyP" && e\.shiftKey/);
});
test("hiding the plate ends a running test and brings back what it left out", () => {
    const node = () => ({ appendChild() {}, addEventListener() {} }), said = [];
    const meter = new PerfMeter({ host: Object.assign(node(), { ownerDocument: { createElement: node, addEventListener() {} } }),
        cases: [{ name: "Gras", off() {
            said.push("off");
        }, on() {
            said.push("on");
        } }], facts: () => [], hold(runs) {
            said.push(runs);
        }, finished() {} });
    meter.start();
    while (!said.includes("off")) {
        meter.measure(() => {}, 1, 16);
    }
    meter.toggle(false);
    assert.deepEqual(said, [true, "off", "on", false]);
    assert.equal(meter.box.hidden, true);
    meter.toggle(true);
    assert.equal(meter.box.hidden, false);
    assert.equal(meter.test, null);
});
test("on WebGPU the next picture waits until the one before is finished", async () => {
    const node = () => ({ appendChild() {}, addEventListener() {} });
    let drawn = 0, /** @type {any} */ finish = null;
    const meter = new PerfMeter({ host: Object.assign(node(), { ownerDocument: { createElement: node, addEventListener() {} } }), cases: [], facts: () => [], hold() {},
        finished: () => new Promise((done) => {
            finish = done;
        }) });
    const draw = () => {
        drawn++;
    };
    meter.start();
    meter.measure(draw, 1, 16); meter.measure(draw, 1, 16);
    assert.equal(drawn, 1);
    assert.equal(meter.test.count, 0);
    finish(); await null; await null;
    assert.equal(meter.test.count, 1);
    meter.measure(draw, 1, 16);
    assert.equal(drawn, 2);
});
