"use strict";
/* Collecting is its own verb: F on the keyboard (rebindable, in the
   settings) and LT on a gamepad. There is no touch button for it any
   more, nor for jump, crouch, sit, eat or the options menu; those
   actions live on keys until a new touch control is designed. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("no touch buttons for collect, jump, crouch, sit, eat or options", () => {
    const html = read("index.html");
    const input = read("assets/js/player-input.js");
    for (const id of ["btnCollect", "btnJump", "btnLow", "btnRest", "btnEat", "btnMore"]) {
        assert.ok(!html.includes('id="' + id + '"'), id + " gone from the page");
        assert.ok(!input.includes('$("' + id + '")'), id + " not wired");
    }
    assert.ok(html.includes('id="btnAct"'), "the action button stays");
    assert.ok(input.includes('isBound("collect", e.code)'), "its own key");
    assert.ok(!input.includes('isBound("eat"'), "no eat key any more");
    assert.ok(input.includes("tapped(6)"), "LT collects on a gamepad");
    assert.match(input, /tapped\(3\)\) \{\s*eat\(\)/, "Y still eats on a gamepad");
    const app = require("./app-source.js").appSource;
    assert.ok(app.includes("collect: actions.collect"), "the game hands collect to the input");
    assert.ok(app.includes("isCollect: actions.isCollect"), "and the prompt knows collectibles");
});

test("the prompt names the bound keys", () => {
    const prompt = read("assets/js/interaction-prompt.js");
    assert.ok(!prompt.includes('$("btnCollect")'));
    assert.ok(prompt.includes('boundCode("collect")'));
    assert.ok(prompt.includes('boundCode("interact")'));
    assert.ok(prompt.includes("actBtn.classList.toggle(\"ready\", !collectable)"));
});

test("the choice menu no longer collects", () => {
    const menu = read("assets/js/action-menu.js");
    assert.ok(!menu.includes("collect(node)"), "no collecting a node from G");
});

test("holding F repeats through collect, holding E through interact", () => {
    const work = read("assets/js/work-moves.js");
    assert.ok(work.includes("game.actions.isCollect(S.nearAction)"));
    assert.ok(work.includes("game.actions.collect(source)"));
    assert.ok(work.includes("repeatAct(holdState.sources.mouse"));
});
