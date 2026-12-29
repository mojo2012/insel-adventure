"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
["core", "climb-holds"].forEach((name) => require("../assets/js/" + name + ".js"));
const { ClimbHolds, HoldRays } = /** @type {any} */ (globalThis).InselAdventure;

/** @typedef {(x: number, y: number, z: number) => number} Depth */
/** A wall as ClimbHolds feels it. depth above 0: inside the rock. @param {Depth} depth */
const wall = (depth) => ({ radius: 0, feel: (/** @type {number[]} */ ...ray) => HoldRays.march(depth, ...ray) });
/** Flat, 0.4 m before the climber, who looks along +z. @type {Depth} */
const flat = (_x, _y, z) => z - 0.4;

/** Climbs for some seconds; calls look(seen, frame, before) after every step. @param {any} on @param {{ up?: number, side?: number, time?: number }} way @param {(seen: any, frame: any, before: any) => void} look */
function climb(on, { up = 0, side = 0, time = 3 }, look) {
    const holds = new ClimbHolds(), dt = 1 / 60;
    let before = null;
    for (let t = 0; t < time; t += dt) {
        const frame = { x: side * t, y: 5 + up * t, z: 0, face: 0, lean: 0 }, seen = holds.update(dt, frame, on);
        look(seen, frame, before);
        before = { seen, frame };
    }
    return holds;
}
const LIMBS = ["handL", "handR", "footL", "footR"];

test("a hold stays where it is while the body moves past, and two limbs always hold", () => {
    for (const way of [{ up: 0.8 }, { up: -0.8 }, { side: 0.5 }, { up: 1.3 }]) {
        let least = 4, reached = 0;
        climb(wall(flat), way, (seen, frame, before) => {
            if (!before) {
                return;
            }
            const still = LIMBS.filter((l) => Math.hypot(seen[l].at.x + frame.x - before.seen[l].at.x - before.frame.x, seen[l].at.y + frame.y - before.seen[l].at.y - before.frame.y, seen[l].at.z - before.seen[l].at.z) < 1e-6).length;
            least = Math.min(least, still);
            if (still < 4) {
                reached++;
            }
        });
        assert.ok(least >= 2, JSON.stringify(way) + ": only " + least + " limbs hold");
        assert.ok(reached > 20, JSON.stringify(way) + ": they do reach for the next hold");
    }
});
test("hands stay between chest and full reach, feet below the hips", () => {
    climb(wall(flat), { up: 1.3 }, (seen) => {
        for (const l of ["handL", "handR"]) {
            assert.ok(seen[l].at.y > 1.0 && seen[l].at.y < 1.95, l + " at " + seen[l].at.y);
        }
        for (const l of ["footL", "footR"]) {
            assert.ok(seen[l].at.y > -0.15 && seen[l].at.y < 0.8, l + " at " + seen[l].at.y);
        }
        assert.ok(seen.handL.at.x > 0 && seen.handR.at.x < 0, "the arms do not cross");
    });
});
test("long calm reaches: far ahead with the hand, about one a second", () => {
    const lean = 0.55, on = wall((_x, y, z) => (z - 0.4 / Math.cos(lean) - y * Math.tan(lean)) * Math.cos(lean));
    const holds = new ClimbHolds(), limb = holds.limbs.handL, v = 0.65, seconds = 10;
    let reaches = 0, top = 0, /** @type {any} */ hold = null;
    for (let i = 0; i < seconds * 60; i++) {
        const y = v * i / 60 * Math.cos(lean), seen = holds.update(1 / 60, { x: 0, y, z: y * Math.tan(lean), face: 0, lean }, on);
        if (hold && limb.hold !== hold) {
            reaches++;
        }
        hold = limb.hold;
        top = Math.max(top, seen.handL.at.y);
    }
    assert.ok(reaches / seconds < 0.9, reaches + " reaches in " + seconds + " s");
    assert.ok(top > 1.7, "the hand gets up to " + top);
});
test("whoever hangs still does not fidget", () => {
    const places = new Set();
    climb(wall(flat), {}, (seen) => places.add(LIMBS.map((l) => seen[l].at.y.toFixed(4)).join()));
    assert.equal(places.size, 1);
});
test("hands lie on the stone wherever it is, also around a corner", () => {
    /* Rock only to the left of x = -0.1, and leaning back. */
    const on = wall((x, y, z) => Math.min(z - 0.4 - (y - 6) * 0.2, x + 0.1));
    const seen = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, on);
    for (const l of ["handL", "handR"]) {
        assert.ok(seen[l].at.x > -0.11, l + " beside the rock: " + seen[l].at.x);
        assert.ok(seen[l].n.z < -0.9, l + " faces the climber");
        const deep = 0.4 + (seen[l].at.y + 0.085 - 1) * 0.2;
        assert.ok(Math.abs(seen[l].at.z + 0.028 - deep) < 0.02, l + " at " + seen[l].at.z + " of " + deep);
    }
});
test("the body follows the rock: near before a wall, bent where it leans over", () => {
    const far = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall((_x, _y, z) => z - 0.7));
    const near = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall(flat));
    assert.ok(Math.abs(far.hips - near.hips - 0.3) < 0.02);
    const roof = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall((_x, y, z) => z - (y > 6.1 ? 0.35 : 0.6)));
    assert.ok(roof.pitch < near.pitch, "leans back below rock that juts out");
});
test("feet stand on a ledge rather than against the wall", () => {
    /* Below y = 5.3 the rock comes 0.15 closer. */
    const seen = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall((_x, y, z) => y < 5.3 ? z - 0.35 : z - 0.5));
    for (const l of ["footL", "footR"]) {
        assert.ok(seen[l].n.y > 0.8 && Math.abs(seen[l].at.y - 0.39) < 0.03, l + " at " + seen[l].at.y);
    }
});
test("nobody hangs like a frog: one foot is low while the other steps high", () => {
    const first = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall(flat));
    assert.ok(Math.abs(first.footL.at.y - first.footR.at.y) > 0.15, "already when the climb begins");
    assert.ok(first.footR.at.y > first.footL.at.y && first.handL.at.y > first.handR.at.y, "the left hand goes with the right foot");
    let straight = 1;
    climb(wall(flat), { up: 0.8 }, (seen) => {
        straight = Math.min(straight, seen.footL.at.y, seen.footR.at.y);
    });
    assert.ok(straight < 0.18, "a leg is stretched before it steps on: " + straight);
});
test("the hips stay further from a slope than from a wall, and the knees know their room", () => {
    const lean = 0.55, at = { x: 0, y: 5, z: 0, face: 0 };
    const steep = new ClimbHolds().update(1 / 60, { ...at, lean: 0 }, wall(flat));
    const slope = new ClimbHolds().update(1 / 60, { ...at, lean }, wall((_x, y, z) => (z - 0.4 / Math.cos(lean) - (y - 5) * Math.tan(lean)) * Math.cos(lean)));
    assert.ok(steep.hips - slope.hips > 0.1, steep.hips + " and " + slope.hips);
    for (const seen of [steep, slope]) {
        assert.ok(Math.abs(seen.footL.room - 0.4) < 0.02, "stone before the knee at " + seen.footL.room);
    }
});
test("a foot does not stretch for stone out of reach: the leg hangs", () => {
    /* Below the hips the rock is 0.9 m further in. */
    const seen = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall((_x, y, z) => z - (y < 6 ? 1.1 : 0.3)));
    for (const l of ["footL", "footR"]) {
        assert.ok(seen[l].n === null && seen[l].at.y < 0.25, l + " at " + seen[l].at.y);
    }
    assert.ok(seen.handL.n);
});
test("without rock hands wait near the body, and a trunk is held around", () => {
    const none = new ClimbHolds().update(1 / 60, { x: 0, y: 5, z: 0, face: 0, lean: 0 }, wall(() => -1));
    for (const l of LIMBS) {
        assert.ok(none[l].n === null && none[l].at.z < 0.5);
    }
    const trunk = new ClimbHolds().update(1 / 60, { x: 3, y: 5, z: 2, face: 1, lean: 0.1 }, { radius: 0.2, feel: null });
    assert.ok(trunk.handL.n.x > 0.5 && trunk.handR.n.x < -0.5, "palms from both sides");
});
test("rays find the first face that looks at them, and nothing from inside", () => {
    const face = [-1, -1, 2, 0, 1, 2, 1, -1, 2], behind = [-1, -1, 1, 1, -1, 1, 0, 1, 1];
    const hit = HoldRays.strike(face.concat(behind), 0, 0, 0, 0, 0, 1, 5);
    assert.equal(hit.far, 2);
    assert.ok(hit.nz < -0.99);
    assert.equal(HoldRays.strike(face, 0, 0, 0, 0, 0, 1, 1.5), null);
    assert.equal(HoldRays.march(flat, 0, 0, 1, 0, 0, 1, 1), null);
});

