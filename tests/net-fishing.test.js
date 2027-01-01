"use strict";
/* The landing net and the fish: sea-life.js over a flat bed, without a picture. */
const test = require("node:test");
const assert = require("node:assert/strict");
["three.min", "js/core", "js/data/animals", "js/data/finds", "js/sea-life"].forEach((name) => require("../assets/" + name + ".js"));
const { THREE, InselAdventure: IA } = /** @type {any} */ (globalThis);
const net = IA.Animals.settings("fish", IA.AnimalAbilities.Netted), { back } = IA.Animals.settings("fish", IA.AnimalAbilities.Grabbed);

/** As much of a crab as its legs need. */
function crab() {
    const group = new THREE.Group();
    for (const name of ["body", "claw-left", "claw-right"].concat(...["left", "right"].map((side) => [1, 2, 3, 4].map((i) => `leg-${side}-${i}`)))) {
        const part = new THREE.Object3D();
        part.name = name; group.add(part);
    }
    return group;
}
/** A sea as deep everywhere, its fish after one picture. @param {number} [deep] metres */
function sea(deep = 1.2) {
    const life = IA.SeaLife.create(THREE, {
        scene: new THREE.Scene(), spawn: { x: 0, z: 0 }, quality: "low", groundH: () => -deep, waterLevelAt: () => 0, waterDepthAt: () => deep,
        coastDist: () => 2, riverInfo: () => null, inLake: () => false, slopeAt: () => 0,
        models: { shape: () => new THREE.BoxGeometry(1, 1, 1), file: crab }
    });
    const at = (/** @type {number} */ seconds) => life.update(0.001, seconds, { x: 0, y: -deep, z: 0 });
    at(1);
    return { life, at, fish: life.schools()[0].fish[0], school: life.schools()[0] };
}

test("the net catches the fish under it, and it stays away for a while", () => {
    const { life, at, fish, school } = sea(), { x, z } = fish;
    const seen = life.swarm.nearest(x, z, null);
    assert.deepEqual([seen.kind, seen.fish === fish], ["fish", true]);
    assert.equal(life.swarm.net(x, z).fish, fish);
    assert.ok(school.fleeUntil > 1, "the others flee");
    assert.notEqual((life.swarm.nearest(x, z, null) || {}).fish, fish);
    at(1 + back + 1);
    assert.equal(life.swarm.nearest(fish.x, fish.z, null).fish, fish);
});

test("the net reaches only so far and so deep, and only where one looks", () => {
    const { life, fish, school } = sea();
    life.schools().splice(1); school.fish.splice(1);
    const { x, z } = fish;
    assert.ok(life.swarm.nearest(x + net.reach - 0.1, z, null));
    assert.equal(life.swarm.nearest(x + net.reach + 0.1, z, null), null);
    assert.equal(life.swarm.net(x + net.hoop + 0.1, z), null, "missed");
    assert.equal(life.swarm.nearest(x, z, () => false), null);
    fish.y = -IA.GameData.seaLife.grab.net - 0.1;
    assert.equal(life.swarm.nearest(x, z, null), null, "too deep");
});

test("some schools wait for a shore and then stay where one can wade", () => {
    const { life } = sea(1.2), { shallows } = IA.GameData.seaLife.schools;
    const waiting = life.schools().filter((/** @type {any} */ one) => one.shallow);
    assert.equal(waiting.length, IA.Animals.settings("fish", IA.AnimalAbilities.Schools).around.low.shallows);
    for (const school of waiting) {
        assert.ok(Math.hypot(school.x, school.z) > shallows.far, "1.2 m is too deep for them: out of sight");
    }
    const shore = sea(0.9).life.schools().filter((/** @type {any} */ one) => one.shallow);
    assert.ok(shore.every((/** @type {any} */ one) => Math.hypot(one.x, one.z) <= shallows.away[1] + 1));
});
