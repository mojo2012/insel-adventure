"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const BowAim = require("../assets/js/bow-aim.js");
const Hunt = require("../assets/js/hunting.js");
["core"].forEach((name) => require("../assets/js/" + name + ".js"));
const { Tools, ToolAbilities: { Weapon }, GameData } = /** @type {any} */ (globalThis).InselAdventure;
const bow = Tools.settings("bow", Weapon), throwing = Tools.settings("spear", Weapon), { draw: hold } = GameData.hunting;

test("the marker direction is the camera view direction", () => {
    // yaw 0 looks towards -z, level.
    assert.deepEqual(BowAim.direction(0, 0), { x: 0, y: 0, z: -1 });
    // Positive pitch looks down (camera convention), negative up.
    assert.ok(BowAim.direction(0, 0.5).y < 0);
    assert.ok(BowAim.direction(0, -0.5).y > 0);
    for (const [yaw, pitch] of [[1.2, 0.3], [-2.4, -0.9], [3.1, 1.2]]) {
        const d = BowAim.direction(yaw, pitch);
        assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9);
        assert.ok(Math.abs(d.x + Math.sin(yaw) * Math.cos(pitch)) < 1e-9);
        assert.ok(Math.abs(d.z + Math.cos(yaw) * Math.cos(pitch)) < 1e-9);
    }
});

test("holding draws power up to full, a tap stays weak", () => {
    assert.equal(BowAim.powerAt(0), hold.tap);
    assert.equal(BowAim.powerAt(hold.full), 1);
    assert.equal(BowAim.powerAt(99), 1);
    assert.ok(BowAim.powerAt(0.2) > BowAim.powerAt(0.05));
    assert.ok(BowAim.speedFor(bow, 1) > BowAim.speedFor(bow, hold.tap));
    const v = BowAim.velocity(bow, 0, 0, 1);
    assert.ok(Math.abs(Math.hypot(v.x, v.y, v.z) - bow.speed[1]) < 1e-9);
    assert.equal(v.z, -bow.speed[1]);
});

test("a full-draw arrow drops with gravity and must be aimed above", () => {
    // Simulate the game's own projectile step: level shot, 20 m out.
    const v0 = BowAim.velocity(bow, Math.PI, 0, 1);
    const p = { x: 0, y: 1.6, z: 0, vx: v0.x, vy: v0.y, vz: v0.z };
    // yaw PI faces +z.
    let guard = 0;
    while (p.z < 20 && guard++ < 10000) {
        Hunt.fly(p, 1 / 240);
    }
    const dropped = 1.6 - p.y;
    assert.ok(dropped > 1.2 && dropped < 1.9, "drop " + dropped);
    assert.ok(Math.abs(dropped - BowAim.dropAt(bow.speed[1], 20)) < 0.1);
    // Aiming slightly up compensates and lands near eye height again.
    const v1 = BowAim.velocity(bow, Math.PI, -0.075, 1);
    const q = { x: 0, y: 1.6, z: 0, vx: v1.x, vy: v1.y, vz: v1.z };
    guard = 0;
    while (q.z < 20 && guard++ < 10000) {
        Hunt.fly(q, 1 / 240);
    }
    assert.ok(Math.abs(q.y - 1.6) < 0.35, "compensated height " + q.y);
    // A weak tap drops far more over the same distance.
    assert.ok(BowAim.dropAt(BowAim.speedFor(bow, hold.tap), 20) >
    BowAim.dropAt(bow.speed[1], 20) * 2);
});

test("draw lifecycle: hold costs stamina, release fires, cancel is free", () => {
    const draw = new BowAim.Draw();
    assert.equal(draw.release(), null);
    assert.equal(draw.cancel(), false);
    assert.equal(draw.step(1), 0);
    assert.equal(draw.start(), true);
    assert.equal(draw.start(), false);
    const cost = draw.step(hold.full);
    assert.ok(cost > 0);
    assert.equal(draw.full, true);
    assert.equal(draw.power, 1);
    const shot = draw.release();
    assert.equal(shot.power, 1);
    assert.equal(draw.drawing, false);
    // Cancel: no shot, back to idle.
    draw.start();
    draw.step(0.4);
    assert.equal(draw.cancel(), true);
    assert.equal(draw.drawing, false);
    assert.equal(draw.power, 0);
});

test("a long full hold sways, a fresh draw is steady", () => {
    const draw = new BowAim.Draw();
    draw.start();
    draw.step(hold.full);
    assert.equal(draw.sway(), 0);
    draw.step(hold.sway.after + 1);
    assert.ok(draw.sway() > 0);
    draw.step(60);
    assert.ok(draw.sway() <= 0.012);
});

