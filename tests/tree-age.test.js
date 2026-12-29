"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { TreeAgeRules, TreeSpacingRules } = require("../assets/js/core.js");

test("age classes from sapling to ancient giant", () => {
    assert.equal(TreeAgeRules.ageFor(0.05, 0.5).ageClass, "sapling");
    assert.equal(TreeAgeRules.ageFor(0.30, 0.5).ageClass, "half");
    assert.equal(TreeAgeRules.ageFor(0.70, 0.5).ageClass, "mature");
    assert.equal(TreeAgeRules.ageFor(0.95, 0.5).ageClass, "large");
    assert.equal(TreeAgeRules.ageFor(0.99, 0.5).ageClass, "huge");
    assert.equal(TreeAgeRules.ageFor(1.11, 0.5).ageClass, "huge");
    assert.equal(TreeAgeRules.ageFor(1.12, 0.5).ageClass, "ancient");
});

test("ancient giants reach about twice the old maximum size", () => {
    const oldMax = TreeAgeRules.ageFor(1.11, 1).factor;
    const newMax = TreeAgeRules.ageFor(1.3, 1).factor;
    assert.ok(oldMax <= 2.31, "old max factor " + oldMax);
    assert.ok(newMax >= 1.85 * oldMax, "new max factor " + newMax);
    assert.ok(newMax <= 2.05 * oldMax, "new max factor " + newMax);
    // Streamed heights follow the factor: leafy base 11.5 m, pine 14 m.
    assert.ok(11.5 * newMax * 1.08 > 50, "ancient leafy height");
    assert.ok(14 * newMax * 1.08 > 60, "ancient pine height");
    assert.ok(11.5 * oldMax * 1.08 < 30, "old leafy maximum");
});

test("ancient giants are rare in the roll distribution", () => {
    let ancient = 0, huge = 0, total = 0;
    // Deterministic sweep with the callers' roll mix: a uniform roll
    // plus grove noise * 0.22 (value noise, roughly normal with a
    // standard deviation near 0.35, so the term's is near 0.077).
    let seed = 123456789;
    const rand = () => {
        seed = Math.imul(seed ^ seed >>> 15, 2246822519);
        seed ^= seed >>> 13;
        return (seed >>> 0) / 4294967296;
    };
    for (let i = 0; i < 60000; i++) {
        const u = Math.max(rand(), 1e-9), v = rand();
        const normal = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        const grove = Math.max(-0.22, Math.min(0.22, normal * 0.077));
        const age = TreeAgeRules.ageFor(rand() + grove, rand());
        total++;
        if (age.ageClass === "ancient") {
            ancient++;
        }
        if (age.ageClass === "huge") {
            huge++;
        }
    }
    assert.ok(ancient / total < 0.01, "ancient share " + ancient / total);
    assert.ok(ancient > 0, "some ancient giants exist");
    assert.ok(huge > ancient, "huge veterans stay more common");
});

test("ancient proportions stay coherent, not just stretched", () => {
    const mature = 1, ancient = 4.4;
    const width = TreeAgeRules.trunkWidthFactor(ancient) /
    TreeAgeRules.trunkWidthFactor(mature);
    const crown = TreeAgeRules.crownFactor(ancient) /
    TreeAgeRules.crownFactor(mature);
    // Trunk and crown grow with the giant, but slower than height.
    assert.ok(width > 1.5 && width < 2.2, "trunk width factor " + width);
    assert.ok(crown > 1.25 && crown < 1.8, "crown factor " + crown);
    // Continuous at the old maximum: no jump in proportions.
    assert.ok(Math.abs(TreeAgeRules.trunkWidthFactor(2.3) -
    TreeAgeRules.trunkWidthFactor(2.31)) < 0.01);
    assert.ok(Math.abs(TreeAgeRules.crownFactor(2.3) -
    TreeAgeRules.crownFactor(2.31)) < 0.01);
});

test("felling an ancient giant takes long and yields much wood", () => {
    assert.ok(TreeAgeRules.hitsFor(4.4, 6) >= 24);
    assert.ok(TreeAgeRules.hitsFor(4.4, 8) >= 32);
    assert.ok(TreeAgeRules.woodFor(4.4, 10) >= 60);
    assert.ok(TreeAgeRules.woodFor(4.4, 12) >= 72);
    assert.equal(TreeAgeRules.hitsFor(0.2, 6), 1);
});

test("ancient giants claim a wide clearing", () => {
    const matureRoom = TreeSpacingRules.radiusFor(12, "broadleaf");
    const ancientRoom = TreeSpacingRules.radiusFor(55, "broadleaf");
    const ancientPineRoom = TreeSpacingRules.radiusFor(67, "pine");
    assert.ok(ancientRoom > matureRoom * 3, "leafy room " + ancientRoom);
    assert.ok(ancientPineRoom > 8, "pine room " + ancientPineRoom);
    // Palms keep their modest spacing at the beach.
    assert.ok(TreeSpacingRules.radiusFor(16, "palm") < 2.5);
});
