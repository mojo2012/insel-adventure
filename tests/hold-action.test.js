"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const HoldAction = require("../assets/js/hold-action.js");

function held(kind, tool, source) {
    const state = HoldAction.create();
    HoldAction.press(state, source || "key");
    assert.equal(HoldAction.arm(state, kind, tool), true, kind + " arms");
    return state;
}
const ctx = (kind, tool, extra) =>
    Object.assign({ kind, tool, busy: false, blocked: false }, extra);

test("work repeats while held: sawing, chopping, hammering, gathering", () => {
    for (const [kind, tool] of [["cutUp", "saw"], ["chop", "axe"],
        ["smash", "hammer"], ["mine", "hammer"], ["collect", "hand"],
        ["foragePickup", "hand"], ["dig", "shovel"], ["cutGrass", "sickle"]]) {
        const state = held(kind, tool);
        assert.equal(HoldAction.canRepeat(state, ctx(kind, tool)), true, kind);
    }
});

test("one-shot actions and the bow never repeat", () => {
    for (const kind of ["shoot", "sleep", "cabinet", "door", "place",
        "part", "choose", "pitMenu", "cast", "reel", "throwSpear",
        "equip", "climb", "drink", "info", "emptySwing", null]) {
        const state = HoldAction.create();
        HoldAction.press(state, "key");
        assert.equal(HoldAction.arm(state, kind, "bow"), false, String(kind));
        assert.equal(HoldAction.canRepeat(state, ctx(kind, "bow")), false);
    }
});

test("release stops the repeat, per source", () => {
    const state = held("chop", "axe");
    HoldAction.press(state, "touch");
    HoldAction.release(state, "key");
    assert.equal(HoldAction.canRepeat(state, ctx("chop", "axe")), true,
        "touch still holds");
    HoldAction.release(state, "touch");
    assert.equal(HoldAction.canRepeat(state, ctx("chop", "axe")), false);
    assert.equal(state.kind, null);
    // Pressing again without a fresh action does not revive the work.
    HoldAction.press(state, "key");
    assert.equal(HoldAction.canRepeat(state, ctx("chop", "axe")), false);
});

test("busy movement, dialog, tool switch and lost target block repeats", () => {
    const state = held("cutUp", "saw");
    assert.equal(HoldAction.canRepeat(state,
        ctx("cutUp", "saw", { busy: true })), false, "cooldown: still sawing");
    assert.equal(HoldAction.canRepeat(state,
        ctx("cutUp", "saw", { blocked: true })), false, "dialog open");
    assert.equal(HoldAction.canRepeat(state, ctx("cutUp", "axe")), false,
        "tool switched");
    assert.equal(HoldAction.canRepeat(state, ctx(null, "saw")), false,
        "trunk finished, no target");
    assert.equal(HoldAction.canRepeat(state, ctx("collect", "saw")), false,
        "different kind in reach");
    HoldAction.stop(state);   // tool switch / dialog latch off
    assert.equal(HoldAction.canRepeat(state, ctx("cutUp", "saw")), false);
});

test("ground work repeats with no nearAction, but not into a menu", () => {
    const dig = held("dig", "shovel");
    assert.equal(HoldAction.canRepeat(dig, ctx(null, "shovel")), true);
    assert.equal(HoldAction.canRepeat(dig, ctx("pitMenu", "shovel")), false,
        "the dug hole's menu is never opened by holding");
    const grass = held("cutGrass", "scythe");
    assert.equal(HoldAction.canRepeat(grass, ctx(null, "scythe")), true);
    assert.equal(HoldAction.canRepeat(grass, ctx("cutGrass", "scythe")), true);
});

test("a denied first press latches off until release", () => {
    const state = HoldAction.create();
    HoldAction.press(state, "pad");
    assert.equal(HoldAction.arm(state, null, "axe"), false, "exhausted: no action");
    assert.equal(HoldAction.canRepeat(state, ctx("chop", "axe")), false,
        "holding on does not retry every frame");
});

test("the game wires key, touch button and gamepad A to the hold", () => {
    const app = require("./app-source.js").appSource;
    assert.match(app, /holdPress\("key"\); interact\(\); armHold\(\);/);
    assert.match(app, /holdRelease\("key"\)/);
    assert.match(app, /holdPress\("touch"\)/);
    assert.match(app, /holdRelease\("touch"\)/);
    assert.match(app, /pressed\[0\]\) \{\s*holdPress\("pad"\);\s*\} else \{\s*holdRelease\("pad"\)/);
    assert.match(app, /stepHoldAction\(moving\.wants\)/);
    assert.match(app, /playerAction\.t < move\.free/,
        "repeat chains at the movement's free point, its own cooldown");
    assert.match(app, /IA\.HoldAction\.stop\(holdState\);   \/\/ switching tools/);
    assert.match(app, /a dialog ends a held repeat/);
    assert.match(app, /startAim\(S\.tools\.equipped, "touch"\);   \/\/ hold to aim, release to loose/);
    assert.match(require("./page-source.js").html, /assets\/js\/hold-action\.js/);
    assert.match(require("./page-source.js").html, /gedrückt halten \(am Handy der Aktions- oder Sammelknopf/);
});
