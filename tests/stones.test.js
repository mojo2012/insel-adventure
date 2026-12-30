"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
["core", "data/display"].forEach((name) => require("../assets/js/" + name + ".js"));
const { Wild, Wilds, WildAbilities: A, Catalogs, GameData } = /** @type {any} */ (globalThis).InselAdventure;

test("a boulder takes more blows the larger it is, shrinks and gives stones", () => {
    const boulder = Wilds.ability("boulder", A.Crumbles), rock = Wilds.ability("rock", A.Crumbles);
    assert.deepEqual([0.5, 2, 3, 9].map((size) => boulder.blowsFor(size)), [6, 7, 15, 20]);
    assert.deepEqual([0.4, 1.5, 9].map((size) => rock.blowsFor(size)), [2, 5, 14]);
    assert.deepEqual([0, 0.34, 0.99, 1].map((roll) => boulder.piecesOf(roll)), [1, 2, 3, 3]);
    assert.equal(boulder.scale(10, 10), 1);
    assert.equal(boulder.scale(0, 10), 0);
    assert.ok(boulder.scale(1, 10) > 0.55 && boulder.scale(1, 10) < boulder.scale(5, 10));
});

test("every boulder has its kind for good, and there is one for all loose rock", () => {
    for (let id = 0; id < 50; id++) {
        assert.equal(A.Boulder.kindOf(id), "boulder");
    }
    assert.equal(Wilds.able(A.LooseRock).length, 1);
    for (const { kind } of Wilds.able(A.Crumbles).concat(Wilds.able(A.Vein))) {
        assert.ok(Catalogs.items[Wilds.settings(kind, A.Gives).item], kind);
    }
});

test("old trunks: a place, a name, and in save games the names they always had", () => {
    const trunks = Wilds.able(A.OldTrunk);
    assert.deepEqual(trunks.map((/** @type {any} */ one) => one.ability.settings.saved), ["mossy", "rooted", "bare", "fresh", "palm"]);
    for (const { kind } of trunks) {
        assert.ok(Wilds.ability(kind, A.LiesInWoods) || Wilds.ability(kind, A.LiesUnderPalms), kind);
        assert.ok(Wilds.says(kind, "name"), kind);
    }
    assert.deepEqual([0, 0.5, 0.7, 0.95].map((roll) => A.LiesInWoods.kindFor(roll)), ["mossyTrunk", "rootedTrunk", "bareTrunk", "freshTrunk"]);
    assert.equal(A.LiesUnderPalms.kindFor(0.5), "palmTrunk");
    assert.equal(Wilds.ability("freshTrunk", A.OldTrunk).woodIn(10), 18);
});

test("a rock with a mistake is not taken, and the error says where it is", () => {
    const add = (/** @type {any} */ make) => () => Wilds.add(class Obsidian extends Wild {
        static id = "obsidian"; static models = ["nature/rock"]; static abilities = [make()];
    });
    const good = { blows: 2, range: [2, 9], pieces: [1, 2], left: 0.5, chips: 0 };
    assert.throws(add(() => new A.Crumbles({ ...good, range: [2] })), /Crumbles\.range/);
    assert.throws(add(() => new A.Crumbles({ ...good, stones: 3 })), /stones/);
    assert.throws(add(() => new A.Vein({ chance: 2, tired: 0, stone: 0, chips: 0 })), /Vein\.chance/);
    assert.equal(Wilds.get("obsidian"), null);
});

test("no other file asks for a rock, a vein or an old trunk by its name", () => {
    const js = __dirname + "/../assets/js/";
    for (const file of fs.readdirSync(js)) {
        if (file.endsWith(".js")) {
            assert.doesNotMatch(fs.readFileSync(js + file, "utf8"), /(\.ore|type) *[!=]== *"(coal|quartz|ironOre|copperOre|goldNugget)"|(log|kind)(\.kind)? *[!=]== *"(mossy|rooted|bare|fresh)|"nature\/(log|boulder)-/, file);
        }
    }
});

test("loose stones get simpler with every level, and each reaches further than the one before", () => {
    const levels = GameData.display.stones;
    levels.slice(1).forEach((/** @type {any} */ level, /** @type {number} */ i) => {
        assert.ok(level.split < levels[i].split && level.until > levels[i].until);
    });
    assert.ok(levels.every((/** @type {any} */ level) => level.split >= 0 && level.until > 0));
});
