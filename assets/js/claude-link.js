/**
 * Insel Adventure - the line to Claude on the same computer (docs/claude-link.md).
 *
 * Only in the debug mode, and only when the game is opened from this computer:
 * every few seconds the page looks for claude-link.key.js next to index.html.
 * tools/claude-link.js writes it, with the address and the key for a WebSocket
 * on 127.0.0.1. Over that line come questions, claude-tools.js answers them.
 * Also here: what went wrong on the page, noted from the start.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const FILE = "claude-link.key.js", LOOK = 4000, MOST_NOTES = 60, REPLACED = 4000;   // ms between two looks

    /* ---------- What went wrong ---------- */
    const notes = [];
    function note(kind, text) {
        text = String(text).slice(0, 1200);
        const same = notes.filter(function (n) {
            return n.kind === kind && n.text === text;
        })[0];
        if (same) {
            same.times++; same.last = Date.now(); return;
        }
        notes.push({ kind: kind, text: text, times: 1, last: Date.now() });
        if (notes.length > MOST_NOTES) {
            notes.shift();
        }
    }
    function told(value) {
        return value && value.stack ? value.stack : typeof value === "object" ? JSON.stringify(value) : String(value);
    }
    function watchErrors(target) {
        target.addEventListener("error", function (e) {
            if (e.message) {
                note("error", e.error && e.error.stack || e.message + " (" + e.filename + ":" + e.lineno + ")");
            }
        });
        target.addEventListener("unhandledrejection", function (e) {
            note("error", told(e.reason));
        });
        [["error", "error"], ["warn", "warning"]].forEach(function (pair) {
            const before = target.console[pair[0]];
            target.console[pair[0]] = function () {
                try {
                    note(pair[1], Array.prototype.map.call(arguments, told).join(" "));
                } catch (e) { /* never in the way of the message itself */ }
                return before.apply(target.console, arguments);
            };
        });
    }

    /* ---------- Which line of the program put a thing into the world ---------- */
    const origins = new WeakMap();
    /** The two innermost places in the files of the game, from the text of a stack. */
    function placesIn(stack) {
        return String(stack).split("\n").map(function (line) {
            return (/assets\/js\/([\w.-]+\.js):(\d+)/.exec(line) || []).slice(1);
        })
            .filter(function (at) {
                return at.length && at[0] !== "claude-link.js";
            }).slice(0, 2).map(function (at) {
                return at.join(":");
            }).join(" < ");
    }
    function watchScene(scene) {
        const add = scene.add;
        scene.add = function () {
            const from = placesIn(new Error().stack);
            for (let i = 0; i < arguments.length; i++) {
                if (!origins.has(arguments[i])) {
                    origins.set(arguments[i], from);
                }
            }
            return add.apply(scene, arguments);
        };
    }

    /** Was the page opened as a file or from a server on this computer? */
    function atHome(place) {
        return place.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(place.hostname);
    }

    /** A session's name, fit for the sign. @param {unknown} name */
    function clean(name) {
        return typeof name === "string" ? name.replace(/\p{Cc}/gu, " ").trim().slice(0, 40) || "Claude" : "Claude";
    }
    let current = null;
    class ClaudeLink {
    /**
     * o: { wanted(): is the debug mode on, handle(tool, input, who): promise
     * of the answer, changed(connected) }. Several sessions can be on at
     * once; each gets its own line and its name on the sign.
     */
        constructor(o) {
            const self = this;
            this.o = o; this.lines = new Map(); this.gaveWay = new Set();
            current = this;
            if (!atHome(global.location)) {
                return;
            }
            /* Another window of the game took over; this one is back when it is used again. */
            global.addEventListener("focus", function () {
                self.gaveWay.clear();
            });
            global.setInterval(function () {
                self.look();
            }, LOOK);
            this.look();
        }
        get connected() {
            return this.names.length > 0;
        }
        /** The names of the sessions on the line, in the order they came. */
        get names() {
            return Array.from(this.lines.values()).filter(function (line) {
                return line.socket.readyState === 1;
            })
                .map(function (line) {
                    return line.who;
                });
        }
        /** The first name, for messages about one session. */
        get who() {
            return this.names[0] || "Claude";
        }
        look() {
            if (!this.o.wanted()) {
                this.hangUp(); return;
            }
            const doc = global.document, script = doc.createElement("script");
            script.src = FILE + "?" + Date.now();
            script.onload = script.onerror = function () {
                script.remove();
            };
            doc.head.appendChild(script);
        }
        hangUp() {
            const had = this.lines.size > 0;
            this.lines.forEach(function (line) {
                line.socket.onclose = null; line.socket.close();
            });
            this.lines.clear();
            if (had) {
                this.o.changed(false);
            }
        }
        /** The file has been read: [{ port, key, who }], or one such address. */
        call(found) {
            if (!this.o.wanted()) {
                return;
            }
            const self = this, addresses = (Array.isArray(found) ? found : [found]).filter(function (at) {
                return at && at.port && at.key;
            });
            const keys = new Set(addresses.map(function (at) {
                return at.key;
            }));
            this.lines.forEach(function (line, key) {
                if (!keys.has(key)) {
                    line.socket.onclose = null; line.socket.close(); self.lines.delete(key); self.o.changed(self.connected);
                }
            });
            addresses.forEach(function (address) {
                if (self.gaveWay.has(address.key) || self.lines.has(address.key)) {
                    return;
                }
                const socket = new global.WebSocket("ws://127.0.0.1:" + Number(address.port) + "/?key=" + encodeURIComponent(address.key));
                const line = { socket: socket, who: clean(address.who) };
                self.lines.set(address.key, line);
                socket.onopen = function () {
                    self.o.changed(true);
                };
                socket.onclose = function (e) {
                    if (e.code === REPLACED) {
                        self.gaveWay.add(address.key);
                    }
                    if (self.lines.get(address.key) === line) {
                        self.lines.delete(address.key); self.o.changed(self.connected);
                    }
                };
                socket.onmessage = function (e) {
                    self.answer(line, e.data);
                };
            });
        }
        answer(line, message) {
            let asked;
            const handle = this.o.handle, socket = line.socket;
            try {
                asked = JSON.parse(message);
            } catch (e) {
                return;
            }
            if (typeof asked.who === "string") {
                line.who = clean(asked.who);
                this.o.changed(true);
                return;
            }
            function reply(rest) {
                if (socket.readyState === 1) {
                    socket.send(JSON.stringify(Object.assign({ id: asked.id }, rest)));
                }
            }
            new Promise(function (resolve) {
                resolve(handle(asked.tool, asked.input || {}, line.who));
            })
                .then(function (result) {
                    reply({ result: result });
                }, function (err) {
                    reply({ error: err && err.message || String(err) });
                });
        }
    }
    /** Called by the script that tools/claude-link.js writes. */
    ClaudeLink.found = function (address) {
        if (current) {
            current.call(address);
        }
    };
    ClaudeLink.notes = notes;
    ClaudeLink.atHome = atHome;
    ClaudeLink.placesIn = placesIn;
    ClaudeLink.watchScene = watchScene;
    /** "file.js:line < file.js:line" that added a thing to the world, or undefined. */
    ClaudeLink.originOf = function (thing) {
        return origins.get(thing);
    };

    if (global.document && InselAdventure.GameSettings && InselAdventure.GameSettings.load().debug) {
        watchErrors(global);
    }
    InselAdventure.ClaudeLink = ClaudeLink;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = ClaudeLink;
    }
})(typeof window !== "undefined" ? window : globalThis);
