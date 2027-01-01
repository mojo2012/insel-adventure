"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
["core"].forEach((name) => require("../assets/js/" + name + ".js"));
const { toolOrder } = /** @type {any} */ (globalThis).InselAdventure.Catalogs;
const Sector = require("../assets/js/action-sector.js");

test("the sector is a 120-degree forward sector, not a full circle", () => {
    assert.equal(Sector.ANGLE, 120);
    const face = 0;                       // facing +z
    assert.ok(Sector.inSector(0, 0, face, 0, 3, 3.4), "straight ahead");
    assert.ok(Sector.inSector(0, 0, face, 2.6, 1.7, 3.4), "inside the edge");
    assert.ok(!Sector.inSector(0, 0, face, 3.2, 0.4, 3.4), "past the side line");
    assert.ok(!Sector.inSector(0, 0, face, 0, -2, 3.4), "behind");
    assert.ok(!Sector.inSector(0, 0, face, 0, 4, 3.4), "past the reach arc");
    assert.ok(Sector.inSector(0, 0, face, 0.1, -0.1, 3.4), "at the feet");
    // Turning turns the sector with the player.
    assert.ok(Sector.inSector(0, 0, Math.PI, 0, -3, 3.4));
    assert.ok(!Sector.inSector(0, 0, Math.PI, 0, 3, 3.4));
});

test("every tool has its own reach", () => {
    for (const tool of toolOrder) {
        assert.ok(Sector.reach(tool) > 0, tool);
        assert.ok(Sector.targets(tool).length > 0, tool);
    }
    assert.ok(Sector.reach("rod") > Sector.reach("axe"), "the cast flies farther");
    assert.ok(Sector.reach("bow") > Sector.reach("spear"));
    assert.equal(Sector.reach("hand"), 0);
});

test("green only with a valid target or context in the sector", () => {
    assert.equal(Sector.applicable("axe", { tree: true }), "tree");
    assert.equal(Sector.applicable("axe", { giantTree: true }), null,
        "the axe cannot fell an ancient giant");
    assert.equal(Sector.applicable("bandsaw", { giantTree: true }), "giantTree");
    assert.equal(Sector.applicable("rod", {}), null,
        "a rod on a meadow has no water");
    assert.equal(Sector.applicable("rod", { water: true }), "water");
    assert.equal(Sector.applicable("shovel", { ground: true }), "ground");
    assert.equal(Sector.applicable("bow", { animal: true }), "animal");
    assert.equal(Sector.applicable("spear", { tree: true }), null);
    assert.equal(Sector.applicable("hammer", { boulder: true }), "boulder");
    assert.equal(Sector.applicable("knife", { birch: true }), "birch");
    assert.equal(Sector.applicable("scythe", { grain: true }), "grain");
    assert.equal(Sector.applicable("hand", { tree: true }), null);
});

test("pure weapons show no ground sector, tools still do", () => {
    const base = { owned: true, mode: "playing" };
    assert.ok(!Sector.shown({ ...base, tool: "bow" }), "bow: dots, no sector");
    assert.ok(!Sector.shown({ ...base, tool: "spear" }), "spear: dots, no sector");
    // Knife and machete are tools as well as weapons: sector stays.
    assert.ok(Sector.shown({ ...base, tool: "knife" }));
    assert.ok(Sector.shown({ ...base, tool: "machete" }));
    assert.ok(Sector.shown({ ...base, tool: "rod" }));
});

test("the sector is not drawn for now, but E still acts inside it", () => {
    assert.equal(Sector.DRAWN, false);
    const base = { owned: true, mode: "playing" };
    assert.ok(Sector.shown({ ...base, tool: "axe" }), "the rules stay");
    assert.ok(!Sector.shown({ ...base, tool: "bow" }), "weapons stay sector-free");
    const app = require("./app-source.js").appSource;
    assert.match(app, /ActionSector\.DRAWN \|\| !IA\.ActionSector\.shown|ActionSector\.DRAWN \|\| !InselAdventure\.ActionSector\.shown/,
        "the drawing is gated on the switch");
});

test("empty hand, dialogs and swimming hide the sector", () => {
    const base = { tool: "axe", owned: true, mode: "playing" };
    assert.ok(Sector.shown(base));
    assert.ok(!Sector.shown({ ...base, tool: "hand" }));
    assert.ok(!Sector.shown({ ...base, owned: false }));
    assert.ok(!Sector.shown({ ...base, mode: "menu" }));
    for (const flag of ["swimming", "diving", "climbing", "resting",
        "sleeping", "dialogOpen"]) {
        assert.ok(!Sector.shown({ ...base, [flag]: true }), flag);
    }
});

