"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../assets/js/core.js");
const { LEAFY, PINE, leafy, pine, rollAt, labelFor } = require("../assets/js/tree-species.js");
const site = (o) => Object.assign({ dry: 0, wet: 0.5, bloom: 0, high: 0 }, o);
const share = (choose, id, at) => {
    let n = 0;
    for (let i = 0; i < 1000; i++) {
        if (choose(i / 1000, at).id === id) {
            n++;
        }
    }
    return n / 1000;
};

test("no tree is taller than its height and every side crown hangs on the trunk", () => {
    LEAFY.concat(PINE).forEach((form) => {
        if (form.tiers) {
            assert.ok(form.tiers.from + form.tiers.height <= 1.01, form.id);
            assert.ok(form.tiers.from < form.trunkFrac, form.id + ": needles start on the trunk");
            return;
        }
        const middle = form.trunkFrac + form.mainRad * form.squash * 0.58;
        assert.ok(middle + form.mainRad * form.squash < 1.25, form.id);
        form.sides.forEach((s) => {
            assert.ok(s.baseFrac > 0.3 && s.baseFrac < 1, form.id);
            assert.ok(middle + s.dy > s.baseFrac * form.trunkFrac, form.id + ": branches grow upwards");
            assert.ok(s.dist + s.rad < 0.6, form.id);
        });
    });
});

test("the ground decides which kinds are common", () => {
    assert.ok(share(leafy, "umbrella", site({ dry: 1, wet: 0 })) > 0.35);
    assert.ok(share(leafy, "umbrella", site({})) < 0.2);
    assert.ok(share(leafy, "blossom", site({ bloom: 1 })) > 0.25);
    assert.ok(share(leafy, "blossom", site({})) < 0.03);
    assert.ok(share(pine, "spire", site({ high: 1 })) > share(pine, "spire", site({})));
    assert.equal(share(pine, "stonepine", site({ high: 1 })), 0);
});

test("a place always gives the same tree and names follow kind and age", () => {
    assert.equal(rollAt(12.34, -5), rollAt(12.34, -5));
    assert.equal(labelFor(LEAFY[0], "mature"), "Eiche");
    assert.equal(labelFor(PINE[0], "sapling"), "Junge Fichte");
    assert.equal(labelFor(LEAFY.find((form) => form.id === "maple"), "ancient"), "Uralter Ahorn");
    assert.equal(labelFor(leafy(0.999, site({})), "ancient"), "Abgestorbener Baum");
});

test("weeping willows stand on the banks of fresh water and nowhere else", () => {
    const willow = LEAFY.find((form) => form.id === "willow");
    assert.ok(share(leafy, "willow", site({ wet: 1, bank: 1 })) > 0.3);
    assert.equal(share(leafy, "willow", site({ wet: 1, bank: 0 })), 0);
    assert.equal(share(leafy, "willow", site({ wet: 1 })), 0);
    assert.equal(share(leafy, "willow", site({ wet: 1, bank: 1, high: 1 })), 0);
    assert.equal(labelFor(willow, "mature"), "Trauerweide");
    assert.equal(labelFor(willow, "sapling"), "Junge Trauerweide");
    // The twigs hang low, but the crown does not lie on the ground.
    const low = willow.trunkFrac + willow.mainRad * willow.squash * (willow.sink - 1.5);
    assert.ok(low > 0.05 && low < 0.25, "lowest twigs at " + low);
});

test("every kind has its own ground, as in nature", () => {
    const plain = site({ wet: 0.2 }), bank = site({ wet: 1, fresh: 1, bank: 1 }), dry = site({ dry: 1, wet: 0 });
    const hills = site({ wet: 0.3, upland: 1 }), alpine = site({ wet: 0.3, upland: 1, high: 1, steep: 1 });
    // Water lovers at the bank, hardly any elsewhere; oak and beech stay back.
    for (const id of ["whitewillow", "poplar", "ash", "elm"]) {
        assert.ok(share(leafy, id, bank) > 2 * share(leafy, id, plain), id);
    }
    for (const id of ["oak", "beech", "linden", "rowan"]) {
        assert.equal(share(leafy, id, bank), 0, id);
    }
    assert.ok(share(leafy, "plane", { ...bank, warm: 1 }) > 0.1);
    assert.equal(share(leafy, "plane", bank), 0);
    // Poor and dry ground.
    for (const id of ["robinia", "fieldmaple"]) {
        assert.ok(share(leafy, id, dry) > 2 * share(leafy, id, plain), id);
    }
    for (const id of ["beech", "ash", "maple"]) {
        assert.equal(share(leafy, id, dry), 0, id);
    }
    assert.ok(share(pine, "scots", dry) > share(pine, "scots", site({ wet: 1 })) * 2);
    // Hills and mountains.
    for (const id of ["beech", "maple", "rowan"]) {
        assert.ok(share(leafy, id, hills) > 1.5 * share(leafy, id, plain), id);
    }
    for (const id of ["larch", "mountainpine"]) {
        assert.ok(share(pine, id, alpine) > 2 * share(pine, id, plain), id);
    }
    assert.ok(share(pine, "fir", site({ wet: 1 })) > share(pine, "fir", dry));
    assert.ok(share(leafy, "oak", plain) > 0.2);
    LEAFY.concat(PINE).forEach((form) => assert.ok((form.size || 1) <= 1 && form.label, form.id));
});

