"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/player-animation.js");
require("../assets/js/hold-action.js");
const WorkMoves = require("../assets/js/work-moves.js");

/* A figure at the origin facing +z, on flat ground, nothing in the way. */
function setup(interact) {
    const S = {
        px: 0, pz: 0, face: 0, speedNow: 0, swimming: false, grounded: true,
        tools: { equipped: "axe" }
    };
    const game = {
        terrain: { slopeAt: () => 0 },
        S,
        parts: {}, sfx: { hammer() {} },
        closeOtherDialogs() {}, dialogsChanged() {}, refreshRail() {},
        crafting: {}, buildMenu: {}, stopPlacing() {},
        hunting: { bowDrawing: () => false },
        findOpen: () => false,
        actions: { use: interact || (() => {}) },
        resting: { endResting() {} },
        input: null,
        movement: { movePlayer: (x, z) => ({ x, z }) },
        prompt: { nearestInteract() {} }
    };
    return { S, work: WorkMoves.create(game) };
}

/* Steps the action at 60 fps; wanting may be a function of the frame. */
function run(work, seconds, wanting) {
    const frames = Math.round(seconds * 60);
    for (let i = 0; i < frames && work.playerAction; i++) {
        work.stepAction(1 / 60, typeof wanting === "function" ? wanting(i) : !!wanting);
    }
}

test("tool use turns the figure to its target before the swing lands", () => {
    const { S, work } = setup();
    let /** @type {any} */ hitFace = null;
    /* Tree 60 degrees to the side, already at standing distance. */
    const tx = Math.sin(1.05) * 1.1, tz = Math.cos(1.05) * 1.1;
    work.beginAction("chop", { x: tx, z: tz, r: 0.3 }, () => {
        hitFace = S.face;
    });
    run(work, 3);
    assert.ok(hitFace !== null, "impact happened");
    const toward = Math.atan2(tx, tz);
    /* The chop stance turns a little right of the trunk, so the bit comes
       in from the side; what matters is the figure turned to the tree. */
    assert.ok(hitFace > toward - 0.55 && hitFace < toward,
        "turned to the tree at impact: face " + hitFace.toFixed(2) + ", tree at " + toward.toFixed(2));
});

test("the turn is smooth, not a snap", () => {
    const { S, work } = setup();
    work.beginAction("smash", { x: 1.0, z: 0.2, r: 0.4, stay: true }, () => {});
    work.stepAction(1 / 60, false);
    assert.ok(Math.abs(S.face) < 0.12, "one frame turns only a little: " + S.face.toFixed(3));
    run(work, 2);
    assert.ok(Math.abs(S.face - Math.atan2(1.0, 0.2)) < 0.2, "and settles facing the stone");
});

test("too far inside the action range: steps closer, then swings", () => {
    const { S, work } = setup();
    let /** @type {any} */ hitAt = null;
    work.beginAction("chop", { x: 0, z: 3.2, r: 0.3 }, () => {
        hitAt = Math.hypot(S.px, S.pz - 3.2);
    });
    const before = Math.hypot(S.px, S.pz - 3.2);
    run(work, 4);
    assert.ok(hitAt !== null, "impact happened");
    assert.ok(hitAt < before - 1.2, "stepped from " + before.toFixed(2) + " m to " + hitAt.toFixed(2) + " m");
    assert.ok(hitAt > 0.7, "but does not walk into the trunk: " + hitAt.toFixed(2) + " m");
});

test("the approach eases in and out instead of teleporting or sliding", () => {
    const { S, work } = setup();
    work.beginAction("chop", { x: 0, z: 3.2, r: 0.3 }, () => {});
    let last = S.pz, fastest = 0, /** @type {any} */ firstStep = null;
    for (let i = 0; i < 240 && work.playerAction && !work.playerAction.done; i++) {
        work.stepAction(1 / 60, false);
        const moved = Math.abs(S.pz - last);
        if (firstStep === null && moved > 0) {
            firstStep = moved;
        }
        fastest = Math.max(fastest, moved * 60);
        last = S.pz;
    }
    assert.ok(firstStep < 0.02, "starts gently: " + firstStep.toFixed(3) + " m in the first frame");
    assert.ok(fastest < 2.6, "never faster than a brisk step: " + fastest.toFixed(2) + " m/s");
});

test("fresh movement input cancels the approach before the impact", () => {
    const { work } = setup();
    let hits = 0;
    work.beginAction("chop", { x: 0, z: 3.2, r: 0.3 }, () => {
        hits++;
    });
    run(work, 0.3, false);
    run(work, 2, true);
    assert.equal(work.playerAction, null, "action cancelled");
    assert.equal(hits, 0, "no impact after cancelling");
});

test("movement already held when E was pressed does not cancel", () => {
    const { work } = setup();
    let hits = 0;
    work.beginAction("chop", { x: 0, z: 3.2, r: 0.3 }, () => {
        hits++;
    });
    run(work, 4, true);
    assert.equal(hits, 1, "walking up and pressing E still works");
});

test("letting go and pressing again cancels, even mid-swing before impact", () => {
    const { work } = setup();
    let hits = 0;
    work.beginAction("chop", { x: 0, z: 1.1, r: 0.3 }, () => {
        hits++;
    });
    run(work, 0.2, true);
    run(work, 0.1, false);
    run(work, 2, true);
    assert.equal(work.playerAction, null, "action cancelled");
    assert.equal(hits, 0, "no impact after cancelling");
});

test("standing too close steps back a little, facing the target", () => {
    const { S, work } = setup();
    let /** @type {any} */ hitAt = null;
    work.beginAction("smash", { x: 0, z: 0.55, r: 0.4 }, () => {
        hitAt = Math.abs(S.pz - 0.55);
    });
    run(work, 4);
    assert.ok(hitAt !== null && hitAt > 0.8, "backed off to " + (hitAt && hitAt.toFixed(2)) + " m");
    assert.ok(Math.abs(S.face) < 0.35, "still facing the stone");
});

test("a click works from where the player stands, E steps up", () => {
    for (const source of ["mouse", undefined]) {
        let hits = 0;
        const made = setup(() => made.work.beginAction("chop", { x: 0, z: 2.6, r: 0.3 }, () => {
            hits++;
        }));
        made.work.act(source);
        run(made.work, 4);
        assert.equal(hits, 1);
        assert.equal(made.S.pz === 0, source === "mouse", "stands still only with the mouse");
    }
});

test("work begun without the mouse steps up again after a click", () => {
    const made = setup();
    made.work.act("mouse");
    made.work.beginAction("chop", { x: 0, z: 2.6, r: 0.3 }, null);
    run(made.work, 4);
    assert.ok(made.S.pz > 0.5);
});

test("once the blow has landed other work may begin, the same work is asked for again", () => {
    const { work } = setup();
    const swing = () => {
        work.beginAction("chop", { x: 0, z: 1.1, r: 0.3 }, () => {}); work.playerAction.kind = "chop";
    };
    swing();
    assert.equal(work.actionBusy("door"), true, "not in the middle of the swing");
    work.playerAction.done = true;
    assert.equal(work.actionBusy("chop"), true);
    assert.equal(work.playerAction.again, true);
    assert.equal(work.actionBusy("door"), false);
    assert.equal(work.playerAction, null);
});