test("E only acts forward: nothing behind the player is selected", () => {
    const face = 0;                       // facing +z
    assert.ok(Sector.inForward(0, 0, face, 0, 3), "straight ahead");
    assert.ok(Sector.inForward(0, 0, face, 2.6, 1.7), "inside the edge");
    assert.ok(!Sector.inForward(0, 0, face, 0, -2), "the tree behind");
    assert.ok(!Sector.inForward(0, 0, face, -3, 0.5), "past the side line");
    assert.ok(Sector.inForward(0, 0, face, 0.2, -0.4), "right at the feet");
    // Distance alone does not gate: a workplace ahead counts.
    assert.ok(Sector.inForward(0, 0, face, 0, 5));
});

test("a boulder beside the player is a hammer target, its flank in the sector", () => {
    // Regression: hammer at a rock standing left of the player, sector
    // red, nothing happened. The centre is past the side line, the
    // body reaches in - that must count, in both control modes.
    const reach = Sector.reach("hammer");
    assert.ok(Sector.inSectorRadius(0, 0, 0, -1.6, 0.4, reach, 1.0),
        "flank in the sector");
    assert.ok(!Sector.inSectorRadius(0, 0, 0, 0, -2.2, reach, 0.6),
        "wholly behind stays out");
    assert.ok(!Sector.inSectorRadius(0, 0, 0, 0, reach + 1.5, reach, 1.0),
        "near edge past the reach arc");
    assert.ok(Sector.inSectorRadius(0, 0, 0, 0, reach + 0.8, reach, 1.0),
        "near edge inside the reach arc");
    assert.equal(Sector.applicable("hammer", { boulder: true }), "boulder");
    assert.equal(Sector.applicable("hammer", { stone: true }), "stone",
        "stone piles turn the sector green");
    assert.equal(Sector.applicable("hammer", { rockFace: true }), "rockFace",
        "cliff walls turn the sector green");
});

test("autofocus and mouse aim pick nearest the centre line, not nearest", () => {
    const side = { x: 1.9, z: 1.1 };      // near, but far off the line
    const ahead = { x: 0.1, z: 2.6 };     // farther, almost centred
    const behind = { x: 0, z: -1 };
    assert.equal(Sector.pick([side, ahead, behind], 0, 0, 0), ahead);
    assert.equal(Sector.pick([behind], 0, 0, 0), null);
    // Mouse aim heading decides: aim left and the left one is meant.
    const left = { x: -2.4, z: 1.2 }, right = { x: 2.4, z: 1.2 };
    const aimLeft = Math.atan2(left.x, left.z);
    assert.equal(Sector.pick([left, right], 0, 0, aimLeft), left);
    assert.equal(Sector.heading("mouse", 0, aimLeft), aimLeft);
    assert.equal(Sector.heading("auto", 0, aimLeft), 0,
        "autofocus follows the facing");
});

test("the last input decides dot or autofocus", () => {
    assert.equal(Sector.inputMode("mouseLook"), "mouse");
    assert.equal(Sector.inputMode("mouseWheel"), "mouse");
    assert.equal(Sector.inputMode("keyboardMove"), "auto");
    assert.equal(Sector.inputMode("gamepad"), "auto");
    assert.equal(Sector.inputMode("touch"), "auto");
    assert.equal(Sector.inputMode("actionKey"), null,
        "pressing E must not switch away from the aim");
});

