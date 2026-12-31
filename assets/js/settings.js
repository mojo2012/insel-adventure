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

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    /* Every rebindable action, in the order the settings list shows them.
       Arrow keys always move as well, and the number keys always pick
       tools, so neither is offered here. */
    const ACTIONS = [
        { id: "forward", label: phrase("settings.walkForward"), group: phrase("settings.movement"), code: "KeyW" },
        { id: "back", label: phrase("settings.walkBackward"), group: phrase("settings.movement"), code: "KeyS" },
        { id: "left", label: phrase("settings.walkLeft"), group: phrase("settings.movement"), code: "KeyA" },
        { id: "right", label: phrase("settings.walkRight"), group: phrase("settings.movement"), code: "KeyD" },
        { id: "jump", label: phrase("settings.jumpSurface"), group: phrase("settings.movement"), code: "Space" },
        { id: "sprint", label: phrase("settings.run"), group: phrase("settings.movement"), code: "ShiftLeft" },
        { id: "crouch", label: phrase("settings.crouchDive"), group: phrase("settings.movement"), code: "KeyC" },
        { id: "prone", label: phrase("settings.lieDownCrawl"), group: phrase("settings.movement"), code: "KeyH" },
        { id: "view", label: phrase("settings.firstPersonThirdPerson"), group: phrase("settings.movement"), code: "KeyV" },
        { id: "interact", label: phrase("settings.actionGatherBuildSleep"), group: phrase("settings.actions"), code: "KeyE" },
        /* Collecting is its own button, apart from interacting. F used to be
           eating; that binding is gone, eating happens in the inventory (and
           with the touch and gamepad buttons), so a stored eat key is simply
           ignored and F falls to collecting unless another action took it. */
        { id: "collect", label: phrase("settings.collect"), group: phrase("settings.actions"), code: "KeyF" },
        { id: "choice", label: phrase("settings.optionsMenu"), group: phrase("settings.actions"), code: "KeyG" },
        { id: "drink", label: phrase("settings.drinkFillVesselRotate"), group: phrase("settings.actions"), code: "KeyR" },
        { id: "torch", label: phrase("settings.lightPutOutTorch"), group: phrase("settings.actions"), code: "KeyT" },
        { id: "rest", label: phrase("settings.sitDownStandUp"), group: phrase("settings.actions"), code: "KeyX" },
        { id: "toolCycle", label: phrase("settings.switchTool"), group: phrase("settings.actions"), code: "KeyQ" },
        { id: "build", label: phrase("settings.buildCraft"), group: phrase("settings.menus"), code: "KeyB" },
        { id: "inventory", label: phrase("settings.inventory"), group: phrase("settings.menus"), code: "KeyI" },
        { id: "logbook", label: phrase("settings.logbook"), group: phrase("settings.menus"), code: "KeyL" },
        { id: "map", label: phrase("settings.islandMap"), group: phrase("settings.menus"), code: "KeyM" }
    ];

    const KEY = "insel-adventure-settings-v1";
    const MOUSE_SPEED = { least: 0.1, usual: 1, most: 2 };   // the slider in index.html goes as far
    const QUALITIES = ["auto", "low", "medium", "high"];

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
        const out = {};
        ACTIONS.forEach(function (action) {
            out[action.id] = action.code;
        });
        return out;
    }

    function actionById(id) {
        for (let i = 0; i < ACTIONS.length; i++) {
            if (ACTIONS[i].id === id) {
                return ACTIONS[i];
            }
        }
        return null;
    }

    /**
     * A stored settings object made safe: unknown quality becomes "auto",
     * unknown, reserved or doubly used keys fall back to the default of
     * their action (or stay unbound when even that is taken), so the game
     * always starts with a usable, conflict-free layout.
     */
    function strength(/** @type {any} */ value) {
        if (value === false) {
            return 0;
        }
        const n = typeof value === "number" && isFinite(value) ? value : 0.5;   // 50 % is the strength the effects were tuned at
        return Math.max(0, Math.min(1.5, n));
    }
    /** How far the mouse turns the view, against the usual. @param {any} value */
    function mouseSpeed(value) {
        return typeof value === "number" && isFinite(value) ? Math.max(MOUSE_SPEED.least, Math.min(MOUSE_SPEED.most, value)) : MOUSE_SPEED.usual;
    }
    function normalize(raw) {
        const source = raw && typeof raw === "object" ? raw : {};
        let stored = source.bindings && typeof source.bindings === "object" ? source.bindings : {};
        const bindings = {}, used = {};
        /* V was for lying down before there was a key for the view. */
        if (stored.prone === "KeyV" && !stored.view) {
            stored = Object.assign({}, stored, { prone: "KeyH" });
        }
        ACTIONS.forEach(function (action) {
            let code = stored[action.id];
            if (reserved(code) || used[code]) {
                code = action.code;
            }
            if (used[code]) {
                code = null;
            }
            bindings[action.id] = code;
            if (code) {
                used[code] = action.id;
            }
        });
        return {
            quality: QUALITIES.indexOf(source.quality) >= 0 ? source.quality : "auto",
            renderer: source.renderer === "webgpu" ? "webgpu" : "webgl",
            /* null: the language of the browser (texts.js). */
            language: InselAdventure.Texts.NAMES[source.language] ? source.language : null,
            /* Only an explicit true turns the test teleports on. */
            debug: source.debug === true,
            /* The softened far distance; only an explicit false turns it off. */
            softDistance: source.softDistance !== false,
            /* The richer ground detail; only an explicit false turns it off. */
            /* Effect strengths 0..1.5 (a slider in the settings); the old
               on/off values still read: false is 0, true or missing is 1. */
            groundDetail: strength(source.groundDetail),
            rockDetail: strength(source.rockDetail),
            mouseSpeed: mouseSpeed(source.mouseSpeed),
            /* Worn rock edges; only an explicit false turns them off. */
            bindings: bindings
        };
    }

    /** What this browser remembers; a restart of the game never loses it. */
    function load() {
        try {
            return normalize(JSON.parse(global.localStorage.getItem(KEY) || "null"));
        } catch (e) {
            return normalize(null);
        }
    }
    /** False when the browser remembers nothing (private mode, storage full). */
    function store(settings) {
        try {
            global.localStorage.setItem(KEY, JSON.stringify(settings)); return true;
        } catch (e) {
            return false;
        }
    }

    /**
     * Bind `code` to `id`. When another action already owns the key, the
     * two actions swap keys, so nothing ever ends up unbound by accident.
     * Returns { bindings, swappedWith } or { error } for a reserved key.
     */
    function assign(bindings, id, code) {
        if (!actionById(id)) {
            return { error: "unknown" };
        }
        if (reserved(code)) {
            return { error: "reserved" };
        }
        const next = {};
        /** @type {any} */
        let swappedWith = null;
        ACTIONS.forEach(function (action) {
            next[action.id] = bindings[action.id] || null;
        });
        ACTIONS.forEach(function (action) {
            if (action.id !== id && next[action.id] === code) {
                swappedWith = action.id;
            }
        });
        if (swappedWith) {
            next[swappedWith] = next[id];
        }
        next[id] = code;
        return { bindings: next, swappedWith: swappedWith };
    }

    /* Short German label for a key code, for buttons and the help. */
    function label(code) {
        if (!code) {
            return phrase("settings.text");
        }
        const names = {
            Space: phrase("settings.space"), ShiftLeft: phrase("settings.leftShift"), ShiftRight: phrase("settings.rightShift"),
            ControlLeft: phrase("settings.leftCtrl"), ControlRight: phrase("settings.rightCtrl"),
            ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
            Backspace: phrase("settings.backspace"), Delete: phrase("settings.del"), Insert: phrase("settings.ins"),
            Home: phrase("settings.home"), End: phrase("settings.end"), PageUp: phrase("settings.page"), PageDown: phrase("settings.page2"),
            Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]",
            Semicolon: ";", Quote: "'", Backquote: "`", Backslash: "\\",
            Comma: ",", Period: ".", Slash: "/", IntlBackslash: "<"
        };
        if (names[code]) {
            return names[code];
        }
        if (/^Key[A-Z]$/.test(code)) {
            return code.slice(3);
        }
        if (/^Digit[0-9]$/.test(code)) {
            return code.slice(5);
        }
        if (/^Numpad[0-9]$/.test(code)) {
            return phrase("settings.numSlice", { slice: code.slice(6) });
        }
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
