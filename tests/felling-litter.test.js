"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { SeededRandom } = require("../assets/js/core.js");
const { LitterRules } = require("../assets/js/felling-litter.js");

const tree = (over) => Object.assign({ kind: "leafy", length: 10, crown: 4, leaf: 6, radius: 0.3, total: 4, left: 3, random: SeededRandom.source(7) }, over);

test("a whole trunk leaves nothing, the first cut brings down the crown", () => {
    const whole = LitterRules.plan(tree({ left: 4 }));
    assert.equal(whole.boughs.length + whole.leaves.length + whole.chips.length, 0);
    for (const kind of ["palm", "leafy", "pine"]) {
        const first = LitterRules.plan(tree({ kind }));
        assert.ok(first.boughs.length >= 5 && first.leaves.length > 0 === (kind !== "palm"), kind);
        assert.equal(first.chips.length, 1);
        for (const b of first.boughs) {
            assert.ok(b.along > 3 && b.along < 13 && Math.abs(b.side) < 4, kind + " lies where the crown was");
        }
    }
});

test("the boughs stay where they are with every further cut, chips are added", () => {
    const first = LitterRules.plan(tree()), last = LitterRules.plan(tree({ left: 0 }));
    assert.deepEqual(last.boughs, first.boughs);
    assert.deepEqual(last.leaves, first.leaves);
    assert.equal(last.chips.length, 4);
});

test("it turns brown and thins out until the tree has grown back", () => {
    assert.deepEqual(LitterRules.tint(0), [1, 1, 1]);
    const dry = LitterRules.tint(60);
    assert.ok(dry[0] > dry[1] && dry[1] > dry[2]);
    assert.equal(LitterRules.amount(10), 1);
    assert.ok(LitterRules.amount(60) < 1 && LitterRules.amount(72) >= 0.29);
});
