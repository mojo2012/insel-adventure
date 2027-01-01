"use strict";
/* The classes of assets/js/animals/ and the herds made of them. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { island, kindsWith, Animals, Abilities: A } = require("./animal-kit.js");
const IA = /** @type {any} */ (globalThis).InselAdventure, JS = path.join(__dirname, "../assets/js");
const all = /** @type {any[]} */ (Animals.all());

test("every animal has its texts in every language, a place to live and somebody who moves it", () => {
    const homes = [A.LivesOnLand, A.LivesInSea, A.HasOwnPlace], minds = [A.Roams, A.Swims, A.Circles];
    for (const Kind of all) {
        for (const [name, language] of Object.entries(IA.Languages)) {
            for (const text of ["label", ...Animals.texts(Kind)]) {
                assert.ok(language.animals[Kind.id][text], `${name}.animals.${Kind.id} has no "${text}"`);
            }
            assert.deepEqual(Object.keys(language.animals).sort(), all.map((one) => one.id).sort(), name);
        }
        /* Small ones are entries of a list, looked after by a file of their own. */
        const small = Kind.abilities.filter((/** @type {any} */ one) => one instanceof A.Swarm).length;
        if (small) {
            assert.ok(small === 1 && !Animals.ability(Kind.id, A.Herd), Kind.id); continue;
        }
        for (const group of [homes, minds]) {
            assert.equal(group.filter((Skill) => Animals.ability(Kind.id, Skill)).length, 1, Kind.id);
        }
        assert.ok(Animals.ability(Kind.id, A.Herd), Kind.id + " needs a Herd, which says how many come");
        const mind = Animals.settings(Kind.id, A.Roams), herd = Animals.settings(Kind.id, A.Herd);
        assert.ok(herd.count[0] <= herd.count[1] && (!mind || mind.flee < mind.notice && mind.walk < mind.run), Kind.id);
    }
});

test("herds with places of their own have marks of their own in the save game", () => {
    const marks = kindsWith(A.HasOwnPlace).map((kind) => Animals.settings(kind, A.HasOwnPlace).mark);
    assert.equal(new Set(marks.concat("l", "s", "home")).size, marks.length + 3);
    /* Hunted herds are saved by these. */
    assert.deepEqual(["macaw", "horse"].map((kind) => Animals.settings(kind, A.HasOwnPlace).mark), ["b", "h"]);
});

test("the shares of the coats add up", () => {
    for (const kind of kindsWith(A.Coats)) {
        const { coats } = Animals.settings(kind, A.Coats);
        assert.ok(Math.abs(coats.reduce((/** @type {number} */ sum, /** @type {any} */ coat) => sum + coat.share, 0) - 1) < 1e-9, kind);
    }
});

test("what is caught becomes an item that exists", () => {
    for (const Skill of [A.Netted, A.Grabbed]) {
        for (const kind of kindsWith(Skill)) {
            assert.ok(IA.Catalogs.items[Animals.settings(kind, Skill).item], kind);
        }
    }
    for (const { item } of IA.Items.able(IA.ItemAbilities.FliesOff)) {
        assert.ok(kindsWith(A.Flutters).some((kind) => Animals.settings(kind, A.Netted).item === item), item + " can be let go");
    }
    /* The places of caught ones are saved: one kind at most has no mark. */
    const marks = kindsWith(A.Hops).map((kind) => Animals.settings(kind, A.Hops).mark || "");
    assert.equal(new Set(marks).size, marks.length);
});

/** A bag, a net and one swarm around the player. @param {string} kind @param {boolean} holds the net @param {any} [animal] */
function catching(kind, holds, animal) {
    const file = "gathering.js", nuts = "palm-nuts.js";
    require("../assets/js/" + nuts);
    const said = /** @type {string[]} */ ([]), scared = /** @type {number[]} */ ([]), rest = () => {};
    const S = { px: 0, pz: 0, py: 0, face: 0, stamina: 50, inv: /** @type {any} */ ({}), totals: { food: 0 }, tools: { equipped: holds ? "net" : "hand", net: true, hand: true } };
    const one = Object.assign({ kind, x: 1, y: 0, z: 1 }, animal);
    const swarm = { nearest: () => one, net: () => one.away ? null : one, startle: (/** @type {number} */ _x, /** @type {number} */ _z, /** @type {number} */ reach) => scared.push(reach), release: () => one };
    const bag = require("../assets/js/" + file).create({
        S, swarms: [swarm], waterDepthAt: () => 0, waterLevelAt: () => 0, tire: rest, noiseBurst: rest, chipBurst: rest, refreshHUD: rest, bumpChip: rest, reached: rest, discoverItem: () => false,
        sfx: { pickup: rest, denied: rest }, toast: (/** @type {string} */ text) => said.push(text), ITEMS: IA.Catalogs.items, climbing: {}, saving: { saveGame: rest },
        work: { beginAction: (/** @type {string} */ _kind, /** @type {any} */ _at, /** @type {() => void} */ done) => done() }
    });
    return { bag, S, said, scared };
}

