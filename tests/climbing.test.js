"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
require("../assets/js/terrain-model.js");
const { ClimbRules, SlopeSurface, TreeSurface } = require("../assets/js/climbing.js");
const VineRocks = require("../assets/js/vine-rocks.js"), { TowerSurface, VineRockField } = VineRocks;
const { aVineRock } = require("./a-vine-rock.js");

const rock = () => aVineRock(VineRocks, { x: 100, z: -40, y: 5, vine: 0 }, 12);
const flat = () => 5;

test("bare rock is dangerous, more so when tired or in rain", () => {
    const fall = (rain, stamina, metres) => 1 - Math.pow(1 - ClimbRules.slipPerMetre(rain, stamina), metres);
    assert.ok(fall(0, 100, 10) > 0.5, "ten metres go wrong more often than not");
    assert.ok(fall(0, 100, 10) < 0.7);
    assert.ok(ClimbRules.slipPerMetre(1, 100) > 1.8 * ClimbRules.slipPerMetre(0, 100));
    assert.ok(ClimbRules.slipPerMetre(0, 5) > 2 * ClimbRules.slipPerMetre(0, 100));
    /* The risk belongs to the way, not to the number of frames. */
    let kept = 1;
    for (let i = 0; i < 100; i++) {
        kept *= ClimbRules.slips(0.01, 0, 100, 1 - Math.pow(1 - ClimbRules.slipPerMetre(0, 100), 0.01) - 1e-9) ? 1 - ClimbRules.slipPerMetre(0, 100) * 0.01 : 0;
    }
    assert.ok(Math.abs(kept - (1 - ClimbRules.slipPerMetre(0, 100))) < 0.01);
});

test("falls hurt with their height", () => {
    assert.equal(ClimbRules.fallDamage(1), 0);
    assert.ok(ClimbRules.fallDamage(5) > 15 && ClimbRules.fallDamage(5) < 35);
    assert.ok(ClimbRules.fallDamage(40) <= 95 && ClimbRules.fallDamage(40) > 90);
});

test("a rock is stacked blocks with overhangs, a broken top and firm walls", () => {
    const r = rock(), field = new VineRockField([r], flat);
    let overhangs = 0, rimMin = 1e9, rimMax = 0;
    for (let k = 0; k < 48; k++) {
        const a = k / 48 * Math.PI * 2;
        let last = r.radiusAt(a, -2);
        for (let y = -1.5; y <= r.h; y += 0.45) {
            const d = r.radiusAt(a, y);
            if (d > last + 0.05) {
                overhangs++;
            }
            assert.ok(Math.abs(d - last) < 0.75, "blocks step, they do not float");
            assert.ok(d > r.r * 0.3 && d < r.r * 1.45, "the tower keeps its girth");
            last = d;
        }
        rimMin = Math.min(rimMin, r.radiusAt(a, r.h));
        rimMax = Math.max(rimMax, r.radiusAt(a, r.h));
    }
    assert.ok(overhangs > 40, "blocks jut out over the ones below: " + overhangs);
    assert.ok(rimMax > r.r * 0.55, "the top is a broken plateau, not a cone point");
    assert.ok(rimMax - rimMin > 0.8, "the crest is uneven block by block");
    for (let k = 0; k < 24; k++) {
        const a = k / 24 * Math.PI * 2;
        const top = r.heightAt(r.x + Math.cos(a) * 1.5, r.z + Math.sin(a) * 1.5);
        assert.ok(Math.abs(top - 17) < 0.8);
        /* Walking into the wall from outside stops in front of it. */
        const out = field.resolve(r.x + Math.cos(a) * 4, r.z + Math.sin(a) * 4, 5, 0.42);
        assert.ok(Math.hypot(out.x - r.x, out.z - r.z) >= r.radiusAt(a, 0.9) + 0.41);
    }
    assert.equal(field.floorAt(r.x, r.z, 5), null, "nobody stands on it from below");
    assert.ok(field.floorAt(r.x, r.z, 17.5) > 16);
});

test("vines lead from the foot to the top and back", () => {
    const r = rock(), field = new VineRockField([r], flat);
    const x = r.x + r.radiusAt(0, 0.9) + 0.5, up = field.climbFrom(x, 5, r.z, -1, 0);
    assert.ok(up && up.safe && !up.down);
    assert.equal(field.climbFrom(x, 5, r.z, 1, 0), null, "looking away");
    let end = null, n = 0;
    while (!end && n++ < 1000) {
        end = up.surface.move(0.05, 0);
    }
    assert.equal(end, "top");
    const top = up.surface.exit("top");
    assert.ok(field.floorAt(top.x, top.z, top.y) !== null);
    const down = field.climbFrom(top.x, top.y, top.z, 1, 0);
    assert.ok(down && down.down);
    end = null; n = 0;
    while (!end && n++ < 1000) {
        end = down.surface.move(-0.05, 0);
    }
    assert.equal(end, "bottom");
    assert.equal(down.surface.exit("bottom").y, 5);
});

