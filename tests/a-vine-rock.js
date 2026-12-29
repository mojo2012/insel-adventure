"use strict";
const path = require("node:path");
const { GlbFile } = require("../tools/models/glb-file.js");

/**
 * One of the tall rocks of the island as the game measures it, its wall stretched to a height.
 * @param {any} VineRocks vine-rocks.js @param {any} place see TowerRock @param {number} high
 */
function aVineRock(VineRocks, place, high) {
    const file = GlbFile.open(path.join(__dirname, "../assets/models/nature/vine-rock-3.glb")), { json } = file;
    const node = json.nodes.find((/** @type {any} */ o) => o.name === "rock"), mesh = json.meshes[node.mesh], shape = mesh.primitives[0];
    const at = file.read(shape.attributes.POSITION), paint = file.read(shape.attributes.COLOR_0), top = (node.extras || mesh.extras).top;
    const corners = /** @type {number[]} */ ([]), colours = /** @type {number[]} */ ([]);
    for (const i of file.corners(shape)) {
        const [x = 0, y = 0, z = 0] = at[i] || [];
        corners.push(x, y * high / top, z);
        colours.push(...(paint[i] || []).slice(0, 3));
    }
    return new VineRocks.TowerRock({ r: 5.25, room: 5.3, ...place }, high, corners, colours);
}
module.exports = { aVineRock };
