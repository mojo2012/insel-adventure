"use strict";
/* A, B, X and Y are the same on the screen and on a gamepad: one table says what they do. */
const test = require("node:test");
const assert = require("node:assert/strict");
["core", "data/display", "data/four-buttons", "tool-icons", "hold-action", "four-buttons"].forEach((name) => require("../assets/js/" + name + ".js"));
const all = /** @type {any} */ (globalThis).InselAdventure;

/** A stand-in for an element of the page. */
function fakeElement() {
    /** @type {Record<string, any>} */
    const parts = { ".draw": {}, ".says": {} };
    return { dataset: {}, setAttribute() {}, addEventListener() {}, className: "", innerHTML: "", querySelector: (/** @type {string} */ what) => parts[what] };
}
/** The four buttons in a game made of notes. @param {any} state @param {any} [more] */
function start(state, more) {
    /** @type {Record<string, any>} */
    const page = {}, /** @type {string[]} */ log = [];
    Object.assign(globalThis, { document: { getElementById: (/** @type {string} */ id) => page[id] || (page[id] = fakeElement()) } });
    all.phrase = (/** @type {string} */ key) => key;
    all.WildAbilities = { PickedInCrown: "crown", treeCan: (/** @type {any} */ tree, /** @type {string} */ what) => !!tree && tree.can === what };
    all.ToolAbilities = { Digs: "digs" }; all.ItemAbilities = { GivesLight: "light" }; all.RelicAbilities = { Shines: "shines" };
    all.Items = { count: () => 1 }; all.Tools = { held: () => false };
    all.PlayerActions = { isCollect: (/** @type {any} */ act) => !!act && act.kind === "foragePickup" };
    const note = (/** @type {string} */ name) => (/** @type {any} */ value) => log.push(value === undefined ? name : name + ":" + value);
    const game = Object.assign({
        S: Object.assign({ mode: "playing", tools: { equipped: "axe" }, nearAction: null, torch: 0 }, state),
        parts: { chosen: null, turn: note("turn") }, places: { log: { can: () => false }, daylight: () => 1 }, stance: { want: 0, low: 0 }, bowAim: {},
        climbing: { climb: null, descendTree: note("slide") }, holdState: all.HoldAction.create(), isNight: () => false, actionsHere: () => [], buttonChoice: null, bowDrawing: () => false
    }, more);
    for (const name of ["initAudio", "holdPress", "holdRelease", "armHold", "interact", "collect", "jump", "lowerStance", "openBuildTab", "stopPlacing", "cancelBowDraw", "toggleTorch", "eat", "toggleRest", "openActionMenu", "releaseAim", "closeChoiceMenu"]) {
        game[name] = game[name] || note(name);
    }
    const four = all.FourButtons.create(game);
    /** What a press of the place does. @param {string} place */
    const does = (place) => {
        log.length = 0; four.press(place, "padKey"); four.release(place, "padKey");
        return log.filter((entry) => !/^(hold|arm)/.test(entry)).join(" ");
    };
    return { four, game, page, log, does };
}

test("every command, condition and drawing of the table exists", () => {
    const { page } = start({});
    assert.ok(page["four-a"] && page["four-b"] && page["four-x"] && page["four-y"] && page["four-more"]);
    const data = all.GameData.fourButtons, source = require("node:fs").readFileSync(__dirname + "/../assets/js/four-buttons.js", "utf8");
    for (const situation of data.situations) {
        assert.match(source, new RegExp("\\n {12}" + situation.when + ": \\(\\) =>"), situation.when);
        for (const place of all.FourButtons.PLACES) {
            assert.ok(!situation[place] || new RegExp("\\n {12}" + situation[place] + ": ").test(source), situation[place]);
        }
    }
    for (const icon of [...Object.values(data.kinds), ...Object.values(data.tools)]) {
        assert.ok(all.LeatherIcons[/** @type {string} */ (icon)], String(icon));
    }
    for (const [, icon] of source.matchAll(/icon: \(\) => "(\w+)"/g)) {
        assert.ok(all.LeatherIcons[icon], icon);
    }
    assert.equal(data.situations.at(-1).when, "always");
});

test("on land: A jumps, B acts and collects, Y ducks and then lies down", () => {
    const { does, game } = start({ nearAction: { kind: "foragePickup", label: "Pilz" } });
    assert.equal(does("a"), "jump");
    assert.equal(does("b"), "collect");
    assert.equal(does("y"), "lowerStance:1");
    game.stance.want = 1;
    assert.equal(does("y"), "lowerStance:2");
    game.stance.want = 2;
    assert.equal(does("y"), "", "lower than lying is nothing");
    game.S.nearAction = { kind: "chop", label: "Fällen" };
    assert.equal(does("b"), "interact:padKey");
});

test("X runs while it is held, and after a tap until one stands still", (/** @type {any} */ t) => {
    const { four } = start({}), tap = all.GameData.fourButtons.tap;
    let now = 1000;
    t.mock.method(performance, "now", () => now);
    const press = (/** @type {number} */ long) => {
        four.press("x", "touch"); now += long; four.step(true); four.release("x", "touch");
    };
    four.press("x", "touch"); four.step(false);
    assert.equal(four.running, true, "pressed before walking");
    now += tap * 3; four.step(true); four.release("x", "touch");
    assert.equal(four.running, false, "held");
    press(tap / 2); four.step(true);
    assert.equal(four.running, true, "tapped");
    four.step(false);
    assert.equal(four.running, false, "stood still");
    press(tap / 2); press(tap / 2);
    assert.equal(four.running, false, "tapped again");
    now += tap; four.press("x", "touch"); four.release("x", "touch"); four.step(false); four.step(false);
    assert.equal(four.running, true, "tapped while standing: waits for the first step");
});