test("the hands reach the rim of a vine rock before the climb ends", () => {
    const r = rock(), s = new TowerSurface(r, 0, 4, flat);
    let edge = null, end = null;
    while (!edge && !end) {
        edge = s.edge(); if (!edge) {
            end = s.move(0.05, 0);
        }
    }
    assert.ok(edge && !end);
    const rise = edge.y - s.at().y;
    assert.ok(rise > 1.2 && rise <= 1.45, "rise " + rise);
    assert.ok(edge.nx < -0.99 && edge.to.x < edge.x - 0.4);
    assert.ok(new VineRockField([r], flat).floorAt(edge.to.x, edge.to.z, edge.to.y) !== null);
});

test("beside the vines the rock is bare", () => {
    const s = new TowerSurface(rock(), 0, 4, flat);
    assert.equal(s.at().safe, true);
    for (let i = 0; i < 60; i++) {
        s.move(0, 0.1);
    }
    assert.equal(s.at().safe, false);
});

test("a cliff of the terrain can be climbed from foot to edge", () => {
    const world = { ground: (x) => Math.min(20, Math.max(0, (x - 10) * 2.5)) };
    assert.equal(SlopeSurface.find(world, 0, 0, 1, 0), null, "level ground");
    assert.equal(SlopeSurface.find(world, 9.6, 0, -1, 0), null, "looking away");
    const s = SlopeSurface.find(world, 9.6, 0, 1, 0);
    assert.ok(s);
    let end = null, n = 0;
    while (!end && n++ < 2000) {
        end = s.move(0.05, 0);
    }
    assert.equal(end, "top");
    assert.ok(s.exit("top").y > 18.5);
    end = null; n = 0;
    while (!end && n++ < 2000) {
        end = s.move(-0.05, 0);
    }
    assert.equal(end, "bottom");
});

test("a trunk can be climbed up to the crown, around and down again", () => {
    const trunk = (height, r) => ({ height, radius: (t) => r * (1 - t * 0.5), axis: (t) => ({ x: 20 + t * 0.4, y: 4.9 + t * height, z: 7 }) });
    const s = new TreeSurface(trunk(9, 0.3), 21.5, 7, flat);
    assert.ok(s.climbable && s.at().safe && !s.perched);
    assert.equal(s.at().y, 5);
    for (let i = 0; i < 400; i++) {
        assert.equal(s.move(0.05, 0), null);
    }
    assert.ok(s.perched);
    assert.ok(Math.abs(s.at().y - (4.9 + 9 - 1.7)) < 1e-6, "hands at the end of the trunk");
    const before = s.at();
    for (let i = 0; i < 20; i++) {
        s.move(0, 0.07);
    }
    assert.ok(s.at().nx < 0 && before.nx > 0, "on the other side");
    let end = null, n = 0;
    while (!end && n++ < 1000) {
        end = s.move(-0.05, 0);
    }
    assert.equal(end, "bottom");
    assert.equal(s.exit().y, 5);
    assert.equal(new TreeSurface(trunk(2.2, 0.3), 21, 7, flat).climbable, false, "too low");
    assert.equal(new TreeSurface(trunk(6, 0.05), 21, 7, flat).climbable, false, "too thin");
});

test("the action key on a palm harvests or explains, but never slides down", () => {
    assert.equal(ClimbRules.treeAction(true, false, 3), "climb",
        "below the crown E only says to climb on");
    assert.equal(ClimbRules.treeAction(true, true, 3), "harvest");
    assert.equal(ClimbRules.treeAction(true, true, 1), "harvest");
    assert.equal(ClimbRules.treeAction(true, true, 0), "none",
        "no ripe nuts: report it and stay up");
    assert.equal(ClimbRules.treeAction(false, true, 0), "slide",
        "other trees keep their slide");
    const trunk = { height: 9, radius: () => 0.3, axis: (t) => ({ x: 20, y: 4.9 + t * 9, z: 7 }) };
    const s = new TreeSurface(trunk, 21.5, 7, flat);
    s.y = s.top - 0.86;
    assert.equal(s.atCrown, false);
    s.y = s.top - 0.85;
    assert.equal(s.atCrown, true, "hands reach the nuts below the perch");
    assert.equal(s.perched, false);
});

test("the smoother the wall, the slower, harder and more slippery the climb", () => {
    const smooth = 0.1, ordinary = 0.5, mossy = 0.85;
    assert.ok(ClimbRules.slipPerMetre(0, 100, smooth) > 2.5 * ClimbRules.slipPerMetre(0, 100, mossy));
    assert.ok(ClimbRules.slipPerMetre(0, 100, smooth) > ClimbRules.slipPerMetre(0, 100, ordinary));
    assert.ok(ClimbRules.slipPerMetre(0, 100, mossy) < ClimbRules.slipPerMetre(0, 100, ordinary));
    /* Ordinary rock keeps the old risk, so old routes feel the same. */
    assert.ok(Math.abs(ClimbRules.slipPerMetre(0, 100) - 0.075) < 1e-9);
    assert.ok(Math.abs(ClimbRules.slipPerMetre(0, 100, ordinary) - 0.075) < 1e-9);
    assert.ok(ClimbRules.pace(smooth) < 0.65 && ClimbRules.pace(mossy) > 1);
    assert.ok(ClimbRules.effort(smooth) > ClimbRules.effort(ordinary));
    assert.ok(ClimbRules.effort(mossy) < ClimbRules.effort(ordinary));
    /* Ten metres of polished stone go wrong far more often than moss. */
    const fall = (grip) => 1 - Math.pow(1 - ClimbRules.slipPerMetre(0, 100, grip), 10);
    assert.ok(fall(smooth) > 0.7 && fall(mossy) < 0.35);
    assert.equal(ClimbRules.gripName(1, true), "Ranken");
    assert.equal(ClimbRules.gripName(0.85, false), "Moos und Risse");
    assert.equal(ClimbRules.gripName(0.1, false), "spiegelglatter Fels");
});

