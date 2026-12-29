"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
const { TerrainPlaces } = require("../assets/js/terrain-places.js");
const { theIsland } = require("./island.js");
const world = globalThis.InselAdventure.GameData.world;

test("the world is plain JSON, no code in it", () => {
    assert.deepEqual(JSON.parse(JSON.stringify(world)), world);
});

test("names in the world lead somewhere", () => {
    const terrain = theIsland();
    const rivers = world.rivers.map((river) => river.name);
    for (const river of world.rivers) {
        if (river.joins) {
            assert.ok(rivers.includes(river.joins), river.name + " joins " + river.joins);
        }
    }
    for (const sight of world.sights) {
        assert.ok(!sight.at !== !sight.of, sight.id + " needs either at or of");
        if (sight.of) {
            assert.ok(terrain[sight.of[0]], sight.id);
        }
    }
    world.places.forEach((entry, i) => {
        const name = entry.kind + ", place " + i;
        assert.ok(TerrainPlaces.SITES[entry.site], name + ": site " + entry.site);
        if (entry.sight) {
            assert.ok(world.sights.some((sight) => sight.id === entry.sight), name + ": sight " + entry.sight);
        }
        if (entry.place) {
            assert.ok(world.places.slice(0, i).some((other) => other.kind === entry.place), name + ": beside " + entry.place);
        }
    });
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