test("on a ladder every hand and foot takes a rung", () => {
    ["entity", "abilities", "tree-gear"].forEach((name) => require("../assets/js/" + name + ".js"));
    const { TreeGear } = /** @type {any} */ (globalThis).InselAdventure;
    /* It leans away along +z, whoever climbs it looks that way. */
    const at = { a: -Math.PI / 2, x: 0, y: 0, z: 0, tx: 0, ty: 5, tz: 1 }, rungs = TreeGear.rungs(at), lean = Math.atan(1 / 5);
    assert.ok(rungs.length > 12);
    const holds = new ClimbHolds();
    for (let i = 0; i < 160; i++) {
        const y = 0.4 + i / 60, seen = holds.update(1 / 60, { x: 0, y, z: y / 5 - 0.35, face: 0, lean }, { feel: null, rungs });
        assert.equal(seen.footL.room, null, "the knees go between the rungs");
    }
    holds.all.forEach((/** @type {any} */ limb) => {
        const lies = Math.min(...rungs.map((/** @type {any} */ r) => Math.hypot(r.y - (limb.hold.at.y + (limb.hand ? 0.085 : -0.11)), r.z - limb.hold.at.z - (limb.hand ? 0 : 0.10))));
        assert.ok(lies < 0.11, (limb.hand ? "hand " : "foot ") + limb.side + " is " + lies.toFixed(3) + " off a rung");
        assert.equal(Math.sign(limb.hold.at.x), limb.side);
    });
    assert.ok(Math.abs(holds.limbs.handL.hold.at.y - holds.limbs.handR.hold.at.y) > 0.2, "not both hands on one rung");
});

test("nothing moves on a ladder while the climber rests", () => {
    const { TreeGear } = /** @type {any} */ (globalThis).InselAdventure;
    const rungs = TreeGear.rungs({ a: -Math.PI / 2, x: 0, y: 0, z: 0, tx: 0, ty: 5, tz: 0 });
    for (let y = 0.5; y < 1; y += 0.07) {
        const holds = new ClimbHolds(), frame = { x: 0, y, z: -0.3, face: 0, lean: 0 };
        let moved = 0;
        for (let i = 0; i < 240; i++) {
            holds.update(1 / 60, frame, { feel: null, rungs });
            if (i > 90 && holds.all.some((/** @type {any} */ l) => l.t < 1)) {
                moved++;
            }
        }
        assert.equal(moved, 0, "at " + y);
    }
});
