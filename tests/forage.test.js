"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js");
const { Catalogs, CabinetStorage, GameState, SeaLifeRules } = IA;

const { Wilds, WildAbilities: A } = /** @type {any} */ (globalThis).InselAdventure;
/** The items a place gives. @param {any} Skill @returns {string[]} */
const from = (Skill) => Wilds.able(Skill).map((/** @type {any} */ one) => Wilds.settings(one.kind, A.Gives).item);
const MUSHROOMS = from(A.GrowsInWoods), FLOWERS = from(A.GrowsInMeadows);
const isFood = (/** @type {string} */ type) => !!IA.Items.trait(type, IA.ItemAbilities.Food);

test("fallen coconuts lie only within the palm drip radius, loose wood beside trees", () => {
    const under = Wilds.ability("coconut", A.UnderPalms), beside = Wilds.ability("wood", A.BesideTrees);
    assert.deepEqual([under.drip(0.5), under.drip(2), under.drip(4)], [1.6, 3, 3]);
    assert.ok(beside.fits(1.5, 0.6));
    assert.ok(beside.fits(3.5, 0.4));
    assert.equal(beside.fits(3.5, 0.02), false);
    assert.equal(beside.fits(14, 0.9), false);
});

/** An island of one palm and one other tree. */
const island = () => {
    let n = 0;
    const palm = { x: 100, z: 0, s: 2 }, tree = { x: -100, z: 0, s: 1 }, /** @type {any[]} */ lies = [], random = () => (n = (n * 7 + 3) % 101) / 101;
    return { random, chance: random, palms: [palm], trees: [tree], nearest: (/** @type {any[]} */ list) => list[0], free: () => true, forest: () => 1, scaled: (/** @type {number} */ h) => h,
        open: (/** @type {number} */ _volcano, /** @type {any} */ fits) => fits({ height: 60, coast: 0.5, moisture: 0 }) ? { x: 0, z: 0 } : null, put: (/** @type {any} */ at) => lies.push(at), lies };
};

test("every kind of pile is strewn where it belongs, as many as it says", () => {
    const near = (/** @type {any} */ at, /** @type {number} */ x) => Math.hypot(at.x - x, at.z);
    for (const [kind, x, most] of /** @type {[string, number, number][]} */ ([["coconut", 100, 3], ["wood", -100, 3.5], ["berry", 0, 0], ["stone", 0, 0]])) {
        const land = island();
        Wilds.ability(kind, A.Strewn).strew(land, 20);
        assert.equal(land.lies.length, 20, kind);
        for (const at of land.lies) {
            assert.ok(near(at, x) <= most + 1e-9, kind);
        }
    }
    assert.deepEqual(Wilds.able(A.Strewn).map((/** @type {any} */ one) => one.kind), ["coconut", "berry", "wood", "stone"], "old saves know the piles by their number in this order");
    const open = Wilds.ability("berry", A.InTheOpen), at = (/** @type {any} */ other) => open.suits({ height: 20, coast: 0.5, moisture: 0, ...other }, island());
    assert.deepEqual([at({}), at({ height: 1 }), at({ height: 200 }), at({ moisture: -0.8 })], [true, false, false, false]);
});

