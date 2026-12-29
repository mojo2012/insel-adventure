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