test("pushing at a continuous wall starts the climb, a ledge never does", () => {
    const pushing = { push: 1, dwell: 0.3, rise: 9, down: false, gear: false,
        grounded: true, swimming: false, resting: false, busy: false, stamina: 80, cooldown: 0 };
    assert.equal(ClimbRules.wantsAutoClimb(pushing), true);
    /* A ledge one pulls oneself onto by jumping: too little wall above. */
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, rise: 1.9 }), false);
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, rise: 2.9 }), false);
    /* Walking along the foot of the wall is not pushing into it. */
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, push: 0.2 }), false);
    /* A brush past the wall is not a decision to climb it. */
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, dwell: 0.05 }), false);
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, down: true }), false, "not down from the top");
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, gear: true }), false, "ladders stay a choice");
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, swimming: true }), false);
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, grounded: false }), false, "jumping keeps the ledge grab");
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, busy: true }), false, "work and aiming are not interrupted");
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, stamina: 5 }), false, "too exhausted to grab hold");
    assert.equal(ClimbRules.wantsAutoClimb({ ...pushing, cooldown: 0.5 }), false, "no instant re-grab after letting go");
});

test("a steep bank with a top to pull onto is no continuous wall", () => {
    /* Two metres of steep bank, then level ground: jump and pull up. */
    const bank = { ground: (x) => Math.min(2, Math.max(0, (x - 10) * 2.5)) };
    assert.equal(SlopeSurface.find(bank, 9.6, 0, 1, 0), null);
    /* The same face going on up is a wall to grab by pushing. */
    const wall = { ground: (x) => Math.min(20, Math.max(0, (x - 10) * 2.5)) };
    const s = SlopeSurface.find(wall, 9.6, 0, 1, 0);
    assert.ok(s && s.wallRise() >= ClimbRules.autoRise);
});

test("terrain faces have patches of good and bad holds, steeper is smoother", () => {
    const face = (slope, extra) => new SlopeSurface(
        { ground: (x) => x * slope, ...(extra || {}) }, 40, -25);
    const gentle = face(1.6), steep = face(5);
    assert.ok(steep.grip() < gentle.grip(), "the same patch, worn smoother");
    assert.equal(face(2.5).grip(), face(2.5).grip(), "same wall, same holds");
    assert.ok(face(2.5, { grip: () => 0.22 }).grip() > face(2.5).grip(), "blocky crag holds better");
    const grips = new Set();
    for (let x = 0; x < 400; x += 17) {
        grips.add(new SlopeSurface({ ground: (gx) => gx * 2.5 }, x, x * 0.7).grip().toFixed(2));
    }
    assert.ok(grips.size > 8, "holds vary from place to place: " + [...grips].join(","));
    for (const g of grips) {
        assert.ok(+g >= 0.05 && +g <= 0.9);
    }
});

test("on a vine rock the vines hold outright and the bare side varies", () => {
    const r = rock();
    const vines = new TowerSurface(r, 0, 4, flat);
    assert.equal(vines.at().safe, true);
    assert.equal(vines.at().grip, 1);
    assert.ok(vines.wallRise() > 7);
    const bare = [];
    for (let k = 0; k < 24; k++) {
        const s = new TowerSurface(r, Math.PI + k / 24 * Math.PI, 4, flat);
        if (!s.at().safe) {
            bare.push(s.at().grip);
        }
    }
    assert.ok(bare.length > 8);
    assert.ok(Math.max(...bare) - Math.min(...bare) > 0.08, "moss, fissures and steps change the holds");
    for (const g of bare) {
        assert.ok(g >= 0.08 && g <= 0.88 && g < 1);
    }
    const high = new TowerSurface(r, Math.PI, 10, flat);
    assert.ok(high.wallRise() < vines.wallRise());
});

test("a tumble ends where something holds, not while it goes on down", () => {
    const { ClimbRules: rules } = globalThis.InselAdventure.Climbing;
    const falling = { low: 50, held: 0 };
    for (let i = 0; i < 600; i++) {
        assert.equal(rules.caught(falling, 50 - i / 60 * 2, 1 / 60), false, "still going down");
    }
    const gully = { low: 50, held: 0 };
    let steps = 0;
    while (!rules.caught(gully, 50 + 0.2 * Math.sin(steps), 1 / 60) && steps < 600) {
        steps++;
    }
    assert.ok(steps > 30 && steps < 60, "caught after " + steps + " steps");
});
