"use strict";
/* Reads a scene without Three.js: where its finds lie, in the frame of the place. */
const fs = require("node:fs");
const path = require("node:path");

function finds(name) {
    const bytes = fs.readFileSync(path.join(__dirname, "..", "assets", "scenes", name + ".glb"));
    const { nodes, scenes } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    /* Finds are right below the root, so that nothing above turns them. */
    return Object.fromEntries(scenes[0].nodes.flatMap((i) => nodes[i].children).map((i) => nodes[i]).filter((n) => n.extras?.find).map((n) => [n.extras.find, n.translation || [0, 0, 0]]));
}
module.exports = { finds };
