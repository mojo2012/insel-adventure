"use strict";
/* The source of the game around the domain modules: game-app.js and the parts
   split off from it. The names under which these parts know each other
   (saving.saveGame, game.toast, InselAdventure.X) and their indentation are
   left out, so a test does not depend on which file something lives in. */
const fs = require("node:fs");
const path = require("node:path");
const { phrase } = require("../assets/js/texts.js");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

const app = read("assets/js/game-app.js");
const all = [...read("index.html").matchAll(/src="(assets\/js\/[\w-]+\.js)"/g)].map((m) => m[1]);
/* In index.html everything from workshops.js on belongs to the game itself. */
const files = all.slice(all.indexOf("assets/js/workshops.js"));
const split = files.map((file) => (read(file).match(/InselAdventure\.(\w+) = \{ create: create \}/) || [])[1]).filter((name) => name && name !== "Workshops");
const parts = split.map((name) => app.match(new RegExp(`^var (\\w+) = IA\\.${name}\\.create\\(`, "m"))[1]);

const plain = (source) => source.replace(new RegExp(`(?<![\\w$."])(?:game\\.)?(?:${parts.join("|")})\\.(?=\\w)`, "g"), "")
  .replace(/(?<![\w$."])game\.(?=\w)/g, "").replace(/\bInselAdventure\.(?=[A-Z])/g, "IA.");

/* Texts are in lang/; the tests see the German one in place of phrase("key"). */
const spoken = (source) => source.replace(/(?<![\w.])phrase\("([\w.]+)"\)/g, (_all, key) => JSON.stringify(phrase(key)))
  .replace(/(?<![\w.])phrase\("([\w.]+)", /g, (_all, key) => "phrase(" + JSON.stringify(phrase(key)) + ", ");
exports.files = files;
exports.appSource = spoken(files.map((file) => file.endsWith("game-app.js") ? plain(app)
  : plain(read(file)).replace(/^ {4}/gm, "")).join("\n"));
exports.spoken = spoken;
