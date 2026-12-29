"use strict";
/* The places something is made at, with their real models. */
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
/** @type {any} */ (globalThis).self = globalThis;
asset("three.min.js");
asset("gltf-loader.min.js");
const { load } = asset("js/model-store.js");
asset("js/core.js");
asset("js/hearth-model.js");
const IA = /** @type {any} */ (globalThis).InselAdventure, THREE = /** @type {any} */ (globalThis).THREE;
const { Catalogs, Entities, EntityWorld } = IA, { Workshop, Hearth, BuildPlan, Placement, Solid } = IA.Abilities, DIR = path.join(__dirname, "..", "assets", "models");
const KINDS = /** @type {string[]} */ (Workshop.kinds());
/** @type {any} */
let models;
test.before(async () => {
    IA.ModelData = Object.fromEntries(KINDS.map((kind) => [kind, fs.readFileSync(path.join(DIR, kind + ".glb")).toString("base64")]));
    models = await load(THREE);
});

/** @param {any} [state] */
function island(state) {
    const S = Object.assign({ px: 0, pz: 0, playTime: 100, inv: {} }, state), /** @type {number[]} */ radii = [];
    const world = new EntityWorld({
        S, dark: () => true, show() {}, hide() {},
        collisionGrid: { add: (/** @type {number} */ _x, /** @type {number} */ _z, /** @type {number} */ r) => {
            radii.push(r); return {};
        }, remove() {} },
        stoke: (/** @type {any} */ entity, /** @type {any} */ settings) => IA.HearthModel.create(THREE, entity, settings),
        shape(/** @type {any} */ entity) {
            const made = models.make(entity.constructor.model, 0.5);
            entity.group = made.group; entity.body = made.collider; entity.part = made.part;
        }
    });
    return { S, world, radii };
}
/** @param {any} place */
const hearthOf = (place) => place.get(Hearth);

test("workshops, recipes and the room they take belong together", () => {
    assert.deepEqual(KINDS, ["furnace", "kiln", "forge", "smokehouse", "saltPan"]);
    for (const kind of KINDS) {
        const of = (/** @type {any} */ Skill) => Entities.settings(kind, Skill), shop = of(Workshop), solid = of(Solid).radius;
        assert.ok(of(BuildPlan).tools.includes("hammer") && of(Placement).clear > solid, kind);
        assert.ok(Catalogs.buildOrder.includes(kind));
        assert.ok(shop.reach > solid + 1, "the player gets close enough to " + kind);
        for (const product of shop.makes) {
            assert.equal(IA.BirchRules.missingPlace(Catalogs.recipes[product], { nearSea: true }), kind, product);
        }
    }
    for (const [type, recipe] of Object.entries(Catalogs.recipes)) {
        const place = IA.BirchRules.missingPlace(recipe, { nearSea: true, nearFire: true });
        if (place) {
            assert.ok(Catalogs.workshops[place].makes.includes(type), type + " heats its workplace");
        }
    }
});

test("every workshop is built, found, heated, saved and loaded", () => {
    const { S, world, radii } = island();
    KINDS.forEach((kind, i) => {
        const place = world.place(kind, { x: 50 * i, z: 10, rot: 0.25 }), look = hearthOf(place).look;
        assert.equal(radii[i], Entities.settings(kind, Solid).radius);
        S.px = 50 * i; S.pz = 8;
        assert.deepEqual(Workshop.here(world), [place]);
        const near = "near" + kind[0]?.toUpperCase() + kind.slice(1);
        assert.deepEqual(Object.entries(Workshop.context(world)).filter(([, there]) => there).map(([name]) => name), [near]);
        assert.equal(Hearth.warms(world), false, "cold");
        Workshop.work(world, Catalogs.workshops[kind].makes[0]);
        assert.equal(hearthOf(place).left, 90);
        assert.equal(Hearth.warms(world), kind !== "kiln", kind);
        world.update(0.1);
        assert.ok(look.light.intensity > 0, kind + " gives light");
        assert.ok(look.glowing.every((/** @type {any} */ part) => part.material.emissiveIntensity > part.cold), kind + " glows");
        assert.ok(look.flames ? look.flames.visible : look.smoke.visible, kind + " burns");
        S.px = -500;
        assert.deepEqual(Workshop.here(world), []);
        world.update(0.1);
        assert.equal(look.light.intensity, 0, "no light far away");
    });
    const saved = JSON.parse(JSON.stringify(world.save()));
    assert.deepEqual(saved.kilns, [[50, 10, 0.25, 90]]);
    /* Heat is saved as seconds left, whatever the clock says there. */
    const other = island({ playTime: 7 });
    for (const kind of KINDS) {
        for (const entry of saved[Entities.get(kind).saveAs]) {
            other.world.place(kind, EntityWorld.read(Entities.get(kind), entry));
        }
    }
    assert.deepEqual(JSON.parse(JSON.stringify(other.world.save())), saved);
    other.S.playTime += 1000;
    assert.deepEqual(other.world.save().kilns, [[50, 10, 0.25, 0]], "a cold one saves no heat");
});

