/**
 * Insel Adventure - multiplayer protocol (pure logic, no DOM/Three.js).
 *
 * Peer-to-peer co-op over WebRTC via PeerJS: the host's browser is the
 * server, the free public PeerJS broker only introduces the peers.
 * A room is addressed by a short code ("INSEL-7K3P") that maps to a
 * deterministic PeerJS id, so a guest only needs the code.
 *
 * This module owns everything that can be tested without a network:
 * room codes, name/chat sanitising, message validation, the player
 * state shape, remote-player interpolation and the world-delta subset
 * of a save game that is shared between players.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }

    const PROTOCOL = 1;
    const MAX_PLAYERS = 4;
    /* Unambiguous alphabet: no 0/O, 1/I/L confusion when read aloud. */
    const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const CODE_LENGTH = 4;
    const PEER_PREFIX = "insel-adventure-";
    /* One colour per seat: host first, then guests in join order. */
    const PLAYER_COLORS = ["#ffd97a", "#7fd4c1", "#f0765a", "#a8c8f0"];
    /* Random garment tints: one per player, chosen by the player and
       relayed by the host so every peer sees the same colour. Only the
       clothing is tinted, never skin or hair. */
    const GARMENT_TINTS = ["#c0392b", "#2471a3", "#229954", "#b7950b",
        "#7d3c98", "#ca6f1e", "#148f77", "#a9326e"];
    const TOOLS = ["hand"].concat(InselAdventure.Catalogs.toolOrder);
    /* Save-game fields that describe the shared world (not one player).
       A delta carries exactly these; applying one is additive/idempotent,
       so receiving the same delta twice changes nothing. */
    const WORLD_KEYS = ["day", "hour", "felled", "forestFelled", "nodes",
        "treeGear", "bases",
        "boulders", "rocks", "seaCollected", "forageCollected", "frogs", "reeds",
        "tallGrass", "farm", "appleCrop", "palmNuts", "deadwoodCut", "trenches"]
        .concat(InselAdventure.Entities.all().filter(function (/** @type {any} */ Kind) {
            return Kind.shared;
        }).map(function (/** @type {any} */ Kind) {
            return Kind.saveAs;
        }));

    function randomCode(random) {
        const rnd = typeof random === "function" ? random : Math.random;
        let code = "";
        for (let i = 0; i < CODE_LENGTH; i++) {
            code += CODE_ALPHABET[Math.floor(rnd() * CODE_ALPHABET.length) %
        CODE_ALPHABET.length];
        }
        return "INSEL-" + code;
    }

    /** Accept "insel-7k3p", "7K3P", " INSEL 7K3P " and friends. */
    function normalizeCode(input) {
        if (typeof input !== "string") {
            return null;
        }
        let text = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (text.indexOf("INSEL") === 0) {
            text = text.slice(5);
        }
        if (text.length !== CODE_LENGTH) {
            return null;
        }
        for (let i = 0; i < text.length; i++) {
            if (CODE_ALPHABET.indexOf(text[i]) < 0) {
                return null;
            }
        }
        return "INSEL-" + text;
    }

    function peerIdForCode(code) {
        const normalized = normalizeCode(code);
        return normalized ? PEER_PREFIX + normalized.slice(6).toLowerCase() : null;
    }

    function sanitizeName(input, fallback) {
        let name = typeof input === "string"
            ? input.replace(/[<>&"']/g, "").replace(/\s+/g, " ").trim() : "";
        name = name.slice(0, 16).trim();
        return name || fallback || phrase("multiplayer.player");
    }

    function sanitizeChat(input) {
        if (typeof input !== "string") {
            return "";
        }
        return input.replace(/[<>&]/g, "").replace(/\s+/g, " ").trim().slice(0, 160);
    }

    function randomTint(random) {
        const rnd = typeof random === "function" ? random : Math.random;
        return GARMENT_TINTS[Math.floor(rnd() * GARMENT_TINTS.length) %
      GARMENT_TINTS.length];
    }
    function sanitizeTint(input) {
        return typeof input === "string" && GARMENT_TINTS.indexOf(input) >= 0
            ? input : null;
    }
    function colorForSeat(seat) {
        const i = Math.max(0, Math.min(PLAYER_COLORS.length - 1, seat | 0));
        return PLAYER_COLORS[i];
    }

    function num(value, fallback, min, max) {
        const n = Number(value);
        if (!isFinite(n)) {
            return fallback;
        }
        return Math.max(min, Math.min(max, n));
    }

    /* Off the feet on a steep slope (player-downhill.js). */
    const SKIDS = ["slide", "tumble", "up"];
    /* What somebody climbs (player-climbing.js), going over a ledge, or on the way without a hold. */
    const CLIMBS = ["rock", "trunk", "ladder", "ledge", "free"];
    /** The climb in a player state: kind, radius of a trunk, on a tree or not, lean of the body, edge: { x, y, z, a (way over it) }; or null. @param {any} raw */
    function encodeClimb(raw) {
        if (!raw || typeof raw !== "object" || CLIMBS.indexOf(raw.kind) < 0) {
            return null;
        }
        function cut(/** @type {any} */ value, /** @type {number} */ most) {
            return Math.round(num(value, 0, -most, most) * 1000) / 1000;
        }
        const e = raw.kind === "ledge" ? raw.edge : null;
        if (raw.kind === "ledge" && (!e || typeof e !== "object" || ![e.x, e.y, e.z, e.a].every(Number.isFinite))) {
            return null;
        }
        return { kind: raw.kind, radius: Math.max(0, cut(raw.radius, 3)), tree: !!raw.tree, lean: cut(raw.lean, 1.4), edge: e && { x: cut(e.x, 4000), y: cut(e.y, 4000), z: cut(e.z, 4000), a: cut(e.a, 7) } };
    }
    /** The per-player state broadcast at 10-20 Hz. */
    function encodeState(state) {
        return {
            x: Math.round(state.x * 100) / 100,
            y: Math.round(state.y * 100) / 100,
            z: Math.round(state.z * 100) / 100,
            face: Math.round(state.face * 1000) / 1000,
            speed: Math.round(num(state.speed, 0, 0, 30) * 100) / 100,
            tool: TOOLS.indexOf(state.tool) >= 0 ? state.tool : "hand",
            low: Math.round(num(state.low, 0, 0, 2) * 100) / 100,
            swim: !!state.swim, dive: !!state.dive, rest: !!state.rest,
            bed: !!state.bed, lay: Math.round(num(state.lay, 0, 0, 1) * 100) / 100,
            ground: state.ground !== false,
            skid: SKIDS.indexOf(state.skid) >= 0 ? state.skid : null,
            climb: encodeClimb(state.climb),
            act: typeof state.act === "string" ? state.act.slice(0, 24) : null,
            /* Bow aiming: draw power 0..1 and view pitch, so the others
               see the bow come up and follow where it points. */
            aim: Math.round(num(state.aim, 0, 0, 1) * 100) / 100,
            pitch: Math.round(num(state.pitch, 0, -1.4, 1.4) * 1000) / 1000
        };
    }

    function decodeState(raw) {
        if (!raw || typeof raw !== "object") {
            return null;
        }
        if (!isFinite(raw.x) || !isFinite(raw.y) || !isFinite(raw.z)) {
            return null;
        }
        return encodeState(raw);
    }

    const MESSAGE_TYPES = ["hello", "welcome", "full", "state", "world",
        "chat", "join", "leave", "host-close", "ping", "shot"];

    /**
     * A loosed arrow, for the others to see fly: start point and
     * velocity. The shooter resolves the hit; receivers only show the
     * flight, so speed and position are clamped to sane ranges.
     */
    function decodeShot(raw) {
        if (!raw || typeof raw !== "object") {
            return null;
        }
        const shot = {
            x: num(raw.x, NaN, -4000, 4000), y: num(raw.y, NaN, -200, 400),
            z: num(raw.z, NaN, -4000, 4000),
            vx: num(raw.vx, NaN, -45, 45), vy: num(raw.vy, NaN, -45, 45),
            vz: num(raw.vz, NaN, -45, 45)
        };
        const speed = Math.hypot(shot.vx, shot.vy, shot.vz);
        if (!isFinite(shot.x + shot.y + shot.z + speed) || speed < 1) {
            return null;
        }
        if (speed > 45) {
            shot.vx *= 45 / speed; shot.vy *= 45 / speed; shot.vz *= 45 / speed;
        }
        return shot;
    }

    /** Validate an incoming message; returns a clean copy or null. */
    function validateMessage(raw) {
        if (!raw || typeof raw !== "object") {
            return null;
        }
        if (MESSAGE_TYPES.indexOf(raw.t) < 0) {
            return null;
        }
        const msg = { t: raw.t };
        if (raw.t === "hello") {
            if (raw.v !== PROTOCOL) {
                return null;
            }
            msg.name = sanitizeName(raw.name);
            msg.tint = sanitizeTint(raw.tint);
        } else if (raw.t === "welcome") {
            if (raw.v !== PROTOCOL) {
                return null;
            }
            msg.id = String(raw.id || "").slice(0, 64);
            msg.seat = num(raw.seat, 1, 0, MAX_PLAYERS - 1);
            msg.tint = sanitizeTint(raw.tint);
            msg.islandSize = typeof raw.islandSize === "string"
                ? raw.islandSize.slice(0, 16) : "normal";
            msg.players = Array.isArray(raw.players) ? raw.players.slice(0, MAX_PLAYERS)
                .map(function (p) {
                    return p && typeof p === "object"
                        ? { id: String(p.id || "").slice(0, 64),
                            name: sanitizeName(p.name), seat: num(p.seat, 0, 0, 3),
                            tint: sanitizeTint(p.tint) }
                        : null;
                }).filter(Boolean) : [];
            msg.snapshot = raw.snapshot && typeof raw.snapshot === "object"
                ? raw.snapshot : null;
        } else if (raw.t === "state") {
            msg.id = String(raw.id || "").slice(0, 64);
            msg.s = decodeState(raw.s);
            if (!msg.s) {
                return null;
            }
        } else if (raw.t === "world") {
            msg.id = String(raw.id || "").slice(0, 64);
            msg.w = pickWorld(raw.w);
            if (!msg.w) {
                return null;
            }
        } else if (raw.t === "chat") {
            msg.id = String(raw.id || "").slice(0, 64);
            msg.name = sanitizeName(raw.name);
            msg.text = sanitizeChat(raw.text);
            if (!msg.text) {
                return null;
            }
        } else if (raw.t === "shot") {
            msg.id = String(raw.id || "").slice(0, 64);
            msg.shot = decodeShot(raw.shot);
            if (!msg.shot) {
                return null;
            }
        } else if (raw.t === "join" || raw.t === "leave") {
            msg.id = String(raw.id || "").slice(0, 64);
            msg.name = sanitizeName(raw.name);
            msg.seat = num(raw.seat, 0, 0, MAX_PLAYERS - 1);
            msg.tint = sanitizeTint(raw.tint);
        }
        return msg;
    }

    /** Extract the shared-world subset of a save/snapshot object. */
    function pickWorld(save) {
        if (!save || typeof save !== "object") {
            return null;
        }
        const world = {};
        WORLD_KEYS.forEach(function (key) {
            if (save[key] !== undefined) {
                world[key] = save[key];
            }
        });
        return world;
    }

    /* ---- Joining two states of the shared world ----
       Every function takes the own and the received list in the form of the
       save game and returns the joined one. Joining the same list twice changes
       nothing, and without news the result equals the own list. */

    function entries(list) {
        return (Array.isArray(list) ? list : []).filter(Array.isArray);
    }

    /** [[id, hour], ...]: the later hour counts. */
    function mergeTimes(own, other) {
        const merged = new Map();
        entries(own).concat(entries(other)).forEach(function (e) {
            if (!Number.isFinite(e[1])) {
                return;
            }
            if (!merged.has(e[0]) || merged.get(e[0]) < e[1]) {
                merged.set(e[0], e[1]);
            }
        });
        return Array.from(merged);
    }

    /** [[palm id, ripe hour, ...], ...]: every nut picked on either side is gone. */
    function mergeNuts(own, other) {
        const merged = new Map();
        entries(own).forEach(function (e) {
            merged.set(e[0], e.slice(1));
        });
        entries(other).forEach(function (e) {
            const have = (merged.get(e[0]) || []).slice(), rest = have.slice();
            e.slice(1).forEach(function (at) {
                const i = rest.indexOf(at);
                if (i >= 0) {
                    rest.splice(i, 1);
                } else {
                    have.push(at);
                }
            });
            merged.set(e[0], have);
        });
        return Array.from(merged, function (e) {
            return [e[0]].concat(e[1]);
        });
    }

    /** [[tree key, apple index, ripe hour, index, hour, ...], ...] */
    function mergeApples(own, other) {
        const merged = new Map();
        function pairs(e) {
            const out = [];
            for (let i = 1; i + 1 < e.length; i += 2) {
                out.push([e[i], e[i + 1]]);
            }
            return out;
        }
        entries(own).concat(entries(other)).forEach(function (e) {
            merged.set(e[0], mergeTimes(merged.get(e[0]), pairs(e)));
        });
        return Array.from(merged, function (e) {
            return [e[0]].concat.apply([e[0]], e[1]);
        });
    }

    /** [[x, z, radius, hour], ...]: the latest cut of every spot. */
    function mergeCuts(own, other) {
        const merged = new Map();
        entries(own).concat(entries(other)).forEach(function (e) {
            const key = e[0] + "," + e[1] + "," + e[2], old = merged.get(key);
            if (!old || old[3] < e[3]) {
                merged.set(key, e);
            }
        });
        return Array.from(merged.values());
    }

    /** { cells: [[i, j, tilled, sown]], wild: [[index, hour]] }: the cell worked on last counts. */
    function mergeFarm(own, other) {
        const merged = new Map();
        function worked(e) {
            return Math.max(e[2], e[3] == null ? -Infinity : e[3]);
        }
        own = own || {}; other = other || {};
        entries(own.cells).concat(entries(other.cells)).forEach(function (e) {
            const key = e[0] + "," + e[1], old = merged.get(key);
            if (!old || worked(e) > worked(old)) {
                merged.set(key, e);
            }
        });
        return { cells: Array.from(merged.values()), wild: mergeTimes(own.wild, other.wild) };
    }

    /** { key: segments left }: what is cut up on either side is gone. */
    function mergeLeft(own, other) {
        const merged = Object.assign({}, own);
        Object.keys(other && typeof other === "object" ? other : {}).slice(0, 4000).forEach(function (key) {
            const left = Math.floor(Number(other[key]));
            if (isFinite(left) && left >= 0 && !(merged[key] <= left)) {
                merged[key] = left;
            }
        });
        return merged;
    }

    function angleLerp(a, b, t) {
        let diff = (b - a) % (Math.PI * 2);
        if (diff > Math.PI) {
            diff -= Math.PI * 2;
        }
        if (diff < -Math.PI) {
            diff += Math.PI * 2;
        }
        return a + diff * t;
    }

    /**
     * Remote-player interpolation: states arrive at 10-20 Hz and are
     * played back slightly in the past so movement stays smooth.
     */
    class Interpolator {
        constructor(delayMs) {
            this.delay = delayMs == null ? 140 : delayMs;
            this.buffer = [];
        }
        push(state, now) {
            let last = this.buffer[this.buffer.length - 1];
            /* A jump across the island (the F12 test teleport, waking up
               elsewhere) is no walk: drop the old states so the figure
               appears at the new place instead of gliding over there. */
            if (last && Math.hypot(state.x - last.s.x, state.y - last.s.y,
                state.z - last.s.z) > 25) {
                this.buffer = [];
                last = null;
            }
            if (last && now <= last.at) {
                now = last.at + 1;
            }
            this.buffer.push({ s: state, at: now });
            while (this.buffer.length > 2 &&
             this.buffer[1].at < now - this.delay - 250) {
                this.buffer.shift();
            }
        }
        /** Interpolated state for render time `now`, or null if empty. */
        sample(now) {
            if (!this.buffer.length) {
                return null;
            }
            const target = now - this.delay;
            const buf = this.buffer;
            if (target <= buf[0].at) {
                return buf[0].s;
            }
            for (let i = 1; i < buf.length; i++) {
                if (target <= buf[i].at) {
                    const a = buf[i - 1], b = buf[i];
                    const t = (target - a.at) / Math.max(1, b.at - a.at);
                    return {
                        x: a.s.x + (b.s.x - a.s.x) * t,
                        y: a.s.y + (b.s.y - a.s.y) * t,
                        z: a.s.z + (b.s.z - a.s.z) * t,
                        face: angleLerp(a.s.face, b.s.face, t),
                        speed: a.s.speed + (b.s.speed - a.s.speed) * t,
                        tool: b.s.tool, low: a.s.low + (b.s.low - a.s.low) * t,
                        swim: b.s.swim, dive: b.s.dive, rest: b.s.rest,
                        bed: b.s.bed, lay: (a.s.lay || 0) + ((b.s.lay || 0) - (a.s.lay || 0)) * t,
                        ground: b.s.ground, skid: b.s.skid, act: b.s.act,
                        climb: b.s.climb && a.s.climb ? Object.assign({}, b.s.climb, { lean: a.s.climb.lean + (b.s.climb.lean - a.s.climb.lean) * t }) : b.s.climb,
                        aim: (a.s.aim || 0) + ((b.s.aim || 0) - (a.s.aim || 0)) * t,
                        pitch: (a.s.pitch || 0) + ((b.s.pitch || 0) - (a.s.pitch || 0)) * t
                    };
                }
            }
            /* Past the newest state: hold it (no extrapolation overshoot). */
            return buf[buf.length - 1].s;
        }
        clear() {
            this.buffer = [];
        }
    }

    const api = {
        PROTOCOL: PROTOCOL,
        MAX_PLAYERS: MAX_PLAYERS,
        PLAYER_COLORS: PLAYER_COLORS,
        WORLD_KEYS: WORLD_KEYS,
        randomCode: randomCode,
        normalizeCode: normalizeCode,
        peerIdForCode: peerIdForCode,
        sanitizeName: sanitizeName,
        sanitizeChat: sanitizeChat,
        colorForSeat: colorForSeat,
        GARMENT_TINTS: GARMENT_TINTS,
        randomTint: randomTint,
        sanitizeTint: sanitizeTint,
        encodeState: encodeState,
        decodeState: decodeState,
        decodeShot: decodeShot,
        validateMessage: validateMessage,
        pickWorld: pickWorld,
        mergeTimes: mergeTimes,
        mergeNuts: mergeNuts,
        mergeApples: mergeApples,
        mergeCuts: mergeCuts,
        mergeFarm: mergeFarm,
        mergeLeft: mergeLeft,
        angleLerp: angleLerp,
        Interpolator: Interpolator
    };

    InselAdventure.Multiplayer = api;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
