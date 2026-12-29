"use strict";
/* What the prompts and the data name must be known where it is carried out:
   a missing line would only show as an E that does nothing. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Catalogs, HoldAction } = Object.assign({}, require("../assets/js/core.js"), { HoldAction: require("../assets/js/hold-action.js") });
const PlayerActions = require("../assets/js/player-actions.js");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", "assets/js", file), "utf8");

/** A game that writes down what is called: calls = ["pits.digHole", ...]. */
function fakeGame(state, own = {}) {
    const calls = [];
    const part = (name, fixed = {}) => new Proxy(fixed, {
        get: (target, key) => key in target ? target[key] : (...args) => {
            calls.push([`${name}.${String(key)}`, ...args].filter((a) => a !== undefined));
        }
    });
    const S = { mode: "playing", tools: { equipped: "hand" }, px: 0, pz: 0, ...state };
    const game = { S, controlHeading: () => 0, noiseBurst() {}, toast: (text) => calls.push(["toast", text]), equipTool: (tool) => calls.push(["equip", tool]) };
    const fixed = {
        menus: { choiceMenuOpen: () => false }, storage: { openCabinet: null }, climbing: { climb: null }, fields: { tallGrassAhead: () => null },
        hunting: { thrownSpear: null }, pits: { shovelMode: 0 }, building: { siting: null }, work: { actionBusy: () => false, playerAction: null }
    };
    for (const name of ["crafting", "buildMenu", "building", "placing", "hunting", "gathering", "apples", "finds", "angling", "mining", "storage", "felling",
        "fields", "treeWork", "pits", "home", "menus", "sleeping", "work", "mineCart", "drinking", "resting", "climbing"]) {
        game[name] = part(name, Object.assign({}, fixed[name], own[name]));
    }
    return { calls, S, game, actions: PlayerActions.create(game) };
}

/** Keys of a table in the source: from its first line to the closing brace. */
function keysOf(file, name) {
    const body = read(file).match(new RegExp(`const ${name} = \\{\\n([\\s\\S]*?)\\n        \\};`))[1];
    return [...body.matchAll(/^ {12}(\w+):/gm)].map((m) => m[1]);
}