test("piles are laid of the files of their kind, and the bushes stay when the berries are picked", () => {
    for (const { kind, ability } of Wilds.able(A.Pile)) {
        const /** @type {any[]} */ laid = [], models = Wilds.get(kind).models;
        ability.lay({ random: () => 0.5, height: () => 7, base: () => 7, leaf: () => 1, rock: () => 2,
            add: (/** @type {string} */ model, /** @type {number[]} */ [x, y, z], /** @type {any} */ _turned, /** @type {number[]} */ [sx, sy, sz], /** @type {any} */ _colour, /** @type {any} */ gone) => {
                assert.ok(models.includes(model), kind);
                assert.ok(Math.hypot(Number(x) - 5, Number(z) - 5) < 2 && Number(y) > 6.9 && Number(y) < 9, kind);
                const one = { x, y, z, sx, sy, sz, model, gone };
                laid.push(one);
                return one;
            } }, 5, 5, models);
        assert.deepEqual([...new Set(laid.map((one) => one.model))], models, kind);
        assert.deepEqual([...new Set(laid.filter((one) => one.gone === false).map((one) => one.model))], kind === "berry" ? ["nature/shrub"] : [], kind);
        assert.ok(Wilds.ability(kind, A.Strewn), kind);
        assert.ok(IA.Items.trait(Wilds.settings(kind, A.Gives).item, IA.ItemAbilities.Gathered), kind + " grows back");
    }
});

test("mushrooms need dense forest shade, flowers a meadow", () => {
    const wood = { height: 20, coast: 0.5, lake: false, river: 50, forest: 0.8, moisture: 0.1, slope: 0.3, meadow: 0 }, same = (/** @type {number} */ h) => h;
    const suits = (/** @type {any} */ other) => A.GrowsInWoods.suits({ ...wood, ...other }, same);
    assert.ok(suits({}));
    for (const other of [{ forest: 0.3 }, { forest: 0.05 }, { moisture: -0.7 }, { slope: 1.1 }, { height: 1 }, { height: 200 }, { lake: true }, { coast: 0.99 }, { river: 3 }]) {
        assert.equal(suits(other), false, JSON.stringify(other));
    }
    assert.ok(A.GrowsInWoods.suits({ ...wood, height: 150 }, (/** @type {number} */ h) => h * 2), "heights grow with the mountains");
    assert.equal(A.GrowsInMeadows.suits(wood, same), false);
    assert.ok(A.GrowsInMeadows.suits({ ...wood, meadow: 0.6 }, same));
});

test("a new kind only has to say its share", () => {
    const list = [["a", 1], ["b", 3], ["c", 0]], pick = (/** @type {number} */ roll) => Wilds.pick(list, (/** @type {any} */ one) => one[1], roll)[0];
    assert.deepEqual([0, 0.24, 0.26, 0.999].map(pick), ["a", "a", "b", "b"]);
    class Moss extends /** @type {any} */ (globalThis).InselAdventure.Wild {}
    Object.assign(Moss, { id: "moss", models: ["plants/moss"], abilities: [new A.GrowsInWoods({ share: "often", size: [1, 2] })] });
    assert.throws(() => Wilds.add(Moss), /GrowsInWoods\.share/);
    Object.assign(Moss, { models: [] });
    assert.throws(() => Wilds.add(Moss), /models/);
    assert.equal(Wilds.get("moss"), null);
});

test("what is found is an item, and places in the save game stay apart", () => {
    for (const Kind of Wilds.all()) {
        const gives = Wilds.settings(Kind.id, A.Gives), bears = Wilds.settings(Kind.id, A.BearsFruit) || Wilds.settings(Kind.id, A.Peels);
        if (bears) {
            assert.ok(Catalogs.items[bears.item], Kind.id);
        }
        /* Trees and old trunks give wood, and what is worked blow by blow never grows back. */
        if ([A.TreeShape, A.OldTrunk, A.Crumbles, A.Vein].some((Skill) => Wilds.ability(Kind.id, Skill))) {
            continue;
        }
        assert.ok(Catalogs.items[gives.item], Kind.id);
        const cut = Kind.abilities.find((/** @type {any} */ a) => a.settings.backHours && !(a instanceof A.Gives));
        assert.ok(gives.backHours || cut || IA.Items.trait(gives.item, IA.ItemAbilities.Gathered), Kind.id);
    }
    const marks = [...new Set(Wilds.able(A.Patch).map((/** @type {any} */ one) => one.ability.constructor))].map((/** @type {any} */ Place) => Place.mark);
    assert.deepEqual(marks, ["m", "f"], "old saves know them by these, and the order decides what grows where");
    for (const [kind, where] of /** @type {any} */ (globalThis).InselAdventure.GameData.finds.shore.start) {
        assert.ok(Wilds.settings(kind, A.LiesAtShore).share[where] > 0, kind);
    }
});

