"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const SiteClearing = /** @type {any} */ (require(path.join(__dirname, "..", "assets", "js/site-clearing.js")));

test("a crag that makes room for a late site takes along what grows on its ledges", () => {
    const entry = (/** @type {number} */ x) => ({ x, z: 0, sx: 1, sz: 1, y: 9, dropped: false });
    const crag = (/** @type {number} */ x) => ({ x, z: 0, reach: 10, gone: false, entry: entry(x), grown: [entry(x + 30), entry(x + 31)] });
    const near = crag(0), far = crag(500);
    SiteClearing.clear({
        places: { late: (/** @type {number} */ x, /** @type {number} */ _z, /** @type {number} */ margin) => Math.abs(x) < 5 + margin, nearLate: () => false, open: () => [] },
        treeRegistry: [], treeGrid: {}, nodes: [], boulders: [], colliders: [], parts: {}, ground: () => 0, crags: { crags: [near, far] },
        batcher: { drop: (/** @type {any[]} */ list) => list.forEach((e) => {
            e.dropped = true;
        }), pending: () => [] }
    });
    assert.ok(near.gone && near.entry.dropped && near.grown.every((e) => e.dropped), "also far out on a ledge");
    assert.ok(!far.gone && !far.entry.dropped && far.grown.every((e) => !e.dropped), "all others stay");
});
