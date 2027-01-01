"use strict";
/*
 * Packs every .glb file below assets/models into assets/models/models.js and assets/scenes/*.glb into
 * assets/scenes/scenes.js, which the page loads:
 *
 *   node tools/models/pack.js
 *
 * Phones load models-light.js and scenes-light.js instead (light.js).
 *
 * The packed files are smaller and a little coarser (far below what one sees); the
 * .glb files stay as they are. .githooks/pre-commit does it too. Run it after every change to a model or a scene.
 */
const fs = require("node:fs");
const path = require("node:path");
const { pack } = require("../../assets/js/model-packing.js");
const { light } = require("./light.js");

const ASSETS = path.join(__dirname, "..", "..", "assets");
const MODELS = { dir: path.join(ASSETS, "models"), file: "models.js", light: "models-light.js", name: "ModelData" };
const SCENES = { dir: path.join(ASSETS, "scenes"), file: "scenes.js", light: "scenes-light.js", name: "SceneData" };

/** Names of the .glb files of a folder and those in it: "bed", "tools/axe"; not the drafts. */
function names(set) {
    return fs.readdirSync(set.dir, { recursive: true }).map((file) => file.split(path.sep).join("/"))
        .filter((file) => file.endsWith(".glb") && !file.startsWith("drafts/")).map((file) => file.slice(0, -4)).sort();
}
/** { name: packed }, see assets/js/model-packing.js. change: what becomes of every file first. @param {typeof MODELS} set @param {(file: Buffer, name: string) => Buffer} [change] */
function read(set, change = (file) => file) {
    return Object.fromEntries(names(set).map((name) => [name, pack(change(fs.readFileSync(path.join(set.dir, name + ".glb")), name))]));
}
/** For phones. Tools are held right before the camera, they stay as they are. @param {Buffer} file @param {string} name */
function forPhones(file, name) {
    return name.startsWith("tools/") ? file : light(file);
}
/** @param {typeof MODELS} set @param {(file: Buffer, name: string) => Buffer} [change] */
function packed(set, change) {
    const lines = Object.entries(read(set, change)).map(([name, text]) => `  ${JSON.stringify(name)}: ${JSON.stringify(text)}`);
    return `/* Written by tools/models/pack.js from the .glb files here - do not edit. */\n(window.InselAdventure = window.InselAdventure || {}).${set.name} = {\n${lines.join(",\n")}\n};\n`;
}

module.exports = { names, read, packed, forPhones, MODELS, SCENES };
if (require.main === module) {
    for (const set of [MODELS, SCENES]) {
        for (const [name, change] of /** @type {[string, typeof forPhones | undefined][]} */ ([[set.file, undefined], [set.light, forPhones]])) {
            const file = path.join(set.dir, name);
            fs.writeFileSync(file, packed(set, change));
            console.log(path.relative(path.dirname(ASSETS), file), fs.statSync(file).size, "bytes");
        }
    }
}