test("spear wind-up speed grows with the hold, below the bow", () => {
    assert.equal(BowAim.speedFor(throwing, 1), throwing.speed[1]);
    assert.ok(BowAim.speedFor(throwing, hold.tap) > throwing.speed[0]);
    assert.ok(BowAim.speedFor(throwing, 1) < BowAim.speedFor(bow, 1));
    assert.equal(BowAim.speedFor(bow, 1), bow.speed[1]);
});

test("the white line ends where the projectile lands", () => {
    // Level full-draw shot from shoulder height over flat ground.
    const from = { x: 0, y: 1.6, z: 0 };
    const vel = BowAim.velocity(bow, Math.PI, 0, 1); // faces +z
    const path = BowAim.trajectory(from, vel, (p) => (p.y <= 0.05 ? "ground" : null));
    assert.equal(path.hit, "ground");
    assert.ok(path.points.length > 10);
    assert.ok(path.impact.y <= 0.05 && path.impact.z > 15);
    // The same flight through the game's projectile step lands there too.
    const p = { x: from.x, y: from.y, z: from.z, vx: vel.x, vy: vel.y, vz: vel.z };
    let guard = 0;
    while (p.y > 0.05 && guard++ < 10000) {
        Hunt.fly(p, 1 / 240);
    }
    assert.ok(Math.abs(p.z - path.impact.z) < 0.2, p.z + " vs " + path.impact.z);
    // More power flies farther and flatter; aiming up carries farther.
    const weak = BowAim.trajectory(from,
        { x: 0, y: 0, z: BowAim.speedFor(throwing, hold.tap) },
        (q) => (q.y <= 0.05 ? "ground" : null));
    const strong = BowAim.trajectory(from,
        { x: 0, y: 0, z: BowAim.speedFor(throwing, 1) },
        (q) => (q.y <= 0.05 ? "ground" : null));
    assert.ok(strong.impact.z > weak.impact.z);
    const lobbed = BowAim.trajectory(from, BowAim.velocity(bow, Math.PI, -0.35, 1),
        (q) => (q.y <= 0.05 ? "ground" : null));
    assert.ok(lobbed.impact.z > path.impact.z);
    // A wall stops the line at the wall, not behind it.
    const walled = BowAim.trajectory(from, vel, (q) => (q.z >= 8 ? "solid" : null));
    assert.equal(walled.hit, "solid");
    assert.ok(walled.impact.z >= 8 && walled.impact.z < 8.3);
});

test("aiming never takes the camera into the figure's eyes", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    for (const file of ["assets/js/player-view.js", "assets/js/ranged.js",
        "assets/js/player-input.js", "assets/js/aim-view.js"]) {
        assert.ok(!read(file).includes("aim.share"), file + " still blends to first person");
    }
    assert.ok(!read("assets/js/hunting-actions.js").includes("buildBowView"));
    // The white line and its impact ring are drawn while aiming.
    const ranged = read("assets/js/ranged.js");
    assert.ok(ranged.includes("trajLine") && ranged.includes("impactMark"));
    assert.ok(read("assets/js/hunting-actions.js").includes("thrustSpear"));
});

test("a shot carries only so far: bow about 70 m, spear about 30 m", () => {
    assert.ok(bow.range >= 60 && bow.range <= 80);
    assert.ok(throwing.range >= 25 && throwing.range <= 35);
    const from = { x: 0, y: 1.6, z: 0 };
    const ground = (p) => (p.y <= 0.05 ? "ground" : null);
    // A lobbed full-draw arrow would fly well past its range uncapped...
    const lobbed = BowAim.velocity(bow, Math.PI, -0.6, 1);
    const free = BowAim.trajectory(from, lobbed, ground);
    assert.ok(free.impact.z > bow.range + 20, "uncapped " + free.impact.z);
    // ...but capped, the dots end at the range, still in the air.
    const capped = BowAim.trajectory(from, lobbed, ground, bow.range);
    assert.equal(capped.hit, "range");
    assert.ok(Math.abs(capped.impact.z - bow.range) < 0.5);
    assert.ok(capped.impact.y > 1, "ends where it starts to fall, not on the ground");
    // The spear is capped much sooner.
    const spearVel = { x: 0, y: throwing.speed[1] * 0.6, z: throwing.speed[1] * 0.8 };
    const spear = BowAim.trajectory(from, spearVel, ground, throwing.range);
    assert.equal(spear.hit, "range");
    assert.ok(Math.abs(spear.impact.z - throwing.range) < 0.5);
    // A level shot lands long before its range and is not cut short.
    const level = BowAim.trajectory(from, BowAim.velocity(bow, Math.PI, 0, 1),
        ground, bow.range);
    assert.equal(level.hit, "ground");
    assert.ok(level.impact.z < bow.range);
});

