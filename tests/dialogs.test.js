"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
const app = fs.readFileSync(__dirname + "/../assets/js/game-app.js", "utf8");

test("every close button sits in the head row, outside of what scrolls", () => {
  const closers = html.match(/<button class="dlgClose"[^>]*aria-label="[^"]*schließen"[^>]*>✕/g);
  assert.equal(closers.length, 6);
  assert.equal(html.match(/class="dlgHead"><h2[^>]*>[^<]*<\/h2>\s*<button class="dlgClose"/g).length, 6);
  assert.doesNotMatch(html.match(/\.dlgClose \{[^}]*\}/)[0], /absolute/);
});

test("whatever opens a dialog closes all others", () => {
  for (const name of ["inventory", "build", "storage", "choice", "map", "find", "logbook", "help", "restart"]) {
    assert.ok(app.includes('closeOtherDialogs("' + name + '")'), name);
    assert.match(app, new RegExp("\\n  " + name + ": \\{ shown:"));
  }
});

test("start screen stays slim and the ? help carries the controls", () => {
  const menu = html.slice(html.indexOf('id="menuOverlay"'), html.indexOf('id="helpOverlay"'));
  assert.doesNotMatch(menu, /class="controls"/);
  assert.doesNotMatch(menu, /Dein Boot ist kaputt/);
  for (const keep of ["btnStart", "islandSizeSelect", "saveRow", "saveInfo", "btnResetSave", "saveHint"]) {
    assert.ok(menu.includes('id="' + keep + '"'), keep);
  }
  assert.match(html, /<nav id="topBar"[^>]*>[\s\S]*?id="btnHelp"[^>]*>\?<\/button>[\s\S]*?id="btnRestart"/);
  const help = html.slice(html.indexOf('id="helpOverlay"'), html.indexOf('id="endOverlay"'));
  for (const key of ["W A S D", "E", "G", "F", "R", "T", "X", "C", "I", "B", "L", "M", "Q", "Esc", "Joystick", "Wischen"]) {
    assert.ok(help.includes('<span class="key">' + key + "</span>"), key);
  }
  assert.match(help, /class="dlgHead"><h2>Hilfe und Steuerung<\/h2>\s*<button class="dlgClose" id="btnHelpClose"/);
  assert.ok(app.includes('closeOtherDialogs("help")'));
  assert.match(app, /\n  help: \{ shown:/);
  assert.match(app, /if \(helpOpen\) \{[\s\S]*?keys\[e\.code\] = false;[\s\S]*?toggleHelp\(false\)/);
  assert.match(app, /e\.key === "\?"\) \{ toggleHelp\(true\)/);
});