test("each workshop glows for itself, and work on something else leaves it cold", () => {
    const { S, world } = island(), hot = world.place("forge", { x: 0, z: 0, saved: [50] }), cold = world.place("forge", { x: 8, z: 0 });
    S.playTime += 1;
    world.update(0.1);
    const glow = (/** @type {any} */ place) => hearthOf(place).look.glowing[0].material.emissiveIntensity;
    assert.ok(glow(hot) > 1);
    assert.equal(glow(cold), 0.12);
    assert.equal(hearthOf(cold).look.flames.visible, false);
    S.px = 8;
    Workshop.work(world, "brick");
    assert.equal(hearthOf(cold).hot, false);
});

test("the nearest one counts, one of each kind", () => {
    const { world } = island(), far = world.place("forge", { x: 0, z: 4 }), kiln = world.place("kiln", { x: 0, z: -3 }), forge = world.place("forge", { x: 2, z: 0 });
    assert.deepEqual(Workshop.here(world), [forge, kiln]);
    Workshop.work(world, "ironBar");
    assert.deepEqual([far, kiln, forge].map((place) => hearthOf(place).hot), [false, false, true]);
});

test("damaged heat in a save makes no trouble, and there is a most", () => {
    const { world } = island(), left = (/** @type {any} */ saved) => hearthOf(world.make("furnace", { x: 0, z: 0, saved: [saved] })).left;
    assert.deepEqual([undefined, null, "x", -5, 9999].map(left), [0, 0, 0, 0, 600]);
});

test("in multiplayer the work of others heats it here, too", () => {
    const { world } = island(), place = world.place("furnace", { x: 0, z: 0, saved: [30] });
    place.merge([80]);
    assert.equal(hearthOf(place).left, 80);
    for (const other of [0, 82, null, undefined, "x"]) {
        place.merge([other]);
    }
    assert.equal(hearthOf(place).left, 80, "colder or damaged states change nothing");
});

test("the prompt says what one makes, what is missing and that it is still hot", () => {
    const { S, world } = island(), at = (/** @type {string} */ kind, /** @type {any} */ inv, more = {}) => {
        const place = world.place(kind, { x: 0, z: 0 }), words = Catalogs.buildings[kind];
        const said = place.get(Workshop).prompt({ inv, ...Workshop.context(world), ...more });
        world.reset();
        return Object.keys(words).filter((key) => /^(ready|need|also|still)/.test(key) && said.includes(words[key])).sort();
    };
    assert.deepEqual(at("furnace", { clay: 2, wood: 1 }), ["ready"]);
    assert.deepEqual(at("furnace", { clay: 2, charcoal: 1 }), ["readyCharcoal"]);
    assert.deepEqual(at("furnace", { clay: 2, coal: 1 }), ["readyCoal"]);
    assert.deepEqual(at("furnace", { clay: 2 }), ["needFuel"]);
    assert.deepEqual(at("furnace", { wood: 1 }), ["need"]);
    assert.deepEqual(at("kiln", {}), ["need"]);
    assert.deepEqual(at("forge", {}), ["ready"]);
    assert.deepEqual(at("saltPan", { wood: 1 }), ["alsoHere", "needSea"]);
    assert.deepEqual(at("saltPan", { charcoal: 1 }, { nearSea: true }), ["alsoHere", "readyCharcoal"]);
    assert.deepEqual(at("saltPan", {}, { nearSea: true }), ["alsoHere", "need"]);
    const forge = world.place("forge", { x: S.px, z: S.pz, saved: [9] });
    assert.ok(forge.get(Workshop).prompt({ inv: {} }).includes(Catalogs.buildings.forge.stillHot));
});
