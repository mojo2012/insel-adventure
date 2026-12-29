"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const IA = require("../assets/js/core.js") && globalThis.InselAdventure;
const icons = require("../assets/js/tool-icons.js");

test("every tool has a drawing of its own", () => {
    const drawings = IA.Catalogs.toolOrder.concat("hand", "torch", "arrow").map((type) => {
        assert.match(icons[type] || "", /^<svg .*<\/svg>$/, type);
        assert.doesNotMatch(icons[type], /undefined|NaN/, type);
        return icons[type];
    });
    assert.equal(new Set(drawings).size, drawings.length);
});