test("the sector is wired into the game, quiet and round-cornered", () => {
    const app = require("./app-source.js").appSource;
    const html = require("./page-source.js").html;
    assert.ok(html.includes('<script src="assets/js/action-sector.js"></script>'));
    assert.ok(app.includes("function updateActionSector("));
    assert.ok(app.includes("updateActionSector(tool, windfall);"));
    assert.ok(app.includes("hideActionSector();"));
    // Near-invisible fill, terrain-following, green/red states.
    assert.match(app, /sectorFill[\s\S]*?opacity: 0\.02/);
    assert.ok(app.includes("opacity: 0.022"), "valid fill barely there");
    assert.ok(app.includes("opacity: 0.017"), "idle fill barely there");
    assert.match(app, /valid: \{ fill: new THREE\.Color\(0x9fe8b0\)/);
    assert.match(app, /idle: \{ fill: new THREE\.Color\(0xe86a5a\)/);
    assert.ok(app.includes("groundH(x, z)"));
    // Outline ribbon a third thicker than a hairline, rounded joins:
    // inner arc at the feet and filleted outer corners.
    assert.ok(app.includes("const SECTOR_EDGE_W = 0.055;"));
    assert.ok(app.includes("function bezier("), "filleted corners");
    assert.ok(app.includes("polar(a1 - IA.ActionSector.HALF * 2 * s3 / 8, inner)"),
        "rounded apex arc");
    assert.ok(app.includes("fadeSector(dt);"));
    // Switched off for now (DRAWN): the help no longer promises a drawing.
    assert.ok(app.includes("!IA.ActionSector.DRAWN || !IA.ActionSector.shown({"));
    assert.ok(!html.includes("kaum sichtbarer Sektor am Boden vor dir"));
    assert.ok(html.includes("wirken nur in einem Sektor nach vorne"));
});

test("no focus ring: centre dot for the mouse, quiet marker otherwise", () => {
    const app = require("./app-source.js").appSource;
    const html = require("./page-source.js").html;
    assert.ok(!app.includes("ringGoal"), "ring goal gone");
    assert.ok(!app.includes("moveRing"), "ring movement gone");
    assert.ok(!app.includes("RingGeometry(0.965"), "ring mesh gone");
    assert.ok(app.includes("const focusMarker"), "discreet autofocus marker");
    assert.ok(app.includes('inputMode !== "mouse"'), "marker only in autofocus");
    assert.ok(html.includes('<div id="aimDot"'), "centre dot element");
    assert.match(html, /#aimDot \{[\s\S]*?width: 7px; height: 7px;/);
    assert.ok(html.includes("background: rgba(255,255,255,.45)"),
        "small white translucent dot");
    assert.ok(app.includes("function updateAimDot()"));
    assert.ok(app.includes('setInputMode("mouseLook")'));
    assert.ok(app.includes('setInputMode("keyboardMove")'));
    assert.ok(app.includes('setInputMode("gamepad")'));
    assert.ok(app.includes('setInputMode("touch")'));
    assert.ok(app.includes("function pollGamepad("), "gamepad steering exists");
    assert.ok(app.includes("function controlHeading()"));
});

test("E swings into empty air without a target, never behind", () => {
    const app = require("./app-source.js").appSource;
    assert.ok(app.includes('playerAction.kind = "emptySwing"'));
    assert.ok(app.includes("swings into empty"));
    // The final gate in nearestInteract drops targets outside the sector.
    assert.ok(app.includes("!forward(act.x, act.z,"));
});

test("hammer works on boulders, stones and rock faces in both modes", () => {
    const app = require("./app-source.js").appSource;
    // Registered instanced rocks are hammer targets like boulders.
    assert.ok(app.includes("function registerHammerRock("));
    assert.ok(app.includes("hammerRockGrid"));
    assert.ok(app.includes("function updateHammerRock("));
    assert.match(app, /if \(b\.entry\) \{\s*updateHammerRock\(b\);\s*\} else \{\s*updateBoulderVisual\(b\);/);
    // Selection is sector-scored around the control heading.
    assert.ok(app.includes("function nearestBoulder() {\n    const heading = controlHeading()"));
    // Stone piles and cliff walls: acts, sector context, yields.
    assert.ok(app.includes('kind: "smashStonePile"'));
    assert.ok(app.includes("function smashStonePile("));
    assert.ok(app.includes("ctx.stone = true"));
    assert.ok(app.includes("ctx.rockFace = true"));
    assert.ok(app.includes("const heading = controlHeading(), fx = Math.sin(heading)"),
        "rock face follows aim/facing");
    // Damage persists and resets like boulders; cracks/exhaustion stay
    // with the existing mining rules.
    assert.ok(app.includes("rocks: hammerRocks.filter"));
    assert.ok(app.includes("updateHammerRock(rock);"));
    assert.ok(app.includes("refreshCrack(spot);"));
});

test("the camera starts close, zooms in steps and keeps a saved distance", () => {
    const { CameraDistance } = require("../assets/js/core.js");
    assert.ok(Math.abs(CameraDistance.zoom(CameraDistance.START, -1) - 5.3) < 1e-9);
    assert.equal(CameraDistance.zoom(5, -1), 4);
    assert.equal(CameraDistance.zoom(19.5, 1), 20);
    assert.equal(CameraDistance.restored(undefined), CameraDistance.START);
    assert.equal(CameraDistance.restored(10.1), CameraDistance.START, "the old start distance");
    assert.equal(CameraDistance.restored(8.7), 8.7);
    assert.equal(CameraDistance.restored(1), 4);
});
