"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const MenuView = require("../assets/js/menu-view.js");
const open = { top: () => 0, free: () => true, crowded: () => false };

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
    assert.ok(MenuView.choose(at, { top: () => 0, free: () => false, crowded: () => true }));
    assert.ok(MenuView.choose(at, { ...open, free: (_a, b) => b.x > 20 }).x > 0.5, "goes where no rock is in the way");
});
