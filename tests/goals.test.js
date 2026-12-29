"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
["core"].forEach((name) => require("../assets/js/" + name + ".js"));
const IA = /** @type {any} */ (globalThis).InselAdventure;
const { Goal, Goals, Milestone, Milestones, GoalAbilities: A, Abilities, Catalogs } = IA;
const world = IA.GameData.world;

/** What a player has and did, and nothing yet. */
function doings() {
    const /** @type {Map<any, any[]>} */ things = new Map();
    return {
        S: { totals: {}, inv: {}, vessel: { owned: false }, torch: 0, day: 1, discoveries: /** @type {any[]} */ ([]) },
        entities: { with: (/** @type {any} */ Skill) => things.get(Skill) || [] },
        log: { count: () => 0, total: () => 48 }, sights: [{ found: false }, { found: true }],
        roof: false, dug: 0, hasRoof() {
            return this.roof;
        }, fields() {
            return this.dug;
        },
        /** @param {string} can @param {any} [props] */
        put(can, props) {
            things.set(Abilities[can], [{ get: () => props || {} }]);
        }
    };
}
const one = (/** @type {any} */ started, /** @type {string} */ id) => started.list.find((/** @type {any} */ goal) => goal.kind === id);

test("on the first day nothing is done, and the tasks come in the order of the logbook", () => {
    const { list, aim } = Goals.start(doings());
    assert.equal(list.length, 23);
    assert.deepEqual(list.slice(0, 3).map((/** @type {any} */ goal) => goal.kind), ["food", "timber", "campfire"]);
    assert.equal(list[22].kind, "story");
    list.forEach((/** @type {any} */ goal) => assert.ok(!goal.done && goal.text.length > 10, goal.kind));
    assert.equal(aim.entity.kind, "night");
});

test("tasks count what was gathered, carried, built, made and found", () => {
    const player = doings(), goals = Goals.start(player);
    Object.assign(player.S.totals, { wood: 9, stone: 2 });
    assert.equal(one(goals, "timber").progress, "5/5 · 2/3");
    assert.equal(one(goals, "timber").done, false);
    player.S.totals = { wood: 5, stone: 3 };
    assert.equal(one(goals, "timber").done, true);
    player.S.inv = { grain: 5 };
    assert.equal(one(goals, "field").done, false);
    player.dug = 1;
    assert.equal(one(goals, "field").done, true, "one of the ways is enough");
    player.put("Growth", { fruit: null });
    assert.equal(one(goals, "planting").progress, "0/1", "an empty hole is not planted");
    player.put("Growth", { fruit: "coconut" });
    assert.equal(one(goals, "planting").done, true);
    player.put("WaterSource", { endless: false });
    assert.equal(one(goals, "well").done, false, "a barrel is no well");
    player.S.discoveries.push({ kind: "recipe", key: "bread" });
    assert.equal(one(goals, "bread").done, true);
    assert.equal(one(goals, "sights").progress, "1/2");
    assert.equal(one(goals, "story").progress, "0/48");
});

test("the game is won in the morning with a fire and a roof", () => {
    const player = doings(), { aim } = Goals.start(player);
    assert.equal(aim.missing, Catalogs.goals.night.missing.campfire);
    player.put("Fire");
    assert.equal(aim.missing, Catalogs.goals.night.missing.house);
    player.roof = true;
    assert.equal(aim.missing, null);
    player.roof = false;
    player.put("House");
    assert.equal(aim.missing, null);
});

test("older saves get the milestones that can still be seen", () => {
    const player = doings(), list = Milestones.start(player);
    const done = () => list.filter((/** @type {any} */ milestone) => milestone.done).map((/** @type {any} */ milestone) => milestone.kind);
    assert.deepEqual(done(), []);
    player.roof = true;
    player.put("CatchesFish");
    player.S.day = 2;
    assert.deepEqual(done(), ["ownHouse", "fishTrap", "night"]);
});

test("everything that happens belongs to a milestone, and is told somewhere", () => {
    const js = __dirname + "/../assets/js/", files = fs.readdirSync(js, { recursive: true }).map(String).filter((/** @type {string} */ file) => file.endsWith(".js"));
    const told = new Set(files.flatMap((/** @type {string} */ file) => [...fs.readFileSync(js + file, "utf8").matchAll(/happened\("(\w+)"\)/g)].map((m) => m[1])));
    const known = Milestones.all().map((/** @type {any} */ Kind) => Milestones.settings(Kind.id, A.Happens)).filter(Boolean).map((/** @type {any} */ s) => s.event);
    assert.deepEqual([...told].sort(), known.sort());
});

test("a mistake is not taken, and the error says where it is", () => {
    const goal = (/** @type {any[]} */ ...abilities) => () => Goals.add(Object.assign(class Swim extends Goal {}, { id: "food", abilities }));
    assert.throws(goal(new A.Gathered({ amounts: { food: 1 } })), /there twice/);
    assert.throws(() => Goals.add(Object.assign(class Swim extends Goal {}, { id: "swim", abilities: [new A.DaysPassed({ days: 0 })] })), /DaysPassed\.days/);
    assert.throws(() => Milestones.add(Object.assign(class Swim extends Milestone {}, { id: "swim", abilities: [new A.Happens({ event: "swam" })] })), /Happens\.event/);
    const yes = () => true, texts = Catalogs.goals;
    assert.throws(() => Goals.check((/** @type {string} */ item) => item !== "brick", yes, texts), /Goal "bricks": Carries\.items: there is no item "brick"/);
    assert.throws(() => Goals.check(yes, (/** @type {string} */ recipe) => recipe !== "bread", texts), /Goal "bread": HasMade\.recipe/);
    assert.throws(() => Goals.check(yes, yes, { night: { missing: { campfire: "x" } } }), /"house" is missing under goals\.night\.missing/);
    Goals.check(yes, yes, texts);
});

test("the numbers of the sights never change, saved games know them", () => {
    assert.deepEqual(world.sights.map((/** @type {any} */ sight) => sight.id), ["lake", "peak", "circle", "lighthouse", "giantTree", "sunTemple", "secondWreck", "volcano"]);
    assert.deepEqual(world.sights.filter((/** @type {any} */ sight) => sight.known).map((/** @type {any} */ sight) => sight.id), ["volcano"]);
    const built = world.sights.map((/** @type {any} */ sight) => sight.built).filter(Boolean);
    assert.deepEqual(built, ["stoneCircle", "giantTree"], "landmarks.js puts them there");
    assert.deepEqual(Catalogs.sights.rock3, { sign: "peak", tip: "rock" });
    assert.equal(Catalogs.sights.rock4, undefined, "only the first rocks count");
    assert.equal(Catalogs.sights["arch" + world.arches.length].sign, "arch");
});

test("no other file asks for a sight or a milestone by its name or number", () => {
    const js = __dirname + "/../assets/js/", names = Milestones.all().map((/** @type {any} */ Kind) => Kind.id).filter((/** @type {string} */ id) => !IA.Animals.get(id) && !["night", "hunt", "giant"].includes(id)).join("|");
    for (const file of fs.readdirSync(js)) {
        if (file.endsWith(".js") && file !== "goal.js") {
            const text = fs.readFileSync(js + file, "utf8");
            assert.doesNotMatch(text, /(LANDMARKS|landmarks)\[\d/, file);
            assert.doesNotMatch(text, /"milestone", "/, file);
            assert.doesNotMatch(text, new RegExp(`(reached|happened)\\("(${names})"`), file);
        }
    }
});
