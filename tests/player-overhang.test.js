"use strict";
/* Walking and jumping (player-movement.js) below an overhanging rock. */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @type {any} */ (globalThis).self = globalThis;
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
asset("three.min.js"); asset("js/core.js"); asset("js/mesh-tools.js"); asset("js/data/world.js"); asset("js/data/needs.js");
asset("js/ledge-pull.js"); asset("js/tall-grass.js"); asset("js/weather.js");
const Capsule = asset("js/capsule.js"), Crags = asset("js/crags.js"), PlayerMovement = asset("js/player-movement.js");

/** A slab over flat ground, z from 0 to 1, its underside at this height. @param {number} under */
function slab(under) {
    /* Corners numbered 1 for x, 2 for y, 4 for z; every face looks outwards. */
    const faces = [[2, 6, 7, 3], [0, 1, 5, 4], [0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5]], y1 = under + 3;
    const box = { x0: -9, x1: 9, y0: under, y1, z0: 0, z1: 1 };
    const shape = { reach: 20, solids: [box], bounds: [box], surfaces: [faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap((k) => [Number(k) & 1 ? 9 : -9, Number(k) & 2 ? y1 : under, Number(k) & 4 ? 1 : 0]))] };
    return new Crags.CragField([{ x: 0, y: 0, z: 0, face: 0, size: 1, shape: 0 }], [shape]);
}
/** Walks towards the slab for three seconds, jumping or not. @param {number} under @param {number} height @param {boolean} jumps */
function walk(under, height, jumps) {
    const crags = slab(under), same = (/** @type {number} */ x, /** @type {number} */ z) => ({ x, z }), none = () => null, nothing = () => {};
    const /** @type {any} */ S = { px: 0, pz: -2, py: 0, vy: 0, yaw: Math.PI, face: 0, grounded: true, stamina: 100, thirst: 100, health: 100, breath: 100, announced: {}, tools: {}, speedNow: 0, pulled: true };
    const /** @type {any} */ game = {
        clamp: (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, v)), terrain: {}, WALK_SPEED: 4, SPRINT_SPEED: 7, coastRadius: () => 1e4, waterLevelAt: () => -50, waterDepthAt: () => 0, groundH: () => 0,
        held: (/** @type {string} */ name) => name === "forward", sprintHeld: () => false, tire: nothing, hungerBy: nothing,
        collisionGrid: { resolve: (/** @type {number} */ x, /** @type {number} */ z) => ({ x, z, depth: 0 }), floorAt: none }, forestStreamer: { collide: same }, vineRocks: { resolve: same }, rockArches: { resolve: same }, logBridges: [],
        raisedFloorAt: none, stoneFloorAt: none, places: { inside: () => false, caveAt: none, resolve: same, floorAt: none, boxes: { ceilingAt: none } }, crags, S,
        home: { collideHutWalls: same, playerInHut: none, standingHeight: (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ y) => Math.max(0, crags.standAt(x, z, y) || 0) }, noiseBurst: nothing, sfx: {}, syncSwimTool: nothing, toast: nothing, refreshHUD: nothing, findOpen: none, MOVES: {}, stepAction: nothing,
        wadeThroughGrass: nothing, sinkIn: nothing, footing: { canSprint: true, pace: 1, effort: 0 }, menus: { choiceMenuOpen: () => false }, input: { keys: {}, joyVec: { x: 0, y: 0 }, padVec: { x: 0, y: 0 }, stance: { height, low: 0, pace: 1, wind: 1, want: 0 }, stepStance: nothing },
        windDir: { x: 1, z: 0 }, updateSwimState: nothing, standUp: nothing, weatherNow: { gust: 0 }, grassHold: 0, lava: { plan: { depthAt: () => 0 } }, climbing: { fallFrom: null }, downhill: { watch: () => 1, rest: nothing }, playerView: { ownEyes: {} }
    };
    const movement = PlayerMovement.create(game);
    let far = -9, high = 0, deepest = 0;
    for (let i = 0; i < 90; i++) {
        if (jumps && S.grounded) {
            S.vy = 6.4; S.grounded = false;
        }
        movement.walk(1 / 30); movement.settleBody(1 / 30, i / 30);
        far = Math.max(far, S.pz); high = Math.max(high, S.py); const hit = Capsule.contact(crags, S.px, S.py, S.pz, S.py + height + Capsule.HAIR); deepest = Math.max(deepest, hit ? hit.depth : 0);
    }
    return { far, high, deepest };
}

test("nobody gets through below a rock that is too low, neither on foot nor by jumping", () => {
    for (const under of [1.3, 1.5, 1.6]) {
        for (const jumps of [false, true]) {
            const way = walk(under, 1.65, jumps);
            assert.ok(way.far < 0.1, under + " m, " + (jumps ? "jumping" : "walking") + ": got to " + way.far);
            assert.ok(way.deepest < 0.02, "the head stays out of the stone: " + way.deepest);
        }
    }
});
test("crouched, or below a higher rock, one walks through", () => {
    assert.ok(walk(1.5, 1.12, false).far > 2);
    assert.ok(walk(1.9, 1.65, false).far > 2);
});
test("a jump below a rock ends at its underside", () => {
    const way = walk(2.1, 1.65, true);
    assert.ok(way.far > 2, "through it goes, got to " + way.far);
    assert.ok(way.deepest < 0.02, "the head stays out of the stone: " + way.deepest);
});