test("the spent shot falls and cannot hit, the dots are capped too", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    const hunting = read("assets/js/hunting-actions.js");
    // Trajectory preview and real projectile share the same range.
    const ranged = read("assets/js/ranged.js");
    assert.ok(ranged.includes("stopAt(skill, p), skill.settings.range)"));
    assert.ok(hunting.includes("range: weaponOf(kind).settings.range"));
    assert.ok(hunting.includes("p.spent = true"));
    assert.ok(hunting.includes("if (!p.remote && !p.spent)"),
        "a spent shot hits no game");
    // Dots, not a ribbon line.
    assert.ok(ranged.includes("THREE.Points"), "flight shown as dots");
    assert.ok(!ranged.includes("TRAJ_MAX * 2 * 3"), "no ribbon geometry left");
});

test("aiming slides the camera over the shoulder, easing both ways", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    const view = read("assets/js/player-view.js");
    assert.ok(view.includes("aimSide"), "side blend exists");
    assert.ok(view.includes("ranged.aim.draw.drawing"),
        "drawing drives the side camera");
    assert.ok(view.includes("dt / AIMING.in") && view.includes("dt / AIMING.out"),
        "eases in and back out");
    // Sideways offset, not just closer behind: a right vector is used.
    assert.ok(view.includes("rx * AIMING.right"), "camera stands beside the figure");
    assert.ok(view.includes("groundSight(eyeY2"), "slope collision for the side camera");
    // Still never first person.
    assert.ok(!view.includes("aim.share"));
});

test("after the shot the camera stays at the side for two seconds, after giving up it does not", () => {
    const read = (/** @type {string} */ f) => require("node:fs").readFileSync(__dirname + "/../" + f, "utf8");
    const shots = read("assets/js/ranged.js"), view = read("assets/js/player-view.js");
    assert.match(read("assets/js/data/camera.js"), /watches: 2 /);
    assert.equal(shots.split("aim.watching = ").length, 2, "only a shot starts it");
    assert.match(shots.slice(shots.indexOf("function releaseAim")), /aim\.watching = [\s\S]*?loosed/);
    assert.match(view, /const aiming = !slowOrbit && overShoulder\(\)/);
});

test("every tool that flies is aimed the same way and says itself what happens", () => {
    const { ToolAbilities: { Aimed, CastsLine }, Tools: all } = /** @type {any} */ (globalThis).InselAdventure;
    assert.deepEqual(all.able(Aimed).map((/** @type {any} */ skill) => skill.tool).sort(), ["bow", "rod", "spear"]);
    const /** @type {any[]} */ done = [];
    const game = {
        S: { inv: { arrow: 1 } }, tire: () => {}, refreshToolVisibility: () => {}, ranged: { swing: () => {} },
        hunting: { thrownSpear: null, animalAt: () => null, launch: (/** @type {any} */ w) => ({ kind: w.missile, at: done.push(w.tool) }) },
        angling: { fishing: { phase: "idle" }, fishable: (/** @type {number} */ x) => x > 5, cast: (/** @type {any} */ w) => done.push(w.tool) }
    };
    const skill = (/** @type {string} */ id) => all.skill(id, Aimed);
    for (const id of ["bow", "spear", "rod"]) {
        assert.equal(skill(id).lacks(game), "", id);
        assert.equal(skill(id).away(game), false, id);
        assert.equal(skill(id).use(game), skill(id).action, id);
        skill(id).loosed(game, {});
    }
    assert.deepEqual(done, ["bow", "spear", "rod"]);
    assert.ok(skill("bow").lacks(game), "the last arrow is gone");
    assert.equal(skill("spear").away(game), true, "it has to be picked up first");
    game.angling.fishing.phase = "waiting";
    assert.equal(skill("rod").use(game), null, "the line is out");
    const rod = all.skill("rod", CastsLine), lands = (/** @type {string} */ hit, /** @type {number} */ x) => rod.lands(game, { hit, impact: { x, z: 0 } });
    assert.deepEqual([lands("water", 9), lands("water", 1), lands("ground", 9)], [true, false, false]);
});

test("a cast reaches from the bank to far out, by how long it is held", () => {
    const { ToolAbilities: { Aimed }, Tools: all } = /** @type {any} */ (globalThis).InselAdventure, rod = all.settings("rod", Aimed);
    const reach = (/** @type {number} */ power) => BowAim.trajectory({ x: 0, y: 1.6, z: 0 }, BowAim.velocity(rod, Math.PI, -rod.raise, power),
        (/** @type {any} */ p) => (p.y <= 0 ? "water" : null), rod.range).impact.z;
    assert.ok(reach(BowAim.powerAt(0)) < 9, "a tap " + reach(BowAim.powerAt(0)));
    assert.ok(reach(1) > 11 && reach(1) < 20, "fully drawn " + reach(1));
});
