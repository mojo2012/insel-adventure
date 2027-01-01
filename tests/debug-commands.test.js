"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
asset("js/texts.js");
const DebugCommands = asset("js/debug-commands.js");

test("debug chat commands parse weather and time", () => {
    const parse = DebugCommands.parse;
    assert.deepEqual(parse("/debug weather=sunny"), { weather: "clear" });
    assert.deepEqual(parse("/debug weather=rain"), { weather: "rain" });
    assert.deepEqual(parse("/debug weather=natural"), { weather: "natural" });
    assert.deepEqual(parse("/debug time=8:30"), { hour: 8.5 });
    assert.deepEqual(parse("/debug time=10"), { hour: 10 });
    assert.deepEqual(parse("/debug day"), { hour: 10 });
    assert.deepEqual(parse("/debug night"), { hour: 0 });
    assert.deepEqual(parse("/debug"), { help: true });
    assert.deepEqual(parse("/debug weather=banana"), { error: true });
    assert.deepEqual(parse("/debug time=25:00"), { error: true });
    assert.equal(parse("hello"), null);
    assert.equal(parse("/debugger"), null);
});

test("debug give takes the item from the catalogs and says so", () => {
    globalThis.InselAdventure.Catalogs = { items: { arrow: { label: "Pfeil", plural: "Pfeile" } } };
    const /** @type {string[]} */ said = [];
    const game = {
        S: { inv: /** @type {Record<string, number>} */ ({}), known: [], sleeping: false, hour: 8, day: 1 },
        sky: {},
        toast: (/** @type {string} */ msg) => said.push(msg),
        refreshHUD: () => {},
        debug: true
    };
    const commands = DebugCommands.create(game);
    assert.equal(commands.handle("/debug give=arrow:20"), true);
    assert.equal(game.S.inv.arrow, 20);
    assert.deepEqual(game.S.known, ["arrow"]);
    assert.match(said[0], /20/);
    assert.match(said[0], /Pfeile/);
    assert.equal(commands.handle("/debug give=banana:5"), true);
    assert.equal(game.S.inv.banana, undefined);
    assert.match(said[1], /give=arrow:20/);
});