test("in the water Y dives and A surfaces for as long as they are held", () => {
    const { four, game } = start({ swimming: true });
    four.press("y", "touch");
    assert.equal(four.diving, true);
    game.S.diving = true;
    four.press("a", "padKey");
    assert.equal(four.rising, true);
    four.releaseAll("padKey"); four.release("y", "touch");
    assert.deepEqual([four.diving, four.rising], [false, false]);
});

test("what was pressed is let go of, even when the place means something else by then", () => {
    const { four, game } = start({ swimming: true });
    four.press("y", "touch");
    game.S.swimming = false;
    four.release("y", "touch");
    assert.equal(four.diving, false);
});

test("building, climbing and aiming change the places", () => {
    const { does, game } = start({});
    game.parts.chosen = { type: "wall" };
    assert.equal(["a", "x", "y"].map(does).join(), "stopPlacing,turn,openBuildTab:parts");
    game.climbing.climb = { tree: { can: "crown" } };
    assert.equal(["a", "x", "y"].map(does).join(), ",openActionMenu,slide");
    game.bowDrawing = () => true;
    assert.equal(["a", "x", "y"].map(does).join(), "cancelBowDraw,,");
});

test("letting go of B looses the arrow only for the button that drew it", () => {
    const { does, game } = start({}, { bowDrawing: () => true, bowAim: { source: "touch" } });
    assert.equal(does("b"), "interact:padKey");
    game.bowAim.source = "padKey";
    assert.equal(does("b"), "interact:padKey releaseAim");
});

test("the dots put the rare things on the same four, for one choice", () => {
    const { four, does, page } = start({});
    four.turnPage(); four.refresh();
    assert.equal(page["four-y"].querySelector(".says").textContent, "fourButtons.torchCount");
    assert.equal(does("y"), "toggleTorch");
    assert.equal(does("y"), "lowerStance:1", "back to the usual page");
    for (const [place, what] of Object.entries({ a: "toggleRest", b: "", x: "eat" })) {
        four.turnPage();
        assert.equal(does(place), what);
    }
});

test("the page shows a place as shining, pale or empty", () => {
    const { four, game, page } = start({ nearAction: { kind: "chop", label: "Fällen" } });
    four.refresh();
    assert.equal(page["four-b"].className, "fourBtn ready");
    assert.equal(page["four-b"].querySelector(".says").textContent, "Fällen");
    game.stance.want = 2; four.refresh();
    assert.equal(page["four-y"].className, "fourBtn off");
    game.S.resting = true; four.refresh();
    assert.equal(page["four-a"].className, "fourBtn empty");
});

/** A game with a tree at which these things can be done. @param {string[]} names @param {any} [state] */
function atTree(names, state) {
    /** @type {string[]} */
    const done = [];
    const entries = names.map((name) => ({ title: name, desc: "why " + name, icon: "", enabled: name !== "bark", run: () => done.push(name) }));
    const /** @type {any} */ table = { actionsHere: () => entries, buttonChoice: null };
    const all = start(state || {}, table);
    all.game.openActionMenu = () => {
        all.game.buttonChoice = { title: "Tree", entries };
    };
    all.game.closeChoiceMenu = () => {
        all.game.buttonChoice = null;
    };
    return Object.assign(all, { done });
}

test("a choice stands on A, X and Y, and B leaves it", () => {
    const { four, does, page, done, game } = atTree(["fell", "prune", "bark"]);
    four.turnPage(); four.refresh();
    assert.equal(page["four-x"].querySelector(".says").textContent, "prune");
    assert.equal(page["four-y"].className, "fourBtn off", "not possible now");
    assert.match(four.choiceText(), /Tree.*<b>A<\/b><span>why fell.*<b>X<\/b><span>why prune.*off"><b>Y<\/b><span>why bark/);
    does("y");
    assert.ok(game.buttonChoice, "what is not possible leaves the choice open");
    does("x");
    assert.deepEqual([done.join(), game.buttonChoice], ["prune", null]);
    four.turnPage(); does("b");
    assert.deepEqual([done.join(), game.buttonChoice], ["prune", null]);
    assert.equal(four.choiceText(), "");
});

test("the dots turn the pages of a choice and end at the general page", () => {
    const { four, does, page, done, game } = atTree(["fell", "prune", "bark", "climb"]);
    four.turnPage(); four.turnPage(); four.refresh();
    assert.equal(page["four-a"].querySelector(".says").textContent, "climb");
    assert.equal(page["four-x"].className, "fourBtn empty");
    four.turnPage(); four.refresh();
    assert.equal(game.buttonChoice, null);
    assert.equal(does("x"), "eat");
    four.turnPage(); does("a");
    assert.equal(done.join(), "fell", "the next choice begins at its first page");
});

test("a choice that B opened has no general page behind it", () => {
    const { four, page, game } = atTree(["fell", "prune"]);
    game.openActionMenu(); four.refresh();
    assert.equal(page["four-more"].className, "fourBtn empty");
    four.turnPage();
    assert.ok(game.buttonChoice);
});
