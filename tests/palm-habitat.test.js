"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js");
require("../assets/js/terrain-erosion.js");
require("../assets/js/terrain-model.js");
const { GameConfig, PalmHabitatRules } = IA;

function spot(overrides) {
    return Object.assign({
        shoreDistance: 40, height: 2.5, slope: 0.2,
        inLake: false, riverDistance: 60
    }, overrides || {});
}

test("palms grow only in the coastal beach band", () => {
    assert.ok(PalmHabitatRules.isHabitat(spot()));
    assert.ok(PalmHabitatRules.isHabitat(spot({ shoreDistance: 3 })));
    assert.ok(PalmHabitatRules.isHabitat(spot({ shoreDistance: 75 })));
    // Inland among the other trees: never.
    assert.equal(PalmHabitatRules.isHabitat(spot({ shoreDistance: 76 })), false);
    assert.equal(PalmHabitatRules.isHabitat(spot({ shoreDistance: 240 })), false);
    assert.equal(PalmHabitatRules.isHabitat(spot({ shoreDistance: 1200 })), false);
    // In the surf: never.
    assert.equal(PalmHabitatRules.isHabitat(spot({ shoreDistance: 2 })), false);
    assert.equal(PalmHabitatRules.isHabitat(spot({ shoreDistance: -30 })), false);
});

test("palms need low, gentle ground just above sea level", () => {
    assert.ok(PalmHabitatRules.isHabitat(spot({ height: 0.65 })));
    assert.ok(PalmHabitatRules.isHabitat(spot({ height: 7 })));
    assert.equal(PalmHabitatRules.isHabitat(spot({ height: 0.4 })), false);
    // Cliff top above the beach is not palm habitat.
    assert.equal(PalmHabitatRules.isHabitat(spot({ height: 12 })), false);
    assert.equal(PalmHabitatRules.isHabitat(spot({ height: 60 })), false);
    assert.equal(PalmHabitatRules.isHabitat(spot({ slope: 0.9 })), false);
});

test("lake shores and inland river banks are not beach", () => {
    assert.equal(PalmHabitatRules.isHabitat(spot({ inLake: true })), false);
    assert.equal(PalmHabitatRules.isHabitat(spot({ riverDistance: 4 })), false);
    // A river mouth inside the coastal band is fine clear of the channel.
    assert.ok(PalmHabitatRules.isHabitat(spot({ riverDistance: 18 })));
});

test("the coastal band keeps other trees out of the palm groves", () => {
    assert.ok(PalmHabitatRules.isCoastalBand(40, 3));
    assert.ok(PalmHabitatRules.isCoastalBand(82, 8));
    assert.equal(PalmHabitatRules.isCoastalBand(120, 3), false);
    // High cliff coast keeps its forest.
    assert.equal(PalmHabitatRules.isCoastalBand(40, 20), false);
});

test("shore distance is metres on every island size", () => {
    for (const size of ["small", "normal", "large", "huge"]) {
        const terrain = new IA.TerrainModel(new GameConfig(size));
        const angle = Math.PI / 2;
        const radius = terrain.coastRadius(angle);
        // 40 m inland along the radius is a beach-band distance on Klein
        // and Riesig alike: metres, not a fraction of the island. The
        // nearest shoreline can be a little closer where the coast runs
        // diagonally, but never farther than the radial distance.
        const x = Math.cos(angle) * (radius - 40);
        const z = Math.sin(angle) * (radius - 40);
        const shore = terrain.shoreDistance(x, z);
        assert.ok(shore > 20 && shore <= 40.01, size + " shore " + shore);
        // The island centre is far inland on every size.
        assert.ok(terrain.shoreDistance(0, 0) > 500, size);
        // Lake shores deep inland never count as beach.
        const lake = terrain.lakes[0];
        assert.ok(terrain.shoreDistance(lake.x, lake.z) > 500, size);
    }
});

test("shore distance finds the nearest coast on peninsulas and bays", () => {
    const terrain = new IA.TerrainModel(new GameConfig("normal"));
    // Brute force over the whole shoreline curve as the reference.
    function bruteShore(x, z) {
        let best = Infinity;
        for (let i = 0; i < 4096; i++) {
            const a = i / 4096 * Math.PI * 2 - Math.PI;
            const cr = terrain.coastRadius(a);
            best = Math.min(best,
                Math.hypot(x - Math.cos(a) * cr, z - Math.sin(a) * cr));
        }
        return best;
    }
    let checked = 0, peninsula = 0;
    for (let i = 0; i < 720; i++) {
        const a = i / 720 * Math.PI * 2;
        for (const inland of [15, 40, 70, 110]) {
            const r = terrain.coastRadius(a) - inland;
            const x = Math.cos(a) * r, z = Math.sin(a) * r;
            const shore = terrain.shoreDistance(x, z);
            const brute = bruteShore(x, z);
            assert.ok(Math.abs(shore - brute) < 2.5,
                "angle " + a + " inland " + inland + ": " + shore + " vs " + brute);
            // The nearest shore is never farther than the radial distance;
            // where it is much closer, a peninsula side or bay shore is near.
            assert.ok(shore <= inland + 0.01);
            if (shore < inland - 25) {
                peninsula++;
            }
            checked++;
        }
    }
    assert.ok(checked > 2000);
    assert.ok(peninsula > 0, "outline has peninsulas/bays: " + peninsula);
});

test("streamed forest starts behind the palm band, cliff forest stays", () => {
    for (const size of ["small", "normal", "large", "huge"]) {
        const terrain = new IA.TerrainModel(new GameConfig(size));
        // Sample the whole coast: wherever the ground is low beach inside
        // the palm band, the forest mask (streamed leafy/pine trees and
        // dense-forest mushrooms) must be near zero.
        let beachSamples = 0, worstMask = 0;
        for (let i = 0; i < 360; i++) {
            const a = i / 360 * Math.PI * 2;
            for (const shore of [25, 45, 65]) {
                const r = terrain.coastRadius(a) - shore;
                const x = Math.cos(a) * r, z = Math.sin(a) * r;
                const h = terrain.groundHeightAt(x, z);
                if (h >= 2.2 && h < 8.5 && !terrain.inLake(x, z, 18)) {
                    beachSamples++;
                    worstMask = Math.max(worstMask, terrain.forestMaskAt(x, z));
                }
            }
        }
        assert.ok(beachSamples > 50, size + " beach samples: " + beachSamples);
        assert.ok(worstMask < 0.12, size + " worst beach forest mask: " + worstMask);
    }
});
