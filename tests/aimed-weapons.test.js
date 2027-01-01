"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
/** @type {any} */ (globalThis).self = globalThis;
["three.min", "gltf-loader.min", "js/core", "js/model-store", "js/player-animation", "js/player-model"].forEach((name) => require("../assets/" + name + ".js"));
const THREE = globalThis.THREE;
const { read, MODELS } = require("../tools/models/pack.js");
const { PlayerModel, PlayerAnimation, ModelStore } = globalThis.InselAdventure;

/** The figure after a second of aiming. @param {string} type @param {string} carrying @param {number} power @param {number} [pitch] */
async function aiming(type, carrying, power, pitch) {
    globalThis.InselAdventure.ModelData = read(MODELS);
    const figure = PlayerModel.create(THREE, { models: await ModelStore.load(THREE) }), parts = figure.parts;
    const animation = PlayerAnimation.create(THREE, parts, {});
    for (let i = 0; i < 60; i++) {
        animation.update(1 / 60, { time: 1 + i / 60, speed: 0, face: 0, grounded: true, vy: 0, ground: () => 0, carrying,
            action: { type, t: PlayerAnimation.aimedAt(power), pitch } });
    }
    figure.root.updateMatrixWorld(true);
    const held = parts.handTools[carrying];
    return { parts, at: (/** @type {number[]} */ p) => held.localToWorld(new THREE.Vector3(...p)),
        of: (/** @type {any} */ o) => o.getWorldPosition(new THREE.Vector3()) };
}

test("a drawn bow stands upright, the string on the side of the archer and in the left hand", async () => {
    const { parts, at, of } = await aiming("shoot", "bow", 1), grip = at([0, 0, 0]), string = parts.strings.bow;
    const up = at([0, 1, 0]).sub(grip), ahead = at([0, 0, 1]).sub(grip);
    assert.ok(up.y > 0.95 && ahead.z > 0.95, "upright, the arrow forward");
    const middle = string.up.localToWorld(new THREE.Vector3(0, -string.up.position.y, 0)), other = string.down.localToWorld(new THREE.Vector3(0, string.up.position.y, 0));
    assert.ok(middle.distanceTo(other) < 1e-3, "both halves meet");
    assert.ok(middle.z < grip.z - 0.4, "drawn back to the body");
    assert.ok(of(parts.handL).distanceTo(middle) < 0.15, "the hand is at the string");
    assert.ok(of(parts.hips).y > 0.85, "standing");
});

test("the string is straight again as soon as nobody aims, and nobody draws more than is asked", async () => {
    const { parts } = await aiming("shoot", "bow", 0), { up, nocked, rest } = parts.strings.bow;
    assert.ok(up.rotation.x === 0 && nocked.position.z === rest);
});

test("a spear is raised with its point forward and follows the aim", async () => {
    for (const power of [0, 0.5, 1]) {
        const { parts, at, of } = await aiming("throw", "spear", power), point = at([0, 1, 0]).sub(at([0, 0, 0]));
        assert.ok(point.z > 0.9, power + ": " + point.z);
        assert.ok(of(parts.handR).y > 1.3 && of(parts.hips).y > 0.85, "beside the head, standing");
    }
    for (const [type, tool, ahead] of /** @type {[string, string, number[]][]} */ ([["throw", "spear", [0, 1, 0]], ["shoot", "bow", [0, 0, 1]]])) {
        const /** @type {number[]} */ ups = [];
        for (const pitch of [-0.4, 0, 0.3, 0.6]) {
            const aimed = await aiming(type, tool, 1, pitch), way = aimed.at(ahead).sub(aimed.at([0, 0, 0]));
            assert.ok(Math.abs(way.x) < 0.25, tool + " aside at " + pitch + ": " + way.x);
            ups.push(Math.asin(way.y));
        }
        assert.ok(ups.every((up, i) => !i || up > Number(ups[i - 1]) + 0.15), tool + ": " + ups);
    }
});