test("the net catches every small animal, and each says its own words", () => {
    for (const kind of kindsWith(A.Netted)) {
        const words = IA.Catalogs.animals[kind], { item, always } = Animals.settings(kind, A.Netted);
        const { bag, S, said, scared } = catching(kind, true), act = bag.netTool();
        assert.equal(act.kind, "netAnimal");
        assert.equal(act.label, words.catch);
        bag.netAnimal(act);
        assert.equal(S.inv[item], 1);
        assert.equal(said[0], IA.fillText(words.caught, { count: 1 }));
        assert.equal(scared.length, always ? 1 : 0);
        const missed = catching(kind, true, { away: true });
        missed.bag.netAnimal(missed.bag.netTool());
        assert.deepEqual([missed.said[0], missed.scared.length, missed.S.inv[item]], [words.missed, 1, undefined]);
        const bare = catching(kind, false);
        assert.equal(bare.bag.netTool(), null);
        assert.equal(bare.bag.netHint(null).prompt, words.netTake);
        assert.equal(bare.bag.netHint({ kind: "chop", prompt: "x" }).prompt, "x", "no word while there is something else to do");
        assert.equal(bare.bag.netHint({ kind: "drink", prompt: "x" }).prompt !== "x", !!words.netSwitch);
    }
    const { bag, S, said } = catching("butterfly", true);
    S.inv.butterfly = 2;
    bag.release("butterfly");
    assert.equal(S.inv.butterfly, 1);
    assert.equal(said[0], IA.fillText(IA.Catalogs.animals.butterfly.released, { count: 1 }));
});

test("no other file asks for an animal by its name", () => {
    const names = all.map((Kind) => Kind.id).join("|"), asks = new RegExp(`(kind|id|animal)\\s*[!=]==?\\s*"(${names})"|"(${names})"\\s*[!=]==?`);
    /* In cooking-model.js "fish" is the item in the pan. */
    for (const file of fs.readdirSync(JS)) {
        if (file.endsWith(".js") && file !== "cooking-model.js") {
            assert.doesNotMatch(fs.readFileSync(path.join(JS, file), "utf8"), asks, file);
        }
    }
    for (const file of fs.readdirSync(path.join(JS, "abilities"))) {
        assert.doesNotMatch(fs.readFileSync(path.join(JS, "abilities", file), "utf8"), asks, file);
    }
});

test("a herd lives, takes fright together, and the dead stay lying or go", () => {
    const heard = /** @type {number[]} */ ([]);
    const wild = island({ homes: [{ kind: "deer", x: 0, z: 0, count: 4 }, { kind: "macaw", x: 5, z: 0, count: 3 }, { kind: "shark", x: 0, z: 9, count: 1 }], depth: () => 12, play: (/** @type {any} */ _notes, /** @type {number} */ away) => heard.push(away) });
    wild.populate(0, 0, true);
    const player = { x: 90, y: 14, z: 0, speed: 0, swimming: false, noise: 1 };
    for (let i = 0; i < 100; i++) {
        wild.update(0.05, i / 20, player);
    }
    const deer = wild.herds.home0.list;
    assert.equal(deer.length, 4);
    heard.length = 0;
    wild.update(0.05, 6, { ...player, x: deer[0].x + 1, z: deer[0].z, speed: 3 });
    assert.ok(deer.every((/** @type {any} */ a) => a.state === "flee"), "one runs, all run");
    assert.ok(heard.length >= 1);
    wild.fell(deer[1]);
    const at = deer[1].x;
    for (let i = 0; i < 40; i++) {
        wild.update(0.05, 7 + i / 20, { ...player, x: at + 5 });
    }
    assert.equal(deer[1].x, at);
    assert.equal(deer[1].get(A.LeavesCarcass).fallen, 1);
    wild.remove(deer[1]);
    assert.equal(deer.length, 3);
    /* A bird that was hit is gone at once and nothing asks for its body. */
    const birds = wild.herds.home1.list;
    wild.remove(birds[0]);
    wild.update(0.05, 9, player);
    assert.equal(birds.length, 2);
});

test("hunted animals are missing in their herd", () => {
    const wild = island({ homes: [{ kind: "deer", x: 0, z: 0, count: 4 }], missing: (/** @type {string} */ key) => key === "home0" ? 3 : 0 });
    wild.populate(0, 0, true);
    assert.equal(wild.herds.home0.list.length, 1);
});
