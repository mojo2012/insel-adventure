"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const SmoothLook = asset("js/smooth-look.js"), { mouse } = asset("js/data/camera.js").camera;
const FRAME = 1 / 60;

/** Counts of a mouse that moves aslant, one to the side, then one up. @param {number} frames @param {number} every frames between two counts */
function aslant(frames, every) {
    const soft = new SmoothLook(mouse), /** @type {{ x: number, y: number }[]} */ steps = [];
    for (let i = 0; i < frames; i++) {
        if (i % every === 0) {
            soft.add(i / every % 2 ? 0 : 1, i / every % 2 ? 1 : 0);
        }
        steps.push(soft.step(FRAME));
    }
    return steps;
}

test("a slow movement aslant is a line and no staircase", () => {
    const steps = aslant(240, 3).slice(120);
    const /** @type {number[]} */ off = [];
    let x = 0, y = 0;
    for (const step of steps) {
        x += step.x; y += step.y; off.push(x - y);
        assert.ok(Math.max(step.x, step.y) < 0.4, "no picture jumps a whole count: " + step.x + ", " + step.y);
        assert.ok(step.x > 0 && step.y > 0, "both ways in every picture");
    }
    const wide = Math.max(...off) - Math.min(...off);
    assert.ok(wide < 0.6, "from the line by " + wide + " counts, without it by 1");
});

/** Pixels a mouse turns the view on a screen 1080 high. @param {number} counts @param {number} pace counts per second */
function mouseTurn(counts, pace) {
    const soft = new SmoothLook(mouse), pixels = mouse.turn * 540 / Math.tan(29 * Math.PI / 180);
    let way = 0, most = 0, sent = 0;
    for (let t = FRAME; t < counts / pace + 1; t += FRAME) {
        for (; sent < Math.min(counts, Math.floor(t * pace)); sent++) {
            soft.addMouse(1, 0, 1);
        }
        const go = soft.step(FRAME).x * pixels; way += go; most = Math.max(most, go);
    }
    return { each: way / counts, most };
}

test("a slow mouse turns the view about a pixel for each count, a quick one as far as ever", () => {
    const slow = mouseTurn(60, 30), quick = mouseTurn(1000, 1500);
    assert.ok(slow.each > 0.6 && slow.each < 1.4 && slow.most < 1, slow.each + " pixels a count, at most " + slow.most + " in a picture");
    assert.ok(quick.each > 4.7, "" + quick.each);
});

test("the view arrives, however many pictures there are, and a fast turn is there at once", () => {
    for (const dt of [1 / 144, FRAME, 1 / 15]) {
        const soft = new SmoothLook(mouse);
        let x = 0, y = 0;
        soft.add(7, -3);
        for (let t = 0; t < 0.6; t += dt) {
            const go = soft.step(dt); x += go.x; y += go.y;
        }
        assert.ok(Math.abs(x - 7) < 1e-9 && Math.abs(y + 3) < 1e-9, x + ", " + y);
    }
    const fast = new SmoothLook(mouse);
    fast.add(60, 0);
    assert.ok(fast.step(FRAME).x > 60 * 0.7);
});

test("what is left is forgotten when a dialog opens", () => {
    const soft = new SmoothLook(mouse);
    soft.add(10, 10); soft.stop();
    assert.deepEqual(soft.step(FRAME), { x: 0, y: 0 });
});
