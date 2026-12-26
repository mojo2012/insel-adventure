"use strict";
/*
 * Packs assets/models/*.glb into assets/models/models.js, which the page loads:
 *
 *   node tools/models/pack.js
 *
 * .githooks/pre-commit does it too. Run it after every change to a model.
 */
const fs = require("node:fs");
const path = require("node:path");

const DIR = path.join(__dirname, "..", "..", "assets", "models");

function packed() {
  const lines = fs.readdirSync(DIR).filter((file) => file.endsWith(".glb")).sort()
    .map((file) => `  ${JSON.stringify(path.basename(file, ".glb"))}: "${fs.readFileSync(path.join(DIR, file)).toString("base64")}"`);
  return `/* Written by tools/models/pack.js from the .glb files here - do not edit. */\n(window.InselAdventure = window.InselAdventure || {}).ModelData = {\n${lines.join(",\n")}\n};\n`;
}

module.exports = { packed, DIR };
if (require.main === module) {
  fs.writeFileSync(path.join(DIR, "models.js"), packed());
  console.log("assets/models/models.js", fs.statSync(path.join(DIR, "models.js")).size, "bytes");
}