test("where reeds stand is always the same, and more kinds share the places", () => {
    assert.equal(A.kindAt(A.InClumps, 3, 4), "reed");
    assert.equal(A.kindAt(A.GrowsWild, -300, 41), "grain");
    assert.equal(Wilds.says("reed", "short", { got: 2, one: "eine Matte", need: 6, have: 2 }), "+2 Schilf — für eine Matte brauchst du 6 (du hast 2).");
    assert.ok(Wilds.settings(IA.Items.settings("grain", IA.ItemAbilities.Seed).grows, A.OnFields));
});

test("no other file asks for a find by its name", () => {
    const fs = require("node:fs"), js = __dirname + "/../assets/js/", names = Wilds.all().map((/** @type {any} */ Kind) => Kind.id).join("|");
    const asks = new RegExp(`(?<!(?:part|stuckIn) [!=]*)[!=]==? *"(${names})"|"(${names})" *[!=]==?`);
    /* In cooking-model.js it is the item in the pan, in photo-scans.js a photograph; a part of a tree is what is drawn there; an arrow is stuckIn a rock or a tree; paper-map.js draws signs for woods. */
    for (const file of fs.readdirSync(js)) {
        if (file.endsWith(".js") && !["cooking-model.js", "paper-map.js", "photo-scans.js"].includes(file)) {
            assert.doesNotMatch(fs.readFileSync(js + file, "utf8"), asks, file);
        }
    }
});

test("mushroom varieties: edible ones and the poisonous fly agaric", () => {
    for (const type of ["porcini", "chanterelle", "parasol", "russula"]) {
        assert.ok(isFood(type), type);
        assert.ok(MUSHROOMS.includes(type), type);
        assert.ok(Catalogs.items[type].label.length > 2, type);
    }
    assert.ok(IA.Items.trait("flyAgaric", IA.ItemAbilities.Poisonous));
    assert.equal(isFood("flyAgaric"), false);
    assert.equal(Catalogs.items.flyAgaric.label, "Fliegenpilz");
    assert.equal(Catalogs.items.porcini.label, "Steinpilz");
    assert.equal(Catalogs.items.chanterelle.label, "Pfifferling");
});

test("flower varieties are pickable collectibles", () => {
    for (const type of FLOWERS) {
        assert.ok(Catalogs.items[type], type);
        assert.equal(Catalogs.items[type].verb, "pflücken", type);
        assert.equal(isFood(type), false, type);
    }
    assert.equal(Catalogs.items.daisy.label, "Gänseblümchen");
    assert.equal(Catalogs.items.poppy.label, "Mohnblume");
});

test("mushrooms and flowers fit the cabinet", () => {
    for (const type of MUSHROOMS.concat(FLOWERS)) {
        assert.ok(CabinetStorage.ITEMS.includes(type), type);
    }
});

test("old saves migrate: forage fields default, progress preserved", () => {
    const migrated = SeaLifeRules.migrateInventory(
        { coconut: 2, wood: 7, fish: 1 }, { food: 5, wood: 9, sea: 2 });
    const inv = migrated.inv;
    const totals = migrated.totals;
    assert.equal(inv.coconut, 2);
    assert.equal(inv.fish, 1);
    assert.equal(inv.porcini, 0);
    assert.equal(inv.flyAgaric, 0);
    assert.equal(inv.daisy, 0);
    assert.equal(totals.forage, 0);
    assert.equal(totals.sea, 2);
    const fresh = GameState.create({ x: 0, y: 2, z: 0 });
    assert.equal(fresh.inv.chanterelle, 5);
    assert.equal(fresh.totals.forage, 0);
});
