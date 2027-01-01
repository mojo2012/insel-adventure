"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { theIsland } = require("./island.js");
require("../assets/js/data/meadow.js");
const { SoftGround, Footing } = require("../assets/js/soft-ground.js");

const terrain = theIsland();
const ground = SoftGround.onIsland(terrain);
const ALL = ["mud", "mire", "bog", "gravel"], WET = ["mud", "mire", "bog"];

function points(id, visit) {
    let count = 0;
    const step = ground.size / ground.segments, k = ALL.indexOf(id);
    for (let i = 0; i < ground.row * ground.row; i++) {
        const v = ground.data[i * 4 + k];
        if ((k === 3 ? 255 - v : v) < 150) {
            continue;
        }
        count++;
        visit(-ground.size / 2 + (i % ground.row) * step, -ground.size / 2 + Math.floor(i / ground.row) * step);
    }
    return count;
}
function walk(footing, amounts, seconds, o) {
    for (let t = 0; t < seconds; t += 1 / 30) {
        footing.step(1 / 30, amounts, o);
    }
    return footing;
}
const only = (id) => ({ mud: 0, mire: 0, bog: 0, gravel: 0, [id]: 1 });

test("every kind of ground is found where it belongs", () => {
    for (const id of ALL) {
        let steep = 0;
        const count = points(id, (x, z) => {
            const h = terrain.groundHeightAt(x, z);
            if (id === "gravel") {
                /* Stony beaches go on a little under the sea. */
                assert.ok(h > -2.5 && terrain.waterDepthAt(x, z) < 2.5, "gravel in deep water");
                return;
            }
            assert.ok(h > 0.3, id + " in the sea");
            assert.ok(terrain.waterDepthAt(x, z) <= 0.5, id + " under water");
            steep += terrain.slopeAt(x, z) < 0.45 ? 0 : 1;
            assert.ok(terrain.trailDistanceAt(x, z) > 3, id + " on a trail");
            assert.ok(Math.hypot(x - terrain.spawn.x, z - terrain.spawn.z) > 45, id + " at the start");
            assert.ok(!terrain.places.reserved(x, z, 0), id + " in a building");
        });
        assert.ok(count > 20, id + " " + count);
        assert.ok(steep < count / 1000, id + " on slopes: " + steep);
    }
});

test("shares never exceed the whole, and the grid gives them back", () => {
    for (let i = 0; i < ground.data.length; i += 4) {
        assert.ok(ground.data[i] + ground.data[i + 1] + ground.data[i + 2] + 255 - ground.data[i + 3] <= 258);
    }
    const small = new SoftGround({ size: 20, segments: 2 });
    assert.deepEqual(small.at(0, 0), { mud: 0, mire: 0, bog: 0, gravel: 0 });
    small.set(4, [0, 0, 1, 0]); small.set(5, [0, 0, 0, 1]);
    assert.equal(small.at(0, 0).bog, 1);
    assert.equal(small.at(5, 0).bog, 0.5);
    assert.equal(small.at(5, 0).gravel, 0.5);
    assert.equal(SoftGround.kind(small.at(0, 0)).name, "Moor");
    assert.equal(SoftGround.kind(small.at(-10, -10)), null);
});

test("mud, morass and bog hold back more and more, gravel does not", () => {
    const paces = [...WET].map((id) => walk(new Footing(), only(id), 5, { moving: true }));
    assert.ok(1 > paces[0].pace && paces[0].pace > paces[1].pace && paces[1].pace > paces[2].pace);
    assert.ok(paces[2].pace >= Footing.SLOWEST);
    paces.forEach((f) => assert.equal(f.canSprint, false));
    const gravel = walk(new Footing(), only("gravel"), 5, { moving: true });
    assert.deepEqual([gravel.sink, gravel.pace, gravel.canSprint, gravel.kind.id], [0, 1, true, "gravel"]);
    assert.deepEqual([gravel.canJump, gravel.jump], [true, 1], "gravel jumps as on firm ground");
});

