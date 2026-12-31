"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const MenuView = require("../assets/js/menu-view.js");
const open = { top: () => 0, free: () => true, trees: [] };

test("on open ground the menu looks from the south, far away", () => {
    const view = MenuView.choose({ x: 5, y: 0, z: 7 }, open);
    assert.ok(Math.abs(view.x) < 1e-9 && view.z === 1 && view.dist === 54);
    const eye = MenuView.place(view, { x: 5, y: 0, z: 7 }, 0, open.top);
    assert.deepEqual([eye.x, eye.y, eye.z], [5, 15, 61]);
});

test("below a mountain in the south the camera never stands in the ground", () => {
    const top = (_x, z) => Math.max(0, z) * 1.2, at = { x: 0, y: 0, z: 0 };
    const view = MenuView.choose(at, { ...open, top });
    assert.ok(view.z < 0.5, "looks from another side");
    for (let s = -1; s <= 1; s += 0.1) {
        const eye = MenuView.place(view, at, s, top);
        assert.ok(eye.y >= top(eye.x, eye.z) + 3 - 1e-9);
    }
});

test("in a narrow pit and behind rocks there is still a view", () => {
    const pit = (x, z) => (Math.hypot(x, z) < 14 ? 0 : 60), at = { x: 0, y: 0, z: 0 };
    assert.ok(MenuView.choose(at, { ...open, top: pit }).dist < 14);
    assert.ok(MenuView.choose(at, { top: () => 0, free: () => false, trees: [] }));
    assert.ok(MenuView.choose(at, { ...open, free: (_a, b) => b.x > 20 }).x > 0.5, "goes where no rock is in the way");
});

/** @param {number} x @param {number} z */
const oak = (x, z) => ({ x, z, baseY: 0, height: 18, crownR: 4, trunkR: 0.8, crownStart: 0.4 });

test("the camera does not fly through a tree that stands between two points of its swing", () => {
    /* From the south at 54 m the swing is looked at every 13 m; the tree stands in the gap. */
    const trees = [oak(6.5, 54)], at = { x: 0, y: 0, z: 0 }, south = { x: 0, z: 1, dist: 54 };
    assert.ok(MenuView.throughTrees(south, at, open.top, trees) > 0);
    const view = MenuView.choose(at, { ...open, trees });
    assert.equal(MenuView.throughTrees(view, at, open.top, trees), 0);
});

test("a tree the camera only looks past does not change the view", () => {
    const view = MenuView.choose({ x: 0, y: 0, z: 0 }, { ...open, trees: [oak(0, 80), oak(-40, 20)] });
    assert.ok(Math.abs(view.x) < 1e-9 && view.dist === 54);
});

test("in a dense wood the view with the least tree in its way wins, not simply the usual one", () => {
    const trees = [];
    for (let x = -70; x <= 70; x += 7) {
        for (let z = -70; z <= 70; z += 7) {
            if (Math.hypot(x, z) > 12) {
                trees.push(oak(x, z));
            }
        }
    }
    const at = { x: 0, y: 0, z: 0 }, view = MenuView.choose(at, { ...open, trees });
    assert.ok(MenuView.throughTrees(view, at, open.top, trees) < MenuView.throughTrees({ x: 0, z: 1, dist: 54 }, at, open.top, trees));
});

test("a view past a tree close before the camera is worth less than a free one", () => {
    const at = { x: 0, y: 0, z: 0 }, trees = [oak(-7, 44), oak(7, 42), oak(0, 38)], south = { x: 0, z: 1, dist: 54 };
    const eye = MenuView.place(south, at, 0, open.top), low = trees.map((tree) => ({ ...tree, crownStart: 0.1 }));
    assert.equal(MenuView.openness(eye, south, []), 1);
    assert.ok(MenuView.openness(eye, south, low) < 0.8);
    const view = MenuView.choose(at, { ...open, trees: low });
    for (const swing of [-1, 0, 1]) {
        assert.ok(MenuView.openness(MenuView.place(view, at, swing, open.top), view, low) > 0.9);
    }
});
