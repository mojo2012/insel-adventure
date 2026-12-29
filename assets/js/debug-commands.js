/**
 * Insel Adventure - debug commands typed into the chat line.
 *
 * parse() is pure: text in, command or null out. create() wires a command
 * to the running game; handle(text) answers true when the text was a debug
 * command (and ran it), so the chat line never sends it to other players.
 * Only with debug mode on: /debug weather=sunny, /debug time=8:30,
 * /debug day, /debug night, /debug give=wood:10, /debug help.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    /**
     * A debug chat command, or null for ordinary chat.
     * @param {string} input @returns {{weather?: string, hour?: number, give?: { item: string, count: number }, help?: boolean, error?: boolean} | null}
     */
    function parse(input) {
        var /** @type {RegExpExecArray | null} */ m = /^\/debug(?:\s+(.*))?$/i.exec(typeof input === "string" ? input.trim() : "");
        if (!m) {
            return null;
        }
        var arg = (m[1] || "help").trim().toLowerCase();
        if (arg === "help" || arg === "?") {
            return { help: true };
        }
        if (arg === "day") {
            return { hour: 10 };
        }
        if (arg === "night") {
            return { hour: 0 };
        }
        var give = /^give\s*=\s*([a-z]+)(?:[:x,](\d{1,4}))?$/.exec(arg);
        if (give) {
            return { give: { item: String(give[1]), count: Math.max(1, Math.min(999, Number(give[2] || 1))) } };
        }
        var kv = /^(weather|time|hour)\s*=\s*(.+)$/.exec(arg);
        if (!kv) {
            return { error: true };
        }
        var value = String(kv[2]);
        if (kv[1] === "weather") {
            var /** @type {Record<string, string>} */ kinds = { sunny: "clear", clear: "clear", fair: "fair", overcast: "overcast", mist: "mist", fog: "mist", drizzle: "drizzle", rain: "rain", storm: "storm", natural: "natural" };
            var kind = kinds[value];
            return kind ? { weather: kind } : { error: true };
        }
        var t = /^(\d{1,2})(?::(\d{2}))?$/.exec(value);
        if (!t || Number(t[1]) > 23 || Number(t[2] || 0) > 59) {
            return { error: true };
        }
        return { hour: Number(t[1]) + Number(t[2] || 0) / 60 };
    }

    /** @param {any} game */
    function create(game) {
        var { S, sky, toast, refreshHUD } = game;
        /** Runs a debug command; true when the text was one. @param {string} text */
        function handle(text) {
            var cmd = game.debug ? parse(text) : null;
            if (!cmd) {
                return false;
            }
            if (cmd.help || cmd.error) {
                toast(phrase("debug.help")); return true;
            }
            if (cmd.hour !== undefined && !S.sleeping) {
                /* Time only goes forward: crops, fires and work count on it. */
                if (cmd.hour < S.hour) {
                    S.day++;
                }
                S.hour = cmd.hour;
            }
            var give = cmd.give;
            if (give) {
                var items = (InselAdventure.GameData || {}).items || {};
                var key = Object.keys(items).find(function (/** @type {string} */ k) {
                    return give && k.toLowerCase() === give.item;
                });
                if (!key) {
                    toast(phrase("debug.help")); return true;
                }
                S.inv[key] = (S.inv[key] || 0) + give.count;
                if (Array.isArray(S.known) && S.known.indexOf(key) < 0) {
                    S.known.push(key);
                }
            }
            if (cmd.weather) {
                sky.forced = cmd.weather === "natural" ? null : cmd.weather;
            }
            refreshHUD();
            return true;
        }
        return { handle: handle };
    }

    InselAdventure.DebugCommands = { parse: parse, create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.DebugCommands;
    }
})(typeof window !== "undefined" ? window : globalThis);
