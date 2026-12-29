"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { Catalogs, CabinetStorage, BirchRules } = require("../assets/js/core.js");
const Hunt = require("../assets/js/hunting.js");

const animal = (kind, x, z, more) => Object.assign({ kind, x, z, y: 0, size: 1, heading: 1, speed: 0 }, more);
const { hunting } = globalThis.InselAdventure.GameData;
const { Tools, ToolAbilities: { Weapon } } = /** @type {any} */ (globalThis).InselAdventure;
const { alive, Animals, Abilities: { Health, LeavesCarcass, Meat } } = require("./animal-kit.js");
/** Is it down after these blows? @param {string} kind @param {number[]} blows */
const down = (kind, ...blows) => {
    const health = alive(kind).get(Health); return blows.map((damage) => health.hurt(damage));
};
const bow = Tools.settings("bow", Weapon), spear = Tools.settings("spear", Weapon);

test("small game is picked up at once and needs one arrow, but two thrusts for a monkey", () => {
    for (const kind of ["monkey", "macaw"]) {
        const a = alive(kind);
        assert.equal(a.has(LeavesCarcass), false);
        assert.equal(a.get(Meat).amount, 1);
        for (const strike of [bow, spear]) {
            assert.deepEqual(down(kind, strike.damage), [true], kind);
        }
    }
    assert.deepEqual(down("monkey", spear.thrust.damage, spear.thrust.damage), [false, true]);
    assert.deepEqual(down("macaw", spear.thrust.damage), [true]);
    assert.equal(Animals.ability("shark", Meat), null);
});

test("gravity bends the flight", () => {
    const p = Hunt.fly({ x: 0, y: 10, z: 0, vx: 20, vy: 5, vz: 0 }, 0.5);
    assert.equal(p.x, 10);
    assert.ok(p.y < 12.5);
});

test("a calm deer falls at once, a startled one needs two hits", () => {
    assert.deepEqual(down("deer", spear.damage * spear.unaware), [true]);
    assert.deepEqual(down("deer", spear.damage, spear.damage), [false, true]);
});

test("only what is in front and in reach is aimed at", () => {
    const from = { x: 0, y: 0, z: 0 }, near = animal("deer", 1, 10), list = [animal("deer", 0, -5), animal("deer", 0, 90), near];
    assert.equal(Hunt.pick(from, 0, spear.sees, list), near);
    near.dead = true;
    assert.equal(Hunt.pick(from, 0, spear.sees, list), null);
});

test("herds recover after a while and hunting survives saving", () => {
    const h = new Hunt(), back = new Hunt();
    h.take("l1,2", 10); h.take("l1,2", 12);
    back.restore(JSON.parse(JSON.stringify(h.serialize())), 13);
    assert.equal(back.missing("l1,2", 13), 2);
    assert.equal(back.missing("l1,2", 12 + hunting.backHours), 0);
    back.restore([["x"], null, ["y", -1, 99], ["z", 1, 5]], 13);
    assert.deepEqual(back.serialize(), []);
});

test("spear, meat and roast belong to the game", () => {
    assert.equal(Catalogs.toolOrder[7], "spear");   // merged belt: bow 7, spear 8, sickle 9
    assert.equal(BirchRules.recipeOption("roast", { inv: { meat: 1 } }).reason, "fire");
    assert.ok(BirchRules.recipeOption("roast", { inv: { meat: 1 }, nearFire: true }).enabled);
    for (const item of ["meat", "roast"]) {
        assert.ok(CabinetStorage.ITEMS.includes(item));
    }
});
