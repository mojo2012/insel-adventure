"use strict";
/*
 * Packs assets/models/*.glb into assets/models/models.js and assets/scenes/*.glb into
 * assets/scenes/scenes.js, which the page loads:
 *
 *   node tools/models/pack.js
 *
 * The packed files are smaller and a little coarser (far below what one sees); the
 * .glb files stay as they are. .githooks/pre-commit does it too. Run it after every change to a model or a scene.
 */
const fs = require("node:fs");
const path = require("node:path");
const { pack } = require("../../assets/js/model-packing.js");

const ASSETS = path.join(__dirname, "..", "..", "assets");
const MODELS = { dir: path.join(ASSETS, "models"), file: "models.js", name: "ModelData" };
const SCENES = { dir: path.join(ASSETS, "scenes"), file: "scenes.js", name: "SceneData" };

/** The .glb files of a folder as { name: packed }, see assets/js/model-packing.js. */
function read(set) {
  return Object.fromEntries(fs.readdirSync(set.dir).filter((file) => file.endsWith(".glb")).sort()
    .map((file) => [path.basename(file, ".glb"), pack(fs.readFileSync(path.join(set.dir, file)))]));
}
function packed(set) {
  const lines = Object.entries(read(set)).map(([name, text]) => `  ${JSON.stringify(name)}: ${JSON.stringify(text)}`);
  return `/* Written by tools/models/pack.js from the .glb files here - do not edit. */\n(window.InselAdventure = window.InselAdventure || {}).${set.name} = {\n${lines.join(",\n")}\n};\n`;
}

module.exports = { read, packed, MODELS, SCENES };
if (require.main === module) {
  for (const set of [MODELS, SCENES]) {
    const file = path.join(set.dir, set.file);
    fs.writeFileSync(file, packed(set));
    console.log(path.relative(path.dirname(ASSETS), file), fs.statSync(file).size, "bytes");
  }
}
