"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const CampfireModel = require("../assets/js/campfire-model.js");

test("particle counts step down for medium, low and software rendering", () => {
    const high = CampfireModel.qualityCounts("high", false);
    const medium = CampfireModel.qualityCounts("medium", false);
    const low = CampfireModel.qualityCounts("low", false);
    const software = CampfireModel.qualityCounts("high", true);
    for (const key of ["sparks", "smoke"]) {
        assert.ok(high[key] > medium[key], `${key} high > medium`);
        assert.ok(medium[key] > low[key], `${key} medium > low`);
        assert.strictEqual(software[key], low[key]);
        assert.ok(low[key] > 0, `${key} still present on low`);
    }
});

test("flames are layered noise tongues, not solid cones", () => {
    const frag = CampfireModel.FLAME_FRAGMENT;
    const vert = CampfireModel.FLAME_VERTEX;
    // Rising noise tears the flame into tongues with soft edges.
    assert.match(frag, /fbm\(vec2\(x \* 2\.4/);
    assert.match(frag, /tongue/);
    assert.match(frag, /smoothstep\(1\.28, 0\.30, d\)/);
    // White-yellow core through orange to deep red edges.
    assert.match(frag, /vec3\(1\.0, 0\.90, 0\.62\)/);
    assert.match(frag, /vec3\(1\.0, 0\.68, 0\.10\)/);
    assert.match(frag, /vec3\(0\.42, 0\.045, 0\.008\)/);
    // Wind leans the tips; nothing rotates uniformly.
    assert.match(vert, /uWind \* gust/);
    assert.doesNotMatch(vert + frag, /rotation/);
    const model = fs.readFileSync(
        path.join(__dirname, "..", "assets", "js", "campfire-model.js"), "utf8");
    assert.doesNotMatch(model, /ConeGeometry/);
    const app = require("./app-source.js").appSource;
    assert.doesNotMatch(app, /fire\.flames/);
    assert.match(app, /CampfireModel\.create/);
});
