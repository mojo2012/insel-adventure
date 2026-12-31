"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { html } = require("./page-source.js");
const app = require("./app-source.js").appSource;

test("every close button sits in the head row, outside of what scrolls", () => {
    const closers = html.match(/<button class="dlgClose"[^>]*aria-label="[^"]*schließen"[^>]*>✕/g);
    assert.equal(closers.length, 7);
    assert.equal(html.match(/class="dlgHead"><h2[^>]*>[^<]*<\/h2>(?:\s*<div [^>]*class="tabs"[^>]*>(?:\s*<button[^>]*>[^<]*<\/button>)*\s*<\/div>)?\s*<button class="dlgClose"/g).length, 7);
    const css = fs.readFileSync(require("node:path").join(__dirname, "../assets/css/case.css"), "utf8");
    assert.match(css, /\.dlgHead \{ flex: 0 0 auto/);
});

test("whatever opens a dialog closes all others", () => {
    for (const name of ["inventory", "build", "storage", "choice", "map", "find", "logbook", "help", "settings", "restart"]) {
        assert.ok(app.includes('closeOtherDialogs("' + name + '")'), name);
        assert.match(app, new RegExp("\\n    " + name + ": \\{ shown:"));
    }
});

test("the one leather dialog has a page for everything, in one place", () => {
    for (const file of ["texts.js", "data/display.js", "tool-icons.js", "dialog-case.js"]) {
        require("../assets/js/" + file);
    }
    const IA = /** @type {any} */ (globalThis).InselAdventure, { pageAfter } = IA.DialogCase, { pages } = IA.GameData.display;
    for (const page of pages) {
        assert.ok(IA.LeatherIcons[page.icon], page.icon + " is drawn");
        assert.match(app, new RegExp("\\n    " + page.dialog + ": \\{ shown:"));
    }
    for (const id of ["invPanel", "buildPanel", "logPanel", "storagePanel", "settingsPanel", "helpPanel"]) {
        assert.match(html, new RegExp('id="' + id + '" class="dlg wide"'), id);
    }
    /* The shoulders of the gamepad turn round in a circle. */
    const list = ["inventory", "build", "map"];
    assert.equal(pageAfter(list, "map", 1), "inventory");
    assert.equal(pageAfter(list, "inventory", -1), "map");
    assert.equal(pageAfter(list, "storage", 1), "inventory", "from a page that is not in the list to its start");
});

test("start screen stays slim and the ? help carries the controls", () => {
    const menu = html.slice(html.indexOf('id="menuOverlay"'), html.indexOf('id="helpOverlay"'));
    assert.doesNotMatch(menu, /class="controls"/);
    assert.doesNotMatch(menu, /Dein Boot ist kaputt/);
    for (const keep of ["btnStart", "btnNews", "newsPanel", "newsList", "saveNews", "saveRow", "saveInfo", "btnResetSave", "saveHint"]) {
        assert.ok(menu.includes('id="' + keep + '"'), keep);
    }
    assert.match(html, /<nav id="topBar"[^>]*>[\s\S]*?id="btnSettings"/);
    /* The gear is for fingers; with a keyboard Esc opens the settings, once nothing else is open. */
    assert.match(html, /#topBar \{[^}]*display: none;[^}]*\}\s*@media \(pointer: coarse\) \{\s*#topBar \{ display: flex; \}/);
    assert.ok(!html.includes('id="btnHelp"'));
    assert.match(app, /function stepBack\(\) \{[\s\S]*?toggleBuild\(false\);[\s\S]*?toggleMap\(false\);[\s\S]*?stopPlacing\(\);[\s\S]*?toggleSettings\(true\);/);
    assert.ok(html.includes('id="settingsOverlay"'));
    assert.ok(html.slice(html.indexOf('id="settingsOverlay"')).includes('id="btnRestart"'));
    const help = html.slice(html.indexOf('id="helpOverlay"'), html.indexOf('id="endOverlay"'));
    for (const key of ["W A S D", "E", "G", "F", "R", "T", "X", "C", "I", "B", "L", "M", "Q", "Esc", "Joystick", "Wischen"]) {
        assert.ok(help.includes('>' + key + "</span>"), key);
    }
    assert.match(help, /class="dlgHead"><h2>Hilfe und Steuerung<\/h2>\s*<button class="dlgClose" id="btnHelpClose"/);
    assert.ok(app.includes('closeOtherDialogs("help")'));
    assert.match(app, /\n    help: \{ shown:/);
    assert.match(app, /if \(helpOpen\) \{[\s\S]*?keys\[e\.code\] = false;[\s\S]*?toggleHelp\(false\)/);
    assert.match(app, /e\.key === "\?"\) \{\s*toggleHelp\(true\)/);
});

test("restart always opens its confirmation, on the start screen and in game", () => {
    // Every entry point is wired to the same dialog.
    assert.ok(app.search(/\$\("btnRestart"\)\.addEventListener\("click", function \(\) \{\s*openRestartDialog\(\);/) > 0);
    assert.ok(app.includes('$("btnResetSave").addEventListener("click", openRestartDialog);'));
    assert.match(app, /\$\("btnAgain"\)\.addEventListener\("click", function \(\) \{\s*openRestartDialog\(\);/);
    assert.ok(app.includes('$("btnRestartCancel").addEventListener("click", closeRestartDialog);'));
    assert.ok(app.includes('$("btnRestartConfirm").addEventListener("click", confirmRestart);'));
    // The dialog is shown before anything else can fail.
    const open = app.slice(app.indexOf("function openRestartDialog()"),
        app.indexOf("function closeRestartDialog()"));
    assert.ok(open.indexOf('classList.add("open")') <
    open.indexOf('closeOtherDialogs("restart")'));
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
    assert.match(app, /if \(!S \|\| S\.mode === "menu" \|\| leavingPage\) \{\s*return false;/);
});