/* ---------- The classes behind it ---------- */
const { Wild, Wilds, WildAbilities: A, PitRules } = /** @type {any} */ (globalThis).InselAdventure;

test("every tree has one shape, can be felled and has a name", () => {
    const trees = Wilds.able(A.TreeShape).map((/** @type {any} */ one) => one.kind);
    assert.equal(trees.length, Wilds.able(A.Broadleaf).length + Wilds.able(A.Conifer).length + 9);
    for (const kind of trees) {
        assert.ok(Wilds.settings(kind, A.Timber).hits > 0, kind);
        const bears = Wilds.settings(kind, A.BearsFruit);
        assert.ok(Wilds.ability(kind, A.ForestTree) ? Wilds.says(kind, "name") : PitRules.fruitInfo(bears.item).treeLabel, kind);
    }
    assert.deepEqual([LEAFY[0].kind, PINE[0].kind], ["oak", "spruce"], "all others are measured against them");
    assert.equal(A.treeCan({ kind: "birch" }, A.Peels).settings.item, "birchBark");
    assert.equal(A.treeCan({ kind: "oak" }, A.Peels), null);
    assert.equal(A.treeCan(null, A.Peels), null);
});

test("names of trees are small inside an English sentence", () => {
    /* In a process of its own, as this one has read the German texts. */
    const { spawnSync } = require("node:child_process");
    const say = `require("./assets/js/lang/en.js"); InselAdventure.Languages.de = InselAdventure.Languages.en; require("./assets/js/texts.js");
    console.log(["Apple tree", "Palm", "Young oak", "Giant tree"].map((name) => InselAdventure.fillText("x {name}", { name })).join())`;
    const out = spawnSync(process.execPath, ["-e", say], { cwd: __dirname + "/..", encoding: "utf8" });
    assert.match(out.stdout + out.stderr, /x apple tree,x palm,x young oak,x giant tree/);
});

test("a tree with a mistake is not taken, and the error says where it is", () => {
    const crown = { trunkFrac: 0.5, trunkWidth: 0.1, mainRad: 0.3, squash: 1, tilt: 0, spin: 0, sides: [[0, 0.2, 0.2, 0, 0.7]] };
    const add = (/** @type {any} */ Shape, /** @type {any} */ form) => Wilds.add(class Alder extends Wild {
        static id = "alder"; static models = ["nature/tree-trunk"]; static abilities = [new Shape({ forms: [form] })];
    });
    assert.throws(() => add(A.Broadleaf, { ...crown, likes: { damp: 1 } }), /forms\[0\]\.likes: no place is "damp"/);
    assert.throws(() => add(A.Broadleaf, { ...crown, likes: { always: 1 }, shuns: { "wet bank": 1 } }), /shuns/);
    assert.throws(() => add(A.Broadleaf, { ...crown, likes: { always: 1 }, sides: [[0, 0.2]] }), /sides\[0\]/);
    assert.throws(() => add(A.Conifer, { trunkFrac: 0.3, trunkWidth: 0.1, likes: { always: 1 } }), /tiers or a crown/);
    assert.equal(Wilds.get("alder"), null);
});

test("no other file asks for a tree by its name", () => {
    const fs = require("node:fs"), js = __dirname + "/../assets/js/";
    for (const file of fs.readdirSync(js)) {
        if (file.endsWith(".js")) {
            assert.doesNotMatch(fs.readFileSync(js + file, "utf8"), /(tree|palm|node|\bn|\bt)\.type *[!=]== *"(palm|apple|pine|leafy|fruit)"|form(\.id|Id) *===/, file);
        }
    }
});
