"use strict";
/* With the gamepad the camera stays behind the figure (chase-camera.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
/** @param {string} file @returns {any} */
const asset = (file) => require("../assets/js/" + file);
const { MathUtils: { turn } } = (asset("core.js"), /** @type {any} */ (globalThis).InselAdventure);
const ChaseCamera = asset("chase-camera.js"), { chase } = asset("data/camera.js").camera;
const FRAME = 1 / 60;

/** Walks with the stick held like that. @param {any} camera @param {number} yaw @param {number} right @param {number} ahead @param {number} seconds */
function walk(camera, yaw, right, ahead, seconds) {
    let way = 0;
    for (let t = 0; t < seconds; t += FRAME) {
        const now = camera.walk(FRAME, yaw, right, ahead);
        yaw = now.yaw; way = now.from - Math.atan2(right, ahead);
    }
    return { yaw, way };
}

test("straight ahead nothing turns, to the side the camera comes round", () => {
    assert.equal(walk(new ChaseCamera(chase), 1, 0, 1, 1).yaw, 1);
    const right = walk(new ChaseCamera(chase), 0, 1, 0, 1).yaw, left = walk(new ChaseCamera(chase), 0, -1, 0, 1).yaw;
    assert.ok(right < -0.8 && right > -Math.PI, "clockwise: " + right);
    assert.ok(Math.abs(right + left) < 1e-9);
    assert.ok(walk(new ChaseCamera(chase), 0, 0.5, 0.5, 1).yaw > right, "aslant more gently");
});

test("pulled back the figure turns about once and walks on straight, the camera behind it", () => {
    const camera = new ChaseCamera(chase), first = walk(camera, 0.4, 0, -1, FRAME / 2), later = walk(camera, first.yaw, 0, -1, 2);
    assert.ok(Math.abs(turn(first.way, later.way)) < 1e-9, "the way stays the same");
    assert.ok(Math.abs(turn(later.yaw, later.way)) < 0.02, "behind the figure");
    assert.ok(Math.abs(turn(later.yaw, 0.4 + Math.PI)) < 0.02);
});

test("standing the camera arrives behind the figure, until the right stick turns it", () => {
    const camera = new ChaseCamera(chase);
    assert.equal(camera.stand(FRAME, 0.3, 2), 0.3, "nobody walked yet");
    let yaw = walk(camera, 0, 1, 0, 0.5).yaw;
    for (let t = 0; t < 2; t += FRAME) {
        yaw = camera.stand(FRAME, yaw, 2);
    }
    assert.ok(Math.abs(turn(yaw, 2)) < 0.02);
    assert.equal(camera.stand(FRAME, yaw, -1), yaw, "it arrived: what the figure does then moves nothing");
    walk(camera, 0, 0, 1, 0.1); camera.looked();
    assert.equal(camera.stand(FRAME, 1, 2), 1, "turned by hand");
});