test("every kind of prompt has something to do", () => {
    const { ACTIONS } = fakeGame().actions;
    const kinds = new Set();
    /* Places to sleep or drink have a kind and a label too, but no prompt. */
    for (const file of fs.readdirSync(path.join(__dirname, "../assets/js")).filter((name) => name.endsWith(".js"))) {
        for (const m of read(file).matchAll(/\{ kind: ([^,]*),[^{}]{0,120}?\blabel: [^{}]*?\b(?:prompt|info|markerScale):/g)) {
            for (const [, kind] of m[1].matchAll(/"(\w+)"/g)) {
                kinds.add(kind);
            }
        }
    }
    assert.ok(kinds.size > 45, `${kinds.size} kinds found`);
    kinds.delete("climbing");   // on the tree E is handled before (whileClimbing)
    assert.deepEqual([...kinds].filter((kind) => !ACTIONS[kind]), []);
    for (const kind of Object.keys(HoldAction.REPEATABLE)) {
        assert.ok(ACTIONS[kind], `held: ${kind}`);
    }
});

test("E does what the prompt says, with what it is about", () => {
    const run = (act, state, source) => {
        const g = fakeGame({ nearAction: act, ...state }); g.actions.interact(source); return g.calls;
    };
    assert.deepEqual(run({ kind: "chop", tree: "oak" }), [["treeWork.chopTree", "oak"]]);
    assert.deepEqual(run({ kind: "shoot" }, {}, "mouse"), [["hunting.startBowDraw", "mouse"]]);
    assert.deepEqual(run({ kind: "equip", tool: "saw" }), [["equip", "saw"]]);
    assert.deepEqual(run({ kind: "info", info: "Zu tief" }), [["toast", "Zu tief"]]);
    assert.deepEqual(run({ kind: "chop", tree: "oak" }, { sleeping: true }), []);
});

test("a workshop with one product makes it, with several it opens the book", () => {
    const { Entities, EntityWorld, Abilities } = /** @type {any} */ (globalThis).InselAdventure;
    for (const [kind, { makes }] of Object.entries(Catalogs.workshops)) {
        const /** @type {any[]} */ calls = [], world = new EntityWorld({ S: { playTime: 0 }, craftItem: (/** @type {string} */ type) => calls.push(["make", type]), openBook: (/** @type {string} */ page) => calls.push(["book", page]) });
        const workshop = new (Entities.get(kind))(world, { x: 0, z: 0 }).get(Abilities.Workshop);
        fakeGame({ nearAction: { kind: "workshop", workshop } }).actions.interact();
        assert.deepEqual(calls, [makes.length === 1 ? ["make", makes[0]] : ["book", "supplies"]], kind);
    }
});

test("with nothing in front the tool in hand is used", () => {
    const use = (tool, own, state) => {
        const g = fakeGame({ tools: { equipped: tool, [tool]: true }, ...state }, own); g.actions.interact(); return g.calls.map((call) => call[0]);
    };
    assert.deepEqual(use("shovel"), ["pits.digHole"]);
    assert.deepEqual(use("shovel", { pits: { shovelMode: 1 } }), ["pits.digTrench"]);
    assert.deepEqual(use("rod"), ["angling.startCast"]);
    assert.deepEqual(use("spear"), ["hunting.startBowDraw"]);
    assert.deepEqual(use("spear", { hunting: { thrownSpear: {} } }), ["work.beginAction"], "the spear is gone: an empty swing");
    assert.deepEqual(use("scythe", { fields: { tallGrassAhead: () => "spot" } }), ["fields.cutTallGrass"]);
    assert.deepEqual(use("axe"), ["work.beginAction"]);
    assert.deepEqual(use("axe", {}, { swimming: true }), []);
    assert.deepEqual(use("hand"), []);
    const { Tools } = /** @type {any} */ (globalThis).InselAdventure, { ACTIONS } = fakeGame().actions;
    for (const tool of Catalogs.toolOrder) {
        for (const skill of Tools.tool(tool).abilities) {
            const kind = skill.use(fakeGame().game);
            assert.ok(kind === null || ACTIONS[kind], `${tool}: ${kind}`);
        }
    }
});

test("the work carries its kind, so holding E repeats it", () => {
    const work = { playerAction: {} };
    fakeGame({ tools: { equipped: "trowel", trowel: true } }, { work }).actions.interact();
    assert.equal(work.playerAction.kind, "trowelDig");
});

test("every building can be put up, every item in the bag has a picture and its button", () => {
    assert.deepEqual(Object.keys(Catalogs.buildings).filter((key) => !globalThis.InselAdventure.Entities.get(key)), []);
    const icons = [...keysOf("inventory-panel.js", "ICONS"), ...Object.keys(require("../assets/js/tool-icons.js"))];
    assert.deepEqual([...Object.keys(Catalogs.items), ...Object.keys(Catalogs.tools)].filter((key) => !icons.includes(key)), []);
});

test("collecting and interacting are separate: E never collects, F never interacts", () => {
    const /** @type {any[][]} */ collectibles = [
        [{ kind: "collect", node: "wood" }, ["gathering.collect", "wood"]],
        [{ kind: "seaPickup", pickup: "shell" }, ["gathering.pickupSea", "shell"]],
        [{ kind: "foragePickup", pickup: "mushroom" }, ["gathering.pickupForage", "mushroom"]],
        [{ kind: "fallenApple", apple: "apple" }, ["apples.pickupFallenApple", "apple"]],
        [{ kind: "retrieveArrow", arrow: "arrow" }, ["hunting.retrieveArrow", "arrow"]],
        [{ kind: "retrieveSpear" }, ["hunting.retrieveSpear"]],
        [{ kind: "find", find: { relic: { id: "disc" } } }, ["finds.takeFind"]]
    ];
    for (const [act, call] of collectibles) {
        const e = fakeGame({ nearAction: act });
        e.actions.interact();
        assert.deepEqual(e.calls, [], `E must not collect ${act.kind}`);
        const f = fakeGame({ nearAction: act });
        f.actions.collect();
        assert.equal(f.calls.length, 1, `F collects ${act.kind}`);
        assert.equal(f.calls[0][0], call[0], act.kind);
        if (call[1]) {
            assert.equal(f.calls[0][1], call[1], act.kind);
        }
    }
    for (const act of [{ kind: "chop", tree: "oak" }, { kind: "cabinet", cabinet: "box" },
        { kind: "door", door: "door" }, { kind: "sleep", spot: "bed" },
        { kind: "shakeApples", tree: "apple" }, { kind: "harvest", hole: "hole" },
        { kind: "fishTrap", trap: "trap", trapTotal: 0 },
        { kind: "find", find: { thing: {}, relic: { id: "fire", stays: true } } },
        { kind: "find", find: { thing: {}, relic: { id: "gate" } } },
        { kind: "find", find: { relic: { id: "statue", stays: true } } }]) {
        const f = fakeGame({ nearAction: act });
        f.actions.collect();
        assert.deepEqual(f.calls, [], `F must not interact: ${act.kind}`);
        assert.equal(PlayerActions.isCollect(act), false, act.kind);
    }
    // Nothing in front: F does nothing at all, not even a swing.
    const none = fakeGame({ nearAction: null, tools: { equipped: "axe", axe: true } });
    none.actions.collect();
    assert.deepEqual(none.calls, []);
});

test("a stone pile under the hammer is smashed with E and collected with F", () => {
    const act = { kind: "smashStonePile", node: "stones" };
    const e = fakeGame({ nearAction: act });
    e.actions.interact();
    assert.deepEqual(e.calls, [["gathering.smashStonePile", "stones"]]);
    const f = fakeGame({ nearAction: act });
    f.actions.collect();
    assert.deepEqual(f.calls, [["gathering.collect", "stones"]]);
});