test("jumping follows the walking pace: low in mud, weaker in morass, none in the bog", () => {
    const [mud, mire, bog] = WET.map((id) => walk(new Footing(), only(id), 10, { moving: true }));
    /* The take-off speed left is the pace the ground still allows. */
    assert.equal(mud.jump, mud.pace);
    assert.equal(mire.jump, mire.pace);
    assert.ok(mud.jump > 0.6 && mud.jump < 0.75, "mud hop " + mud.jump);
    assert.ok(mire.jump > 0.35 && mire.jump < 0.45, "morass hop " + mire.jump);
    assert.ok(1 > mud.jump && mud.jump > mire.jump && mire.jump > bog.jump);
    /* In the bog the feet are stuck once they have sunk in, walking or not. */
    assert.ok(bog.pace <= Footing.STUCK_PACE, "bog pace " + bog.pace);
    assert.deepEqual([bog.canJump, bog.jump], [false, 0]);
    const standing = walk(new Footing(), only("bog"), 30, { moving: false });
    assert.deepEqual([standing.canJump, standing.jump], [false, 0]);
    /* Standing still sinks deeper, so the hop that is left shrinks too. */
    assert.ok(walk(new Footing(), only("mire"), 30, {}).jump < mire.jump);
    assert.ok(walk(new Footing(), only("mud"), 30, { rain: 1 }).jump <
    walk(new Footing(), only("mud"), 30, {}).jump, "rain-soaked mud jumps lower");
    /* The border zone of the bog still allows its small hop, the deeper
       share does not: the pace decides, not the name of the ground. */
    const edge = walk(new Footing(), { ...only("bog"), bog: 0.5 }, 10, { moving: true });
    assert.ok(edge.canJump && edge.jump > 0.35 && edge.jump < 0.5, "bog edge hop " + edge.jump);
    const mixed = walk(new Footing(), { mud: 0.5, mire: 0.5, bog: 0, gravel: 0 }, 10, { moving: true });
    assert.ok(mixed.pace < mire.pace && !mixed.canJump && mixed.jump === 0,
        "ground that walks slower than morass holds the feet too");
    /* A stuck jump must never leave the ground, or it would still grab a
       ledge or pull up onto a stone: the check comes before the take-off. */
    const input = require("node:fs").readFileSync(
        require("node:path").join(__dirname, "../assets/js/player-input.js"), "utf8");
    const jump = input.slice(input.indexOf("function jump()"));
    assert.ok(jump.indexOf("footing.canJump") >= 0 &&
    jump.indexOf("footing.canJump") < jump.indexOf("S.vy = MOVE.jump.up * footing.jump"),
    "stuck feet are refused before any take-off");
});

test("standing still sinks deeper, but never over the hips", () => {
    const going = walk(new Footing(), only("bog"), 20, { moving: true }).sink;
    const footing = walk(new Footing(), only("bog"), 1, { moving: false });
    assert.ok(footing.sink > 0.05 && footing.sink < 0.6);
    walk(footing, only("bog"), 600, { moving: false, rain: 1 });
    assert.ok(footing.sink > going && footing.sink <= Footing.DEEPEST + 1e-9);
    assert.deepEqual([footing.canJump, footing.jump], [false, 0], "sunk into the bog, no jump at all");
    assert.ok(walk(new Footing(), only("bog"), 60, { low: 2 }).sink < footing.sink);
    walk(footing, null, 1, { moving: true });
    assert.deepEqual([footing.sink, footing.pace, footing.jump], [0, 1, 1]);
    assert.equal(footing.canJump, true, "firm ground gives the jump back");
});

test("rain makes mud deeper", () => {
    const dry = walk(new Footing(), only("mud"), 20, {}).sink, wet = walk(new Footing(), only("mud"), 20, { rain: 1 }).sink;
    assert.ok(wet > dry * 1.4);
});

test("each wet ground has plants of its own", () => {
    for (const id of WET) {
        assert.ok(globalThis.InselAdventure.GameData.meadow.filter((p) => p.soft && p.soft[id] >= 0.4).length >= 2, id);
    }
});
