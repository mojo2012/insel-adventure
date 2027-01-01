"use strict";
/* Every menu with a gamepad: where the frame goes (pad-menu.js, data/pad-menu.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const asset = (/** @type {string} */ name) => path.join(__dirname, "../assets/js", name);
require(asset("data/pad-menu.js"));
require(asset("data/display.js"));
const PadMenu = require(asset("pad-menu.js")), { padMenu, display } = /** @type {any} */ (globalThis).InselAdventure.GameData;
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8"), desk = fs.readFileSync(asset("dialog-desk.js"), "utf8");

const box = (/** @type {number} */ left, /** @type {number} */ top, width = 40, height = 40) => ({ left, top, right: left + width, bottom: top + height });
const go = (/** @type {any} */ from, /** @type {any[]} */ boxes, /** @type {number} */ x, /** @type {number} */ y) => PadMenu.next(from, boxes, x, y, padMenu.aside);

test("in a grid the frame goes to the neighbour, and at the edge it stays", () => {
    const grid = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => box(i % 3 * 50, Math.floor(i / 3) * 50)), middle = grid[4];
    assert.deepEqual([go(middle, grid, 1, 0), go(middle, grid, -1, 0), go(middle, grid, 0, 1), go(middle, grid, 0, -1)], [5, 3, 7, 1]);
    assert.equal(go(grid[2], grid, 1, 0), -1);
    assert.equal(go(grid[0], grid, 0, -1), -1);
});

test("straight ahead goes before what is near but aside", () => {
    const from = box(0, 0), list = [box(60, 60), box(0, 120)];
    assert.equal(go(from, list, 0, 1), 1);
    assert.equal(go(from, [box(60, 60)], 0, 1), 0, "aside is better than nothing");
});

test("from a wide row to the button beside the list", () => {
    const rows = [0, 1, 2, 3].map((i) => box(0, i * 50, 300)), button = box(340, 400, 200);
    assert.equal(go(rows[2], [...rows, button], 1, 0), 4);
    assert.equal(go(button, [...rows, button], -1, 0), 3);
});

test("when the button is gone the frame takes the nearest one", () => {
    assert.equal(PadMenu.nearest(box(50, 0), [box(0, 0), box(60, 0), box(200, 0)]), 1);
    assert.equal(PadMenu.nearest(box(0, 0), []), -1);
});

test("every dialog and every page has its place in the table, and the page has all of them", () => {
    const names = [...desk.matchAll(/^ {12}(\w+): \{ shown:/gm)].map((found) => found[1]);
    assert.ok(names.length >= 10);
    assert.deepEqual(Object.keys(padMenu.dialogs).sort(), names.sort());
    for (const selector of [...Object.values(padMenu.dialogs), ...padMenu.screens, padMenu.busy, "#padHints", ...padMenu.follows.map((/** @type {any} */ one) => one.act)]) {
        const id = /** @type {RegExpMatchArray} */ (String(selector).match(/^#(\w+)/))[1];
        assert.ok(html.includes('id="' + id + '"') || id === "invAction", id);
    }
    for (const button of ["pageBack", "pageOn", "tabBack", "tabOn"]) {
        assert.equal(typeof display.pad[button], "number", button);
    }
});

test("on the map A sets the waypoint, X deletes it, Y jumps there only if allowed, and the sticks move the map", () => {
    const /** @type {any[]} */ done = [], note = (/** @type {string} */ what) => (/** @type {number[]} */ ...numbers) => done.push([what, ...numbers.map(Math.round)]);
    let may = false;
    const map = { place: note("place"), remove: note("remove"), jump: note("jump"), move: note("move"), canJump: () => may };
    const menu = { game: { map }, rules: padMenu }, still = { x: 0, y: 0, lookX: 0, lookY: 0 };
    const press = (/** @type {string} */ button, sticks = {}) => PadMenu.prototype.point.call(menu, 0.1, { ...still, ...sticks, tapped: (/** @type {string} */ one) => one === button });
    press("a"); press("x"); press("y");
    may = true;
    press("y"); press(""); press("", { x: 1 }); press("", { y: 0.5 }); press("", { lookX: -1 });
    const far = padMenu.scroll * 0.1;
    assert.deepEqual(done, [["place"], ["remove"], ["jump"], ["move", -far, -0], ["move", -0, Math.round(-far / 4)], ["move", far, -0]]);
});
