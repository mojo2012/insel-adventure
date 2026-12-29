"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

/** @param {string} file @returns {any} */
const game = (file) => require(path.join(__dirname, "..", "assets", "js", file));
game("core.js");
game("building-grid.js");
const { fit } = game("building-models.js");

/** A square in the x-y plane from -1 to 1, seen from +z. */
const square = () => ({ wood: {
    pos: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], nor: Array.from({ length: 18 }, (_, i) => i % 3 === 2 ? 1 : 0),
    uv: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], col: new Array(18).fill(0.5)
} });
/** Area of all triangles as seen from +z, negative if they face away. @param {{ pos: number[] }} shape */
function area({ pos }) {
    let sum = 0;
    for (let i = 0; i < pos.length; i += 9) {
        const [ax = 0, ay = 0, , bx = 0, by = 0, , cx = 0, cy = 0] = pos.slice(i, i + 9);
        sum += ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    }
    return sum;
}
const near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 1e-9, a + " is not " + b);

test("a piece is cut off along planes and keeps its texture in place", () => {
    const { wood } = fit(square(), { cuts: [[1, 0, 0, 0.5]] });
    near(area(wood), 3);
    assert.ok(wood.pos.every((/** @type {number} */ v, /** @type {number} */ i) => i % 3 || v <= 0.5 + 1e-9));
    for (let i = 0; i < wood.pos.length / 3; i++) {
        near(wood.uv[i * 2], (wood.pos[i * 3] + 1) / 2);
    }
    assert.equal(wood.nor.length, wood.pos.length);
    assert.equal(wood.col.length, wood.pos.length);
    near(area(fit(square(), { cuts: [[-1, 1, 0, 0]] }).wood), 2);
    assert.deepEqual(fit(square(), { cuts: [[1, 0, 0, -2]] }), {}, "nothing is left");
});

test("a mirrored piece still faces the same way", () => {
    const { wood } = fit(square(), { mirror: true, cuts: [[1, 0, 0, 0]] });
    near(area(wood), 2);
    near(wood.uv[wood.pos.findIndex((/** @type {number} */ v, /** @type {number} */ i) => i % 3 === 0 && Math.abs(v + 1) < 1e-9) / 3 * 2], 1);
});

test("a tilted piece rises along z and its light turns with it", () => {
    const { wood } = fit({ wood: { pos: [0, 0, 0, 1, 0, 0, 0, 0, -1], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0], uv: new Array(6).fill(0), col: new Array(9).fill(1) } }, { tilt: 1, up: 2, along: 3 });
    assert.deepEqual(wood.pos, [0, 2, 3, 1, 2, 3, 0, 1, 2]);
    near(wood.nor[1], Math.SQRT1_2);
    near(wood.nor[2], -Math.SQRT1_2);
});
