"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const Tracks = require("../assets/js/tracks.js");

const DRY = { mud: 0, mire: 0, bog: 0, gravel: 0 };

test("only snow and wet ground take a print", () => {
    assert.equal(Tracks.groundFor(0, DRY), null);
    assert.equal(Tracks.groundFor(0, { ...DRY, gravel: 1 }), null);
    assert.equal(Tracks.groundFor(1, DRY).ground, "snow");
    assert.equal(Tracks.groundFor(0, { ...DRY, mud: 0.8, bog: 0.1 }).ground, "mud");
    assert.equal(Tracks.groundFor(0, { ...DRY, mud: 0.2, bog: 0.7 }).ground, "bog");
    assert.equal(Tracks.snowShare([0.95, 0.96, 0.96], 10), 0, "pale sand at the sea is no snow");
    assert.equal(Tracks.snowShare([0.95, 0.96, 0.96], 190), 1);
});

test("prints last a few minutes, longest in snow", () => {
    for (const ground of Object.values(Tracks.GROUNDS)) {
        assert.ok(ground.life >= 120 && ground.life <= 600);
    }
    assert.ok(Tracks.GROUNDS.snow.life > Tracks.GROUNDS.bog.life);
});

test("each stride sets down the left and the right foot once, at any frame rate", () => {
    for (const frames of [7, 24, 61]) {
        const walker = new Tracks.Walker(), steps = [];
        for (let i = 0; i <= frames * 4; i++) {
            steps.push(...walker.step({ phase: (i / frames) % 1, walking: true, grounded: true }));
        }
        assert.equal(steps.join(""), "LRLRLRLR", frames + " pictures a stride");
    }
});

test("standing and flying leave nothing, landing leaves both feet", () => {
    const walker = new Tracks.Walker(), still = { phase: 0.3, walking: true, grounded: true };
    walker.step(still);
    assert.deepEqual(walker.step(still), []);
    assert.deepEqual(walker.step({ phase: 0.3, walking: false, grounded: false }), []);
    assert.deepEqual(walker.step(still), ["L", "R"]);
    assert.deepEqual(walker.step(still), []);
});

test("crawling lays a trail without gaps, rounded off at both ends", () => {
    const trail = new Tracks.Trail(), pieces = [];
    for (let i = 0; i <= 100; i++) {
        pieces.push(...trail.step(Math.sin(i / 40) * 2, i * 0.02));
    }
    pieces.push(...trail.end());
    assert.deepEqual(pieces.map((p) => p.cap), [true, ...pieces.slice(2).map(() => false), true]);
    const laid = pieces.slice(1, -1), end = (p, way) => [p.x + Math.sin(p.face) * p.size * way, p.z + Math.cos(p.face) * p.size * way];
    laid.slice(1).forEach((piece, i) => {
        const [ax, az] = end(laid[i], 0.5), [bx, bz] = end(piece, -0.5);
        assert.ok(Math.hypot(ax - bx, az - bz) < 1e-9);
        assert.ok(Math.abs(piece.from - laid[i].from - laid[i].size) < 1e-9);
    });
    assert.deepEqual(trail.end(), []);
});

test("a jump to another place does not draw a trail across the island", () => {
    const trail = new Tracks.Trail();
    trail.step(0, 0);
    assert.deepEqual(trail.step(300, 40), []);
    assert.deepEqual(trail.end(), []);
});
