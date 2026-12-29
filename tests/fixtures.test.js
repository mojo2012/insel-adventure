"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
["core", "relics"].forEach((name) => require("../assets/js/" + name + ".js"));
const { Fixture, Fixtures, FixtureAbilities: A, RelicLog, Relics, RelicAbilities, GameData } = /** @type {any} */ (globalThis).InselAdventure;

/** One of them at the origin, looking along z, with a log of its own. */
function put(/** @type {string} */ id, /** @type {any[]} */ bowls = []) {
    const log = new RelicLog(), thing = new (Fixtures.get(id))({ x: 0, y: 0, z: 0, rot: 0, log, bowls });
    return { log, thing, opened: thing.get(A.Opened), way: thing.get(A.GivesWay) };
}
/** The player at it, and what they hear. */
function visitor(/** @type {any} */ S = {}) {
    const /** @type {string[]} */ heard = [], say = (/** @type {string} */ what) => () => heard.push(what);
    return { heard, who: { S, sfx: { denied: say("denied"), fanfare: say("fanfare"), pickup: say("pickup") }, toast: (/** @type {string} */ text) => heard.push(text), noiseBurst: say("noise"), saveGame: say("saved") } };
}
const bowls = GameData.caves.firetemple.bowls.map((/** @type {any} */ b) => ({ id: b.id, x: b.x, y: 1, z: b.z }));

test("the sun gate wants all its discs, then sinks and lets through", () => {
    const { log, opened, way } = put("sungate"), { heard, who } = visitor(), offer = opened.near(0, 0, 1);
    assert.equal(offer.relic.title, "Das Tor der drei Sonnen");
    assert.equal(opened.asks(offer).label, "Öffnen");
    assert.equal(opened.near(0, 0, 3), null);
    offer.thing.used(offer, who);
    assert.deepEqual(heard.splice(0), ["denied", "Drei runde Vertiefungen, so groß wie Teller. Du hast 0 von 3 Sonnenscheiben."]);
    Relics.able(RelicAbilities.OpensGate).forEach((/** @type {any} */ disc) => log.add(disc.id));
    offer.thing.used(offer, who);
    assert.deepEqual(heard, ["fanfare", "noise", "Die Scheiben rasten ein. Das Tor versinkt knirschend im Boden!", "saved"]);
    assert.equal(opened.near(0, 0, 1), null);
    way.step(opened.open, 2);
    assert.ok(way.bars && way.lift < 0);
    way.step(opened.open, 2);
    assert.ok(!way.bars);
    assert.equal(way.lift, -2.44);
    way.step(false, 0);
    assert.ok(way.bars && way.lift === 0);
});

test("only the order of the picture opens the gate of fire", () => {
    const { log, thing, opened } = put("firegate", bowls), /** @type {string[]} */ lit = [];
    thing.on("lit", (/** @type {string} */ id) => lit.push(id));
    assert.equal(opened.light("bird"), "wrong");
    assert.equal(opened.light("snake"), "lit");
    assert.equal(opened.light("snake"), "same");
    assert.equal(opened.light("jaguar"), "wrong");
    assert.deepEqual(opened.burning, []);
    assert.deepEqual(["snake", "bird", "jaguar"].map((id) => opened.light(id)), ["lit", "lit", "open"]);
    assert.deepEqual(lit, ["bird", "snake", "jaguar", "snake", "bird", "jaguar"]);
    assert.ok(log.has("firegate") && opened.burns("snake"));
});

test("bowls and gate of fire tell the player what is missing", () => {
    const { log, opened } = put("firegate", bowls), { heard, who } = visitor({ torch: 0 }), at = bowls[1];
    const gate = opened.near(0, 0, 2), bowl = opened.near(at.x, 0, at.z);
    assert.equal(opened.asks(gate).label, "Ansehen");
    assert.equal(opened.asks(bowl).prompt, "<b>E</b> — Feuerschale des Vogels anzünden");
    opened.used(gate, who);
    opened.used(bowl, who);
    assert.match(heard.splice(0).join(), /^denied,Eine Sonne aus Flammen.*,denied,Hier liegt noch alte Kohle/);
    who.S.torch = 9;
    opened.used(bowl, who);
    log.add("beasts");
    opened.used(bowl, who);
    assert.match(heard.join(), /oben im Schrein.*Bildtafel der drei Tiere/);
    assert.throws(() => put("firegate", [{ id: "fox", x: 0, y: 0, z: 0 }]), /"fox" is missing under fixtures\.firegate\.bowls/);
});

test("the fall of rock takes nine blows and is gone; a new game starts from the beginning", () => {
    const { log, opened, way } = put("minefall");
    opened.blow();
    assert.equal(opened.left, 8);
    opened.reset();
    for (let i = 0; i < 8; i++) {
        assert.equal(opened.blow(), false);
    }
    way.step(opened.open, 0);
    assert.ok(way.bars && way.seen);
    assert.equal(opened.blow(), true);
    way.step(opened.open, 0);
    assert.ok(!way.bars && !way.seen && log.has("minefall"));
});

test("a mistake is not taken, and the error says where it is", () => {
    const add = (/** @type {() => any} */ make, /** @type {any} */ about = {}) => () => Fixtures.add(Object.assign(class Hatch extends Fixture {}, { id: "hatch", abilities: [make()] }, about));
    assert.throws(add(() => new A.Sinks({ deep: 0, seconds: 1, free: 1 })), /"hatch": Sinks\.deep/);
    assert.throws(add(() => new A.ClearedWithPick({ reach: 2, up: 2, blows: 1.5 })), /ClearedWithPick\.blows/);
    assert.throws(add(() => new A.Vanishes(), { id: "sungate" }), /there twice/);
    assert.throws(add(() => new A.Vanishes(), { keys: 3 }), /no field "keys"/);
    assert.equal(Fixtures.get("hatch"), null);
});

test("no other file asks for a gate, the fall of rock or the lorry by its name", () => {
    const js = __dirname + "/../assets/js/", names = Fixtures.all().map((/** @type {any} */ Kind) => Kind.id).join("|");
    for (const file of fs.readdirSync(js)) {
        if (file.endsWith(".js") && file !== "fixture.js") {
            assert.doesNotMatch(fs.readFileSync(js + file, "utf8"), new RegExp(`"(${names})"|until\\.(${names})`), file);
        }
    }
});
