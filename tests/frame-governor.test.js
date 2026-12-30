"use strict";
const test = require("node:test");
const assert = require("node:assert");
require("../assets/js/frame-governor.js");
const { FrameGovernor } = globalThis.InselAdventure;

/** Runs a machine whose frame time depends on scale and level; returns what was asked for. */
function run(governor, seconds, frameTime) {
    const asked = [];
    let level = 0;
    for (let t = 0; t < seconds;) {
        const dt = frameTime(governor.scale, level);
        t += dt;
        const change = governor.add(dt);
        if (change) {
            asked.push(change);
        }
        if (change === "level") {
            level++;
        }
        if (change === "restore") {
            level--;
        }
    }
    return { asked, level };
}

test("a fast machine is left alone", () => {
    const g = new FrameGovernor(), r = run(g, 120, () => 1 / 60);
    assert.deepStrictEqual([r.asked, g.scale], [[], 1]);
});
test("too many pixels: fewer of them until it runs at 60, scenery untouched", () => {
    const g = new FrameGovernor(), r = run(g, 60, (s) => Math.max(1 / 60, 0.021 * s * s));
    assert.ok(g.scale < 1 && g.scale >= 0.8, "scale " + g.scale);
    assert.strictEqual(r.level, 0);
});
test("going back up becomes rarer when it was too early", () => {
    const g = new FrameGovernor(), r = run(g, 600, (s) => (s > 0.95 ? 0.021 : 1 / 60));
    assert.ok(r.asked.length < 16, "changes " + r.asked.length);
});
test("where pixels do not matter they are given back and the scenery gets simpler", () => {
    const g = new FrameGovernor(), r = run(g, 40, (_s, level) => (level ? 1 / 60 : 0.028));
    assert.deepStrictEqual([r.level, g.scale], [1, 1]);
});
test("a screen with 30 frames per second keeps the good picture", () => {
    const g = new FrameGovernor(), r = run(g, 120, () => 1 / 30);
    assert.deepStrictEqual([r.level, g.scale], [0, 1]);
});
/** What the player gets when the browser waits for the screen to refresh. */
const shown = (work) => Math.ceil(work * 60 - 1e-6) / 60;
test("exactly 30 frames because of the refresh: goes down until it runs at 60", () => {
    for (const work of [0.018, 0.022, 0.030]) {
        const g = new FrameGovernor(), r = run(g, 40, (s) => shown(work * (0.15 + 0.85 * s * s)));
        assert.strictEqual(r.level, 0, "work " + work);
        assert.ok(g.scale < 1, "work " + work + " scale " + g.scale);
        assert.ok(work * (0.15 + 0.85 * g.scale ** 2) <= 1 / 60, "still slow at " + work);
    }
});
test("scenery that is too much at 30 frames gets simpler and stays so", () => {
    const g = new FrameGovernor(), r = run(g, 120, (_s, level) => shown(level ? 0.012 : 0.024));
    assert.strictEqual(r.level, 1);
    assert.ok(!r.asked.includes("restore"));
});
test("no more than about three million pixels, never less than one per point", () => {
    const ratio = FrameGovernor.pixelRatio;
    assert.strictEqual(ratio(1, 1200, 800), 1);
    assert.strictEqual(ratio(2, 1000, 700), 1.6);
    assert.ok(Math.abs(ratio(2, 1512, 900) ** 2 * 1512 * 900 - 3e6) < 1);
    assert.strictEqual(ratio(2, 2560, 1440), 1);
});
test("without a simpler level left it is content", () => {
    const g = new FrameGovernor();
    let asked = 0;
    for (let t = 0; t < 200; t += 1 / 20) {
        if (g.add(1 / 20) === "level") {
            asked++; g.settle();
        }
    }
    assert.strictEqual(asked, 1);
});
test("pauses do not count", () => {
    const g = new FrameGovernor();
    for (let i = 0; i < 50; i++) {
        assert.strictEqual(g.add(3), null);
    }
});
test("low and medium draw fewer pixels than the screen has, high and small screens all", () => {
    const share = FrameGovernor.share, big = 2000 * 1400;
    assert.strictEqual(share("high", big, 1), 1);
    assert.strictEqual(share("low", 844 * 390, 0.64), 1);
    assert.ok(Math.abs(share("medium", big, 1) ** 2 - 0.6) < 0.01);
    assert.ok(share("low", big, 1) < share("medium", big, 1));
    assert.ok(share("low", 1280 * 800, 1) <= share("medium", 1280 * 800, 1));
});
test("a large screen is not drawn with more than three million pixels either", () => {
    const share = FrameGovernor.share, screen = 3777 * 2014;
    assert.ok(Math.abs(share("high", screen, 1) ** 2 * screen - 3e6) < 1);
    assert.ok(share("medium", screen, 1) < share("high", screen, 1));
    assert.ok(share("low", screen, 1) <= share("medium", screen, 1));
});
test("a slow machine draws still fewer, but never less than a quarter", () => {
    const share = FrameGovernor.share;
    assert.ok(share("medium", 3e6, 0.8) < share("medium", 3e6, 1));
    for (const level of ["low", "medium", "high"]) {
        assert.ok(share(level, 3e6, 0.1) >= 0.5);
    }
});
