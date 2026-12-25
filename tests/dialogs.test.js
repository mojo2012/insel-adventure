"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
const app = fs.readFileSync(__dirname + "/../assets/js/game-app.js", "utf8");

test("every close button sits in the head row, outside of what scrolls", () => {
  const closers = html.match(/<button class="dlgClose"[^>]*aria-label="[^"]*schließen"[^>]*>✕/g);
  assert.equal(closers.length, 7);
  assert.equal(html.match(/class="dlgHead"><h2[^>]*>[^<]*<\/h2>\s*<button class="dlgClose"/g).length, 7);
  assert.doesNotMatch(html.match(/\.dlgClose \{[^}]*\}/)[0], /absolute/);
});

test("whatever opens a dialog closes all others", () => {
  for (const name of ["inventory", "build", "storage", "choice", "map", "find", "logbook", "help", "settings", "restart"]) {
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
  assert.match(html, /<nav id="topBar"[^>]*>[\s\S]*?id="btnSettings"[\s\S]*?id="btnHelp"[^>]*>\?<\/button>/);
  assert.ok(html.includes('id="settingsOverlay"'));
  assert.ok(html.slice(html.indexOf('id="settingsOverlay"')).includes('id="btnRestart"'));
  const help = html.slice(html.indexOf('id="helpOverlay"'), html.indexOf('id="endOverlay"'));
  for (const key of ["W A S D", "E", "G", "F", "R", "T", "X", "C", "I", "B", "L", "M", "Q", "Esc", "Joystick", "Wischen"]) {
    assert.ok(help.includes('>' + key + "</span>"), key);
  }
  assert.match(help, /class="dlgHead"><h2>Hilfe und Steuerung<\/h2>\s*<button class="dlgClose" id="btnHelpClose"/);
  assert.ok(app.includes('closeOtherDialogs("help")'));
  assert.match(app, /\n  help: \{ shown:/);
  assert.match(app, /if \(helpOpen\) \{[\s\S]*?keys\[e\.code\] = false;[\s\S]*?toggleHelp\(false\)/);
  assert.match(app, /e\.key === "\?"\) \{ toggleHelp\(true\)/);
});

test("restart always opens its confirmation, on the start screen and in game", () => {
  // Every entry point is wired to the same dialog.
  assert.ok(app.includes(
    '$("btnRestart").addEventListener("click", function () { openRestartDialog();'));
  assert.ok(app.includes('$("btnResetSave").addEventListener("click", openRestartDialog);'));
  assert.match(app, /\$\("btnAgain"\)\.addEventListener\("click", function \(\) \{\s*openRestartDialog\(\);/);
  assert.ok(app.includes('$("btnRestartCancel").addEventListener("click", closeRestartDialog);'));
  assert.ok(app.includes('$("btnRestartConfirm").addEventListener("click", confirmRestart);'));
  // The dialog is shown before anything else can fail, and it carries
  // the island-size choice.
  const open = app.slice(app.indexOf("function openRestartDialog()"),
    app.indexOf("function closeRestartDialog()"));
  assert.ok(open.indexOf('classList.add("open")') <
    open.indexOf('closeOtherDialogs("restart")'));
  assert.ok(open.includes("restartIslandSizeSelect"));
  assert.ok(html.includes('id="restartIslandSizeSelect"'));
  // Modal above the top menubar, so no click is stolen from behind.
  assert.match(html, /#restartOverlay \{ z-index: 70; \}/);
  assert.match(html, /#topBar \{\s*position: fixed; z-index: 60;/);
  // Cancelling only closes; confirming clears the save before the
  // fresh game is saved, and a size change blocks the unload autosave.
  const close = app.slice(app.indexOf("function closeRestartDialog()"),
    app.indexOf("function confirmRestart()"));
  assert.doesNotMatch(close, /clearSave|resetGame|saveGame/);
  const confirm = app.slice(app.indexOf("function confirmRestart()"),
    app.indexOf('$("btnRestart").addEventListener'));
  assert.ok(confirm.indexOf("clearSave();") < confirm.indexOf("resetGame();"));
  assert.ok(confirm.indexOf("resetGame();") < confirm.indexOf('saveGame("action");'));
  assert.ok(app.includes("leavingPage = true;"));
  assert.match(app, /if \(!S \|\| S\.mode === "menu" \|\| leavingPage\) return false;/);
});
