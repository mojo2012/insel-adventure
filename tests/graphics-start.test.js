"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
/** @type {any} */
const GraphicsStart = require(path.join(__dirname, "..", "assets", "js", "graphics-start.js"));

const MOST = { materials: 2, bytes: 100 };
/** Something to draw with so many bytes. @param {any} material @param {number} bytes */
function thing(material, bytes) {
    return { geometry: { attributes: { position: { array: new Uint8Array(bytes) } }, index: null }, material, layers: { mask: 1 } };
}

test("no portion has more new materials or bytes than allowed, and nothing is left out", () => {
    const wood = {}, stone = {}, leaf = {}, shared = thing(wood, 60), again = { ...thing(wood, 0), geometry: shared.geometry };
    const objects = [shared, again, thing(stone, 30), thing(leaf, 5), thing(leaf, 90), thing(leaf, 500)];
    const portions = GraphicsStart.portions(objects, MOST);
    assert.deepEqual(portions.flat(), objects);
    assert.deepEqual(portions.map((/** @type {any[]} */ one) => one.length), [3, 2, 1], "what is known costs nothing, what is too large comes alone");
    assert.deepEqual(GraphicsStart.portions([], MOST), []);
});

test("everything shows at the end as before, also when the card is taken away on the way", async () => {
    const objects = [thing({}, 90), thing({}, 90), thing({}, 90)], on = /** @type {Record<string, () => void>} */ ({});
    /** @type {any} */ (objects[1]).layers.mask = 2;
    let lost = false, told = 0;
    const gl = { isContextLost: () => lost, readPixels() {} };
    const renderer = { getContext: () => gl, domElement: { addEventListener: (/** @type {string} */ name, /** @type {() => void} */ done) => {
        on[name] = done;
    } } };
    const start = new GraphicsStart(renderer, { traverseVisible: (/** @type {any} */ visit) => objects.forEach(visit) }, MOST);
    start.watch(() => told++, () => told++);
    const masks = () => objects.map((object) => object.layers.mask);
    /* Draws pictures until it is through. */
    const play = async (/** @type {(picture: number) => void} */ each) => {
        let over = false;
        const /** @type {string[]} */ seen = [], run = start.run(async () => {}).then(() => {
            over = true;
        });
        for (let picture = 0; !over; picture++) {
            await new Promise((resolve) => setTimeout(resolve));
            if (start.waiting) {
                seen.push(masks().join(""));
                each(picture);
                start.drawn();
            }
        }
        await run;
        return seen;
    };
    assert.deepEqual(await play(() => {}), ["100", "020", "001"]);
    assert.deepEqual(masks(), [1, 2, 1]);
    const cut = await play(() => {
        lost = true;
        on.webglcontextlost?.();
    });
    assert.deepEqual([cut.length, masks(), told, start.running], [1, [1, 2, 1], 1, false]);
});
