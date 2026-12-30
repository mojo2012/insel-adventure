"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { theIsland } = require("./island.js");
const world = globalThis.InselAdventure.GameData.world;

test("the world is plain JSON, no code in it", () => {
    assert.deepEqual(JSON.parse(JSON.stringify(world)), world);
});

test("every place of the world comes to a spot on the island", () => {
    const { list } = theIsland().places;
    assert.equal(list.length, world.places.length);
    assert.equal(new Set(list.map((place) => place.id)).size, list.length);
    for (const place of list) {
        for (const key of ["x", "z", "rot", "h"]) {
            assert.ok(Number.isFinite(place[key]), place.id + " " + key);
        }
    }
});
