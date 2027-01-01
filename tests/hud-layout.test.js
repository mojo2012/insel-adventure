"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { appSource } = require("./app-source.js");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");

/* The body of the first rule for a selector, so a test can tell a
   panel that sits in flow from one pinned over its neighbours. */
function rule(selector) {
    const at = html.indexOf("\n  " + selector + " {");
    assert.notEqual(at, -1, selector);
    return html.slice(at, html.indexOf("}", at));
}

test("persistent panels stack in the left column, in order", () => {
    const column = html.slice(html.indexOf('id="hudLeft"'), html.indexOf('id="hudBottomLeft"'));
    const order = ["vitals", "minimap", "mpHud",
        "rail", "toast", "prompt", "saveNote", "craftHome"];
    let last = -1;
    for (const id of order) {
        const at = column.indexOf('id="' + id + '"');
        assert.ok(at > last, id + " stacks after the panel above it");
        last = at;
    }
    /* Room/chat sits below the minimap, never on top of it. */
    assert.ok(column.indexOf('id="mpHud"') > column.indexOf('id="minimap"'));
    const stack = rule("#hudLeft");
    assert.match(stack, /display: flex; flex-direction: column/);
    assert.match(stack, /bottom: calc\(max\(env\(safe-area-inset-bottom, 0px\), var\(--bottom-padding, 0px\)\) \+ 88px\)/);
    /* On touch screens the column ends above the joystick. */
    assert.match(html, /#hudLeft \{ bottom: calc\(.*\+ 228px\)/);
});

test("stacked panels are in flow and scroll inside their slot", () => {
    for (const id of ["#vitals", "#minimap", "#mpHud", "#rail", "#craftPanel"]) {
        assert.doesNotMatch(rule(id), /position: fixed/, id + " must not be pinned over a neighbour");
    }
    assert.doesNotMatch(rule("#minimap"), /top:/);
    /* Chat growth and a long craft queue scroll, they do not cover. */
    assert.match(rule("#mpHud"), /max-height: 96px; overflow-y: auto/);
    assert.match(rule("#craftPanel"), /max-height: 100%; overflow-y: auto/);
    assert.match(rule("#craftHome"), /margin-top: auto/);
    /* None of the old fixed offsets that overlapped are left. */
    for (const gone of ["+ 150px);\n    max-width: min(320px, 72vw)", "+ 122px", "+ 292px",
        "left: 78px", "top: 21%", "top: 15%"]) {
        assert.ok(!html.includes(gone), gone);
    }
});

test("vitals are bare bars side by side, hunger and thirst round tokens below", () => {
    const vitals = html.slice(html.indexOf('id="vitals"'), html.indexOf('id="minimap"'));
    const at = ["vitalBars", "healthRow", "staminaRow", "breathRow", "vitalNeeds", "hungerRow", "thirstRow"].map((id) => vitals.indexOf(`id="${id}"`));
    assert.ok(at[0] > 0);
    assert.deepEqual(at, [...at].sort((a, b) => a - b));
    assert.match(html, /#vitalBars, #vitalNeeds \{ display: flex;/);
    /* No paper behind them, no numbers. */
    assert.doesNotMatch(vitals, /class="(plate|num)"|Num"/);
    assert.match(appSource, /\$\("hungerRow"\)\.style\.setProperty\("--level"/);
    assert.match(appSource, /\$\("thirstRow"\)\.style\.setProperty\("--level"/);
});

test("on wide screens the round map holds the top right corner, no day panel", () => {
    assert.match(html, /@media \(min-width: 901px\) and \(min-height: 521px\) \{\s*#minimap:not\(\.expanded\) \{ position: fixed; top: [^;]+; right: 10px; width: 256px/);
    assert.ok(!html.includes('id="clock"'), "the day panel is gone");
    /* Directions in both languages, the arrow, and no distance any more. */
    for (const at of ["north", "east", "south", "west"]) {
        assert.ok(html.includes('data-text="compass.' + at + '"'), at);
    }
    assert.match(html, /<g id="mapWay">/);
    assert.ok(!html.includes("waypointHud"));
});

test("FPS and build info stack in the corner, clear of the tool belt", () => {
    const corner = html.slice(html.indexOf('id="hudBottomLeft"'), html.indexOf('id="toolbelt"'));
    assert.ok(corner.indexOf('id="claudeNote"') < corner.indexOf('id="fpsCounter"'), "the sign sits above the FPS, so it never pushes it up");
    assert.ok(corner.indexOf('id="fpsCounter"') < corner.indexOf('id="buildInfo"'));
    assert.doesNotMatch(rule("#fpsCounter"), /position: fixed/);
    assert.doesNotMatch(rule("#buildInfo"), /position: fixed/);
    assert.match(rule("#toolbelt"), /max-width: calc\(100vw - 240px\)/);
});

test("for a finger the belt is folded up to the tool in the hand, and opened it is clear of the joystick", () => {
    assert.match(html, /@media \(pointer: coarse\) \{ #toolbelt:not\(\.open\) \.toolSlot:not\(\.equipped\) \{ display: none; \} \}/);
    const phone = html.slice(html.indexOf("@media (max-height: 520px) and (min-width: 560px)"));
    const joy = phone.match(/#joy \{ width: (\d+)px; height: \d+px; left: (\d+)px/);
    const belt = phone.match(/#toolbelt \{[^}]*left: calc\(50% - (\d+)px\); max-width: calc\(var\(--W\) - (\d+)px\)/);
    assert.ok(joy && belt);
    /* Left edge of the belt at its widest: half of what it leaves free, moved by its offset. */
    assert.ok(Number(belt[2]) / 2 - Number(belt[1]) >= Number(joy[1]) + Number(joy[2]), "belt beside the joystick");
});

test("centre messages keep reserved slots between the side panels", () => {
    const tops = ["#toast", "#saveNote"].map((id) => {
        const match = rule(id).match(/top: calc\(max\(12px, env\(safe-area-inset-top\)\) \+ (\d+)px\)/);
        assert.ok(match, id + " has a reserved centre slot");
        return Number(match[1]);
    });
    assert.deepEqual(tops, [...tops].sort((a, b) => a - b));
    for (const id of ["#toast", "#saveNote"]) {
        assert.match(rule(id), /max-width: min\(560px, calc\(100vw - 680px\)\)/, id);
    }
    /* The prompt stands right of the column, above the tool belt. */
    assert.match(rule("#prompt"), /left: 316px/);
    assert.match(html, /@media \(pointer: coarse\) \{\s*\/\* Keep clear of the touch action buttons[^}]*#prompt \{ right: 144px/s);
});

test("the open dialog has the screen to itself", () => {
    const css = fs.readFileSync(require("node:path").join(__dirname, "../assets/css/case.css"), "utf8");
    /* Only messages stay, on its lower edge. */
    assert.match(css, /body\.caseOpen :is\(#topBar, #toolbelt, #hudBottomLeft, #joy, #actions\) \{ display: none; \}/);
    assert.match(css, /body\.caseOpen:not\(\[data-dialog="map"\]\) #hudLeft > :not\(#toast\) \{ display: none; \}/);
    assert.match(css, /body\[data-dialog="map"\] #hudLeft > :not\(#minimap, #toast\) \{ display: none; \}/);
    assert.match(html, /body\.dialogOpen #mpHud, body\.dialogOpen #perfMeter \{ display: none; \}/);
});

test("on wide screens build, inventory and logbook stand beside the map, as on a phone", () => {
    const wide = html.slice(html.indexOf("@media (min-width: 901px) and (min-height: 521px)"), html.indexOf("@media (min-width: 1560px)"));
    assert.match(wide, /#minimap:not\(\.expanded\) \{ position: fixed; top: [^;]+; right: 10px; width: 256px;/);
    assert.match(wide, /#rail \{ position: fixed; flex-direction: row; [^}]*top: [^;]+; right: 276px; \}/);
});

test("narrow and landscape screens keep every panel in its slot", () => {
    /* Under 900px the centre slots join the column. */
    const narrow = html.slice(html.indexOf("@media (max-width: 900px)"),
        html.indexOf("@media (max-width: 700px)"));
    assert.match(narrow, /#toast, #prompt, #saveNote \{\s*position: static/);
    assert.match(narrow, /#toast\.show, #prompt\.show, #saveNote\.show \{ display: block/);
    /* On phones room/chat and crafting take reserved right slots,
       below the top bar and below each other, beside the map. */
    const phone = html.slice(html.indexOf("@media (max-width: 700px)"),
        html.indexOf("@media (max-height: 520px)"));
    assert.match(phone, /#mpHud \{\s*position: fixed; left: 188px; right: 12px;/);
    assert.match(phone, /#craftHome \{\s*position: fixed; left: 118px; right: 12px;/);
    assert.match(phone, /#rail \{ flex-direction: row/);
    /* Phones, also turned ones, are laid out like the desktop. */
    const landscape = html.slice(html.indexOf("@media (max-height: 520px)"));
    assert.match(landscape, /^@media \(max-height: 520px\) and \(min-width: 560px\), \(max-width: 900px\) and \(orientation: portrait\) \{/);
    assert.match(landscape, /#minimap:not\(\.expanded\) \{ position: fixed; top: [^;]+; right: 10px;/);
    assert.match(landscape, /#mpHud \{\s*position: fixed; left: auto; right: 128px;/);
    /* Build, inventory, logbook and gear stand in a row beside the map, the right thumb has the four buttons. */
    assert.match(landscape, /#rail \{ position: fixed; flex-direction: row;[^}]*right: 169px;/);
    assert.match(landscape, /#topBar \{ right: 124px;/);
    /* The gear keeps clear of the map: bottom right. */
    assert.match(html, /#topBar \{ top: auto; bottom: calc\(/);
});

/** @returns {any} */
function icons() {
    const file = "../assets/js/tool-icons.js";
    require(file);
    return /** @type {any} */ (globalThis).InselAdventure;
}

test("the round buttons are drawings on leather", () => {
    const { LeatherIcons } = icons();
    for (const key of Object.keys(LeatherIcons)) {
        assert.match(LeatherIcons[key], /^<svg class="onLeather" viewBox="0 0 48 48"/, key);
    }
    for (const key of ["build", "inventory", "logbook", "settings"]) {
        assert.ok(appSource.includes("LEATHER." + key), key);
    }
});

test("the display is dressed after the layout and uses pictures that exist", () => {
    assert.ok(html.indexOf("assets/css/hud.css") > html.indexOf("assets/css/fieldbook.css"));
    for (const file of ["hud.css", "fieldbook.css", "case.css"]) {
        const css = fs.readFileSync(__dirname + "/../assets/css/" + file, "utf8");
        for (const [, picture] of css.matchAll(/url\(\.\.\/(ui\/[\w-]+\.webp)\)/g)) {
            assert.ok(fs.existsSync(__dirname + "/../assets/" + picture), picture);
        }
    }
});

test("every paper is fetched while the island loads, not when its dialog opens", () => {
    const list = appSource.match(/const paperPictures = \[([^\]]+)\]/)[1].match(/[\w-]+(?=")/g);
    const css = ["hud.css", "fieldbook.css", "case.css"].map((file) => fs.readFileSync(__dirname + "/../assets/css/" + file, "utf8")).join("\n");
    const used = [...new Set([...css.matchAll(/url\(\.\.\/ui\/([\w-]+)\.webp\)/g)].map((found) => found[1]))];
    assert.deepEqual(list.slice().sort(), used.sort());
});
