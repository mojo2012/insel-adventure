"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const DrawOrder = require("../assets/js/draw-order.js");

const item = (name, band, material, z, renderOrder = 0) =>
    ({ name, groupOrder: 0, renderOrder, material: { id: material }, z, id: 0, object: { userData: { band } } });
const names = (items) => items.sort(DrawOrder.compare).map((i) => i.name).join(" ");

test("near before far, materials together within a distance", () => {
    assert.equal(names([item("farA", 2, 1, 9), item("nearB", 0, 2, 1), item("nearA2", 0, 1, 3), item("nearA", 0, 1, 2), item("farB", 2, 2, 8)]),
        "nearA nearA2 nearB farA farB");
});
test("crags come after the ground, the ground after what stands on it", () => {
    assert.equal(names([item("crag", 0, 1, 1, DrawOrder.CRAGS), item("ground", undefined, 2, 1, DrawOrder.GROUND), item("tree", 2, 3, 9)]), "tree ground crag");
});
test("distances are looked at again only after some steps, new things at once", () => {
    class V {
        constructor(x) {
            this.x = x;
        } distanceTo(o) {
            return Math.abs(this.x - o.x);
        } copy(o) {
            this.x = o.x;
        }
    }
    const thing = (x) => ({ userData: { box: { distanceToPoint: (eye) => Math.abs(eye.x - x) } } });
    let set = null;
    const order = new DrawOrder({ Vector3: V }, { setOpaqueSort: (f) => {
            set = f;
        } }), a = thing(13), b = thing(13), plain = { userData: {} };
    assert.equal(set, DrawOrder.compare);
    order.update([a, plain], new V(0));
    assert.deepEqual([a.userData.band, plain.userData.band], [1, undefined]);
    order.update([a, b], new V(2));
    assert.deepEqual([a.userData.band, b.userData.band], [1, 0]);
    order.update([a, b], new V(5));
    assert.equal(a.userData.band, 0);
});
