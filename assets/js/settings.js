/**
 * Insel Adventure - player settings: graphics quality, key bindings and
 * the debug mode that unlocks the test teleports on the map.
 *
 * Pure rules, free of DOM and storage: game-app.js loads and persists the
 * plain object this module normalises. Bindings use KeyboardEvent.code
 * values, so they follow the physical key position on any layout.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /* Every rebindable action, in the order the settings list shows them.
     Arrow keys always move as well, and the number keys always pick
     tools, so neither is offered here. */
  var ACTIONS = [
    { id: "forward", label: "Vorwärts gehen", group: "Bewegen", code: "KeyW" },
    { id: "back", label: "Rückwärts gehen", group: "Bewegen", code: "KeyS" },
    { id: "left", label: "Links gehen", group: "Bewegen", code: "KeyA" },
    { id: "right", label: "Rechts gehen", group: "Bewegen", code: "KeyD" },
    { id: "jump", label: "Springen / auftauchen", group: "Bewegen", code: "Space" },
    { id: "sprint", label: "Rennen", group: "Bewegen", code: "ShiftLeft" },
    { id: "crouch", label: "Ducken / tauchen", group: "Bewegen", code: "KeyC" },
    { id: "prone", label: "Hinlegen / kriechen", group: "Bewegen", code: "KeyH" },
    { id: "view", label: "Sicht durch die Augen / von hinten", group: "Bewegen", code: "KeyV" },
    { id: "interact", label: "Aktion (sammeln, bauen, schlafen …)", group: "Aktionen", code: "KeyE" },
    { id: "choice", label: "Auswahlmenü", group: "Aktionen", code: "KeyG" },
    { id: "eat", label: "Essen", group: "Aktionen", code: "KeyF" },
    { id: "drink", label: "Trinken / Gefäß füllen / Bauteil drehen", group: "Aktionen", code: "KeyR" },
    { id: "torch", label: "Fackel anzünden / löschen", group: "Aktionen", code: "KeyT" },
    { id: "rest", label: "Hinsetzen / aufstehen", group: "Aktionen", code: "KeyX" },
    { id: "toolCycle", label: "Werkzeug wechseln", group: "Aktionen", code: "KeyQ" },
    { id: "build", label: "Bauen & Herstellen", group: "Menüs", code: "KeyB" },
    { id: "inventory", label: "Inventar", group: "Menüs", code: "KeyI" },
    { id: "logbook", label: "Logbuch", group: "Menüs", code: "KeyL" },
    { id: "map", label: "Inselkarte", group: "Menüs", code: "KeyM" }
  ];

  var KEY = "insel-adventure-settings-v1";
  var QUALITIES = ["auto", "low", "medium", "high"];

  /* Keys the game or the browser already owns: Esc closes dialogs, Enter
     starts and confirms, digits pick tools and build entries, and the
     modifier keys on the right of the keyboard would strand the player. */
  function reserved(code) {
    return !code || typeof code !== "string" ||
      ["Escape", "Enter", "NumpadEnter", "Tab", "CapsLock", "ContextMenu",
        "AltLeft", "AltRight", "MetaLeft", "MetaRight", "OSLeft", "OSRight"]
        .indexOf(code) >= 0 ||
      /^Digit[0-9]$/.test(code) || /^F[0-9]{1,2}$/.test(code);
  }

  function defaults() {
    var out = {};
    ACTIONS.forEach(function (action) { out[action.id] = action.code; });
    return out;
  }

  function actionById(id) {
    for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === id) return ACTIONS[i];
    return null;
  }

  /**
   * A stored settings object made safe: unknown quality becomes "auto",
   * unknown, reserved or doubly used keys fall back to the default of
   * their action (or stay unbound when even that is taken), so the game
   * always starts with a usable, conflict-free layout.
   */
  function normalize(raw) {
    var source = raw && typeof raw === "object" ? raw : {};
    var stored = source.bindings && typeof source.bindings === "object" ? source.bindings : {};
    var bindings = {}, used = {};
    /* V was for lying down before there was a key for the view. */
    if (stored.prone === "KeyV" && !stored.view) stored = Object.assign({}, stored, { prone: "KeyH" });
    ACTIONS.forEach(function (action) {
      var code = stored[action.id];
      if (reserved(code) || used[code]) code = action.code;
      if (used[code]) code = null;
      bindings[action.id] = code;
      if (code) used[code] = action.id;
    });
    return {
      quality: QUALITIES.indexOf(source.quality) >= 0 ? source.quality : "auto",
      renderer: source.renderer === "webgpu" ? "webgpu" : "webgl",
      /* Only an explicit true turns the test teleports on. */
      debug: source.debug === true,
      bindings: bindings
    };
  }

  /** What this browser remembers; a restart of the game never loses it. */
  function load() {
    try { return normalize(JSON.parse(global.localStorage.getItem(KEY) || "null")); }
    catch (e) { return normalize(null); }
  }
  /** False when the browser remembers nothing (private mode, storage full). */
  function store(settings) {
    try { global.localStorage.setItem(KEY, JSON.stringify(settings)); return true; }
    catch (e) { return false; }
  }

  /**
   * Bind `code` to `id`. When another action already owns the key, the
   * two actions swap keys, so nothing ever ends up unbound by accident.
   * Returns { bindings, swappedWith } or { error } for a reserved key.
   */
  function assign(bindings, id, code) {
    if (!actionById(id)) return { error: "unknown" };
    if (reserved(code)) return { error: "reserved" };
    var next = {}, swappedWith = null;
    ACTIONS.forEach(function (action) { next[action.id] = bindings[action.id] || null; });
    ACTIONS.forEach(function (action) {
      if (action.id !== id && next[action.id] === code) swappedWith = action.id;
    });
    if (swappedWith) next[swappedWith] = next[id];
    next[id] = code;
    return { bindings: next, swappedWith: swappedWith };
  }

  /* Short German label for a key code, for buttons and the help. */
  function label(code) {
    if (!code) return "—";
    var names = {
      Space: "Leertaste", ShiftLeft: "Shift links", ShiftRight: "Shift rechts",
      ControlLeft: "Strg links", ControlRight: "Strg rechts",
      ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
      Backspace: "Rücktaste", Delete: "Entf", Insert: "Einfg",
      Home: "Pos 1", End: "Ende", PageUp: "Bild ↑", PageDown: "Bild ↓",
      Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]",
      Semicolon: ";", Quote: "'", Backquote: "`", Backslash: "\\",
      Comma: ",", Period: ".", Slash: "/", IntlBackslash: "<"
    };
    if (names[code]) return names[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^Numpad[0-9]$/.test(code)) return "Num " + code.slice(6);
    return code;
  }

  InselAdventure.GameSettings = {
    ACTIONS: ACTIONS,
    QUALITIES: QUALITIES,
    defaults: defaults,
    normalize: normalize,
    load: load,
    store: store,
    assign: assign,
    reserved: reserved,
    label: label,
    actionById: actionById
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { GameSettings: InselAdventure.GameSettings };
  }
})(typeof window !== "undefined" ? window : globalThis);
