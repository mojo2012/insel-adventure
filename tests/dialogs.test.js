"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
const app = fs.readFileSync(__dirname + "/../assets/js/game-app.js", "utf8");

test("every close button sits in the head row, outside of what scrolls", () => {
  const closers = html.match(/<button[^>]*aria-label="[^"]*schließen"[^>]*>✕/g);
  assert.equal(closers.length, 4);
  closers.forEach((b) => assert.match(b, /class="dlgClose"/));
  assert.equal(html.match(/class="dlgHead"><h2[^>]*>[^<]*<\/h2>\s*<button class="dlgClose"/g).length, 4);
  assert.doesNotMatch(html.match(/\.dlgClose \{[^}]*\}/)[0], /absolute/);
});

test("whatever opens a dialog closes all others", () => {
  for (const name of ["inventory", "build", "storage", "choice", "map", "find", "restart"]) {
    assert.ok(app.includes('closeOtherDialogs("' + name + '")'), name);
    assert.match(app, new RegExp("\\n  " + name + ": \\{ shown:"));
  }
});
