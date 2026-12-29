"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
["core", "terrain-erosion", "terrain-places", "terrain-model"].forEach((name) => require("../assets/js/" + name + ".js"));
const { Site, Sites, SiteAbilities: A, Catalogs, GameConfig, TerrainModel } = /** @type {any} */ (globalThis).InselAdventure;
const land = new TerrainModel(new GameConfig("small")).places;

test("every kind of place is on the island, and every place stands there or can be entered", () => {
    assert.equal(Sites.all().length, 15);
    for (const Kind of Sites.all()) {
        assert.ok(land.find(Kind.id).length, Kind.id);
        assert.notEqual(!!Sites.ability(Kind.id, A.Stands), !!Sites.ability(Kind.id, A.Hollow), Kind.id);
    }
    assert.ok(land.list.every((/** @type {any} */ place) => place instanceof Site));
});

test("a place knows its frame", () => {
    for (const place of land.list) {
        const there = place.toWorld(3, 7), back = place.toLocal(there.x, there.z);
        assert.ok(Math.abs(back.x - 3) < 1e-6 && Math.abs(back.z - 7) < 1e-6, place.id);
    }
});

test("the numbers of the places never change, saved games know them", () => {
    const marked = land.able(A.OnMap).filter((/** @type {any} */ place) => place.entry.onMap !== false);
    const ids = (/** @type {boolean} */ late) => marked.filter((/** @type {any} */ place) => place.late === late).map((/** @type {any} */ place) => place.id);
    assert.deepEqual(ids(false), ["cliffCave2", "village", "ship", "fortress", "mine", "cave", "cave1", "cave2"]);
    assert.deepEqual(ids(true), ["colliery", "settlement", "firetemple", "firesite", "capsized", "flotsam", "balloon"]);
    assert.deepEqual(Object.keys(Catalogs.sights).sort(), marked.map((/** @type {any} */ place) => place.id).sort());
    assert.deepEqual(Catalogs.sights.cave2, { sign: null, tip: "caveLake" });
    assert.deepEqual(Catalogs.sights.cave1, { sign: "grave", tip: "grave" });
});

test("a mark on the map is where the player finds the place", () => {
    const [ship] = land.find("capsized"), [mine] = land.find("colliery"), [shed] = land.find("settlement");
    const mark = (/** @type {any} */ place) => place.get(A.OnMap).mark("name");
    assert.deepEqual(mark(ship).seen, { from: 900, top: 8 });
    assert.equal(mark(mine).y, mine.h);
    assert.equal(mark(shed).y, null);
    assert.ok(Math.abs(Math.hypot(mark(mine).x - mine.x, mark(mine).z - mine.z) - Math.hypot(4, 90)) < 1e-6);
});

test("places keep free what they need", () => {
    const [temple] = land.find("temple"), [ship] = land.find("ship");
    assert.ok(land.taken(temple, temple.x + 51, temple.z, 0) && !land.taken(temple, temple.x + 53, temple.z, 0));
    assert.ok(!land.seaFree(ship.x + 30, ship.z, 1) && land.seaFree(ship.x - 200, ship.z, 1));
    const [camp] = land.find("flotsam"), spot = camp.entry.spots[0], at = camp.toWorld(spot[0], spot[1]);
    assert.ok(land.taken(camp, at.x, at.z, 0) && !land.taken(camp, camp.x, camp.z, 0));
});

test("a place with a mistake is not taken, and the error says where it is", () => {
    const add = (/** @type {any} */ make, about = {}) => () => Sites.add(Object.assign(class Tower extends Site {}, { id: "tower", abilities: [make()] }, about));
    assert.throws(add(() => new A.Stands({ seen: [400] })), /"tower": Stands\.seen/);
    assert.throws(add(() => new A.LevelGround({ flat: "wide", fade: 30 })), /"tower": LevelGround\.flat/);
    assert.throws(add(() => new A.OnMap({ sign: "fort", tip: "fortress" })), /"tower": OnMap\.reach/);
    assert.throws(add(() => new A.ManyForms({ forms: { round: { clear: 400 } } })), /ManyForms\.forms\.round\.clear/);
    assert.throws(add(() => new A.OldRoads({ roads: [{ id: "a", ahead: 1, to: "moon", length: [1, 1], half: 1, whole: 1 }] })), /roads\[0\]\.to/);
    assert.throws(add(() => new A.Railway(), { id: "ship" }), /there twice/);
    assert.throws(add(() => new A.Railway(), { height: 3 }), /no field "height"/);
    assert.equal(Sites.get("tower"), null);
    assert.throws(() => Sites.named([{ kind: "tower" }]), /no kind of place "tower"/);
    assert.throws(() => Sites.named([{ kind: "relic", form: "round" }]), /"relic" needs a form, one of head/);
});

test("the file of every place is there", () => {
    const files = fs.readdirSync(__dirname + "/../assets/scenes");
    for (const place of land.list) {
        assert.ok(files.includes(place.scene + ".glb"), place.scene);
    }
});

test("no other file asks for a place by its name", () => {
    const js = __dirname + "/../assets/js/", names = Sites.all().map((/** @type {any} */ Kind) => Kind.id).join("|");
    for (const file of fs.readdirSync(js)) {
        if (file.endsWith(".js")) {
            assert.doesNotMatch(fs.readFileSync(js + file, "utf8"), new RegExp(`(place|p|s|site|entry)\\.(kind|id) *[!=]== *"(${names})\\d*"|places\\.find\\("`), file);
        }
    }
});
