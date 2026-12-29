"use strict";
/* index.html as the player gets it: with the German texts of lang/de.js in place,
   the way fillPage() of texts.js puts them there. */
const fs = require("node:fs");
const path = require("node:path");
const { phrase } = require("../assets/js/texts.js");

exports.html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8")
    .replace(/ data-text-(title|placeholder|label)="([^"]+)"/g, (_all, name, key) => ` ${name === "label" ? "aria-label" : name}="${phrase(key)}"`)
    .replace(/ data-text="([^"]+)">/g, (_all, key) => ">" + phrase(key).replace(/\[([^\]|]+)(?:\|(\w+))?\]/g,
        (_cap, label, binding) => `<span class="key"${binding ? ` data-bind="${binding}"` : ""}>${label}</span>`));
