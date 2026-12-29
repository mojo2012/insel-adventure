"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { alive, kindsWith, Animals, Abilities, random } = require("./animal-kit.js");
const { Roams, SolidBody, Swims } = Abilities, { CollisionGrid } = /** @type {any} */ (globalThis).InselAdventure;
const land = kindsWith(Roams);

/** How deep an animal is in the deepest of these shapes, metres. @param {any} animal @param {any[]} solids */
function depthIn(animal, solids) {
    let deep = 0;
    for (const part of animal.get(SolidBody).now) {
        for (let i = 0; i <= 10; i++) {
            const x = part.ax + (part.bx - part.ax) * i / 10, z = part.az + (part.bz - part.az) * i / 10;
            for (const solid of solids) {
                if (solid.low == null || part.low <= solid.high && part.high >= solid.low) {
                    deep = Math.max(deep, part.r - CollisionGrid.distance(solid, x, z));
                }
            }
        }
    }
    return deep;
}
/** A wood with a trunk in every square of that many metres. @param {number} square @param {number} seed */
function wood(square, seed) {
    const roll = random(seed), trees = /** @type {any[]} */ ([]);
    for (let x = -120; x < 120; x += square) {
        for (let z = -120; z < 120; z += square) {
            trees.push({ x: x + roll() * square, z: z + roll() * square, r: 0.25 + roll() * 0.3 });
        }
    }
    return (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ reach) => trees.filter((tree) => Math.hypot(tree.x - x, tree.z - z) < reach + tree.r);
}

test("everything that walks or swims has a body", () => {
    for (const kind of [...land, ...kindsWith(Swims)]) {
        assert.ok(Animals.ability(kind, SolidBody), kind);
    }
});

test("animals walk through the wood and through no tree, calm or in flight", () => {
    for (const kind of land) {
        for (const seed of [3, 8, 21]) {
            const solids = wood(kind === "diplodocus" ? 9 : 5, seed), animal = alive(kind, { seed, solids });
            let deep = 0, walked = 0;
            for (let i = 0; i < 6000; i++) {
                const { x, z } = animal;
                /* Now and then somebody runs after it. */
                Object.assign(animal.player, i % 2000 > 1800 ? { x: animal.x + 3, z: animal.z, speed: 6 } : { x: 900, z: 0, speed: 0 });
                animal.live(1 / 20);
                walked += Math.hypot(animal.x - x, animal.z - z);
                if (i % 4 === 0) {
                    deep = Math.max(deep, depthIn(animal, solids(animal.x, animal.z, 6)));
                }
            }
            assert.ok(deep < 0.02, `${kind} ${seed} was ${deep.toFixed(2)} m in a tree`);
            assert.ok(walked > 6, `${kind} ${seed} is caught, it went ${walked.toFixed(1)} m`);
        }
    }
});

test("animals go neither through each other nor through the player", () => {
    for (const kind of land) {
        /** @type {any[]} */
        const herd = [];
        const bodies = (/** @type {number} */ _x, /** @type {number} */ _z, /** @type {(part: any) => void} */ visit, /** @type {any} */ except) => herd.forEach((one) => one !== except && one.get(SolidBody).now.forEach(visit));
        /* All of them around the same spot, and somebody who stands there and never leaves. */
        const player = { x: 1, y: 0, z: 1, speed: 0, noise: 0 };
        for (let i = 0; i < 4; i++) {
            const one = alive(kind, { seed: 5 + i * 13, bodies, player });
            if (!one.homeless) {
                herd.push(one);
            }
        }
        assert.ok(herd.length > 1, kind);
        const somebody = { x: 1, z: 1, r: 0.3, low: 0, high: 1.75 };
        for (let i = 0; i < 3000; i++) {
            herd.forEach((one) => one.live(1 / 20));
            if (i % 5 === 0) {
                herd.forEach((one) => {
                    const others = herd.filter((other) => other !== one).flatMap((other) => other.get(SolidBody).now);
                    assert.ok(depthIn(one, others) < 0.03, kind + " in another");
                    assert.ok(depthIn(one, [somebody]) < 0.03, kind + " in the player");
                });
            }
        }
    }
});

test("one bumps into the legs of a giant and walks on under its belly", () => {
    const giant = alive("diplodocus"), grid = new CollisionGrid(40);
    Object.assign(giant, { x: 0, y: 0, z: 0, heading: 0 });
    grid.moving = (/** @type {number} */ _x, /** @type {number} */ _z, /** @type {(part: any) => void} */ visit) => giant.get(SolidBody).now.forEach(visit);
    assert.deepEqual({ x: 0, z: 0 }, (({ x, z }) => ({ x, z }))(grid.resolve(0, 0, 0.3, 0)), "under the belly");
    const leg = giant.get(SolidBody).now.find((/** @type {any} */ part) => part.low === 0), at = grid.resolve(leg.x + 0.05, leg.z, 0.3, 0);
    assert.ok(CollisionGrid.distance(leg, at.x, at.z) > 0.29, "out of the leg");
    assert.ok(Math.abs(grid.resolve(0, 0, 0.3, 2.6).x) > 0.9, "but not through the belly itself");
});
