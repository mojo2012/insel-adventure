"use strict";
/* With the gamepad the camera turns along with the figure (chase-camera.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
/** @param {string} file @returns {any} */
const asset = (file) => require("../assets/js/" + file);
const { MathUtils: { turn } } = (asset("core.js"), /** @type {any} */ (globalThis).InselAdventure);
const ChaseCamera = asset("chase-camera.js"), { chase } = asset("data/camera.js").camera;
const FRAME = 1 / 60;

/** Walks with the stick held like that. @param {any} camera @param {number} yaw @param {number} right @param {number} seconds */
function walk(camera, yaw, right, seconds) {
    for (let t = 0; t < seconds; t += FRAME) {
        yaw = camera.walk(FRAME, yaw, right);
    }
    return yaw;
}
/** Stands and looks to behind. @param {any} camera @param {number} yaw @param {number} behind @param {number} seconds */
function stand(camera, yaw, behind, seconds) {
    for (let t = 0; t < seconds; t += FRAME) {
        yaw = camera.stand(FRAME, yaw, behind);
    }
    return yaw;
}

test("straight ahead and straight back nothing turns, to the side the camera comes round", () => {
    assert.equal(walk(new ChaseCamera(chase), 1, 0, 1), 1);
    const right = walk(new ChaseCamera(chase), 0, 1, 1), left = walk(new ChaseCamera(chase), 0, -1, 1);
    assert.ok(right < -0.8 && right > -Math.PI, "clockwise: " + right);
    assert.ok(Math.abs(right + left) < 1e-9);
    assert.ok(walk(new ChaseCamera(chase), 0, 0.5, 1) > right, "aslant more gently");
});

test("a stick not held quite straight back hardly turns the camera", () => {
    assert.ok(Math.abs(walk(new ChaseCamera(chase), 0, 0.1, 1)) < 0.15);
});

test("the camera comes behind a figure that stands for a while, and then leaves it alone", () => {
    const camera = new ChaseCamera(chase);
    assert.equal(stand(camera, 0.3, 2, chase.rest + 1), 0.3, "nobody walked yet");
    walk(camera, 0, 0, 0.5);
    assert.equal(stand(camera, 0, 2, chase.rest - 0.1), 0, "a short stop moves nothing");
    const yaw = stand(camera, 0, 2, 5);
    assert.ok(Math.abs(turn(yaw, 2)) < 0.02);
    assert.equal(stand(camera, yaw, -1, 1), yaw, "it arrived: what the figure does then moves nothing");
});

test("the right stick goes first, and three seconds later the camera turns along again", () => {
    const camera = new ChaseCamera(chase);
    camera.looked();
    assert.equal(stand(camera, 1, 2, chase.hand - 0.1), 1, "standing it stays as it was put");
    assert.ok(Math.abs(turn(stand(camera, 1, 2, 5), 2)) < 0.02, "then it comes behind the figure");
    camera.looked();
    assert.equal(walk(camera, 0, 1, chase.hand - 0.1), 0, "walking nothing turns either");
    assert.ok(walk(camera, 0, 1, 1) < -0.5, "then it comes round again");
});
