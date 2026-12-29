"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const MP = require("../assets/js/multiplayer.js");

test("room codes are short, unambiguous and round-trip", () => {
    let seed = 7;
    const rnd = () => {
        seed = (seed * 16807) % 2147483647; return seed / 2147483647;
    };
    for (let i = 0; i < 200; i++) {
        const code = MP.randomCode(rnd);
        assert.match(code, /^INSEL-[A-HJKMNP-Z2-9]{4}$/);
        assert.equal(MP.normalizeCode(code), code);
        assert.equal(MP.normalizeCode(code.toLowerCase()), code);
        assert.equal(MP.normalizeCode(code.slice(6)), code);
        assert.equal(MP.normalizeCode(" insel " + code.slice(6) + " "), code);
        assert.equal(MP.peerIdForCode(code),
            "insel-adventure-" + code.slice(6).toLowerCase());
    }
    assert.equal(MP.normalizeCode("INSEL-IO01"), null);
    assert.equal(MP.normalizeCode("INSEL-ABC"), null);
    assert.equal(MP.normalizeCode(""), null);
    assert.equal(MP.normalizeCode(null), null);
    assert.equal(MP.peerIdForCode("nope"), null);
});

test("names and chat are sanitised and capped", () => {
    assert.equal(MP.sanitizeName("  <b>Max</b>  Mustermann "), "bMax/b Musterman");
    assert.equal(MP.sanitizeName(""), "Spieler");
    assert.equal(MP.sanitizeName(null, "Gast"), "Gast");
    assert.equal(MP.sanitizeName("x".repeat(40)).length, 16);
    assert.equal(MP.sanitizeChat("  hallo   <welt> "), "hallo welt");
    assert.equal(MP.sanitizeChat("y".repeat(300)).length, 160);
    assert.equal(MP.sanitizeChat(42), "");
});

test("seats map to distinct colours for up to four players", () => {
    const colors = [0, 1, 2, 3].map(MP.colorForSeat);
    assert.equal(new Set(colors).size, 4);
    assert.equal(MP.MAX_PLAYERS, 4);
    assert.equal(MP.colorForSeat(99), colors[3]);
});

test("player state encodes compactly and rejects garbage", () => {
    const s = MP.encodeState({ x: 1.234, y: 2, z: -3.456, face: 1.5,
        speed: 4.2, tool: "axe", low: 1, swim: true, act: "chop" });
    assert.deepEqual(s, { x: 1.23, y: 2, z: -3.46, face: 1.5, speed: 4.2,
        tool: "axe", low: 1, swim: true, dive: false, rest: false, bed: false, lay: 0,
        ground: true, skid: null, climb: null, act: "chop", aim: 0, pitch: 0 });
    assert.equal(MP.encodeState({ x: 0, y: 0, z: 0, face: 0, tool: "laser" }).tool, "hand");
    assert.equal(MP.decodeState({ x: "a", y: 0, z: 0 }), null);
    assert.equal(MP.decodeState(null), null);
});

test("message validation accepts the protocol and drops the rest", () => {
    assert.equal(MP.validateMessage(null), null);
    assert.equal(MP.validateMessage({ t: "eval", code: "x" }), null);
    assert.equal(MP.validateMessage({ t: "hello", v: 999, name: "Max" }), null);
    assert.deepEqual(MP.validateMessage({ t: "hello", v: MP.PROTOCOL, name: " Max " }),
        { t: "hello", name: "Max", tint: null });
    const tinted = MP.validateMessage({ t: "hello", v: MP.PROTOCOL, name: "Max",
        tint: MP.GARMENT_TINTS[2] });
    assert.equal(tinted.tint, MP.GARMENT_TINTS[2]);
    assert.equal(MP.validateMessage({ t: "hello", v: MP.PROTOCOL, name: "Max",
        tint: "#000000" }).tint, null);
    const welcome = MP.validateMessage({ t: "welcome", v: MP.PROTOCOL, id: "g1",
        seat: 2, islandSize: "large",
        players: [{ id: "host", name: "Anna", seat: 0 }, null],
        snapshot: { day: 3 } });
    assert.equal(welcome.seat, 2);
    assert.equal(welcome.players.length, 1);
    assert.equal(welcome.snapshot.day, 3);
    assert.equal(MP.validateMessage({ t: "state", id: "g1", s: { x: 1 } }), null);
    const state = MP.validateMessage({ t: "state", id: "g1",
        s: { x: 1, y: 2, z: 3, face: 0, tool: "hammer" } });
    assert.equal(state.s.tool, "hammer");
    assert.equal(MP.validateMessage({ t: "chat", text: "   " }), null);
    assert.equal(MP.validateMessage({ t: "chat", name: "Max", text: "hi" }).text, "hi");
});

test("world deltas carry shared world fields, never player fields", () => {
    const save = { day: 5, hour: 9.5, felled: [[1]], nodes: [[2, 30]],
        fires: [[1, 2]], bases: [{}], holes: [],
        px: 10, pz: 20, inv: { wood: 99 }, health: 3, tools: { axe: true } };
    const world = MP.pickWorld(save);
    assert.equal(world.day, 5);
    assert.deepEqual(world.felled, [[1]]);
    assert.equal(world.px, undefined);
    assert.equal(world.inv, undefined);
    assert.equal(world.health, undefined);
    assert.equal(world.tools, undefined);
    assert.equal(MP.pickWorld(null), null);
    const msg = MP.validateMessage({ t: "world", id: "g1", w: save });
    assert.equal(msg.w.inv, undefined);
    assert.equal(msg.w.fires.length, 1);
});

test("interpolation plays states back smoothly in the past", () => {
    const it = new MP.Interpolator(100);
    assert.equal(it.sample(0), null);
    const base = { y: 0, z: 0, face: 0, speed: 2, tool: "hand", low: 0,
        swim: false, dive: false, rest: false, ground: true, act: null };
    it.push({ ...base, x: 0 }, 1000);
    it.push({ ...base, x: 10, face: Math.PI }, 1100);
    assert.equal(it.sample(1000).x, 0);
    const mid = it.sample(1150);
    assert.ok(Math.abs(mid.x - 5) < 0.001);
    assert.ok(Math.abs(Math.abs(mid.face) - Math.PI / 2) < 0.001);
    assert.equal(it.sample(5000).x, 10);
    it.clear();
    assert.equal(it.sample(5000), null);
});

test("a teleport jump snaps instead of gliding across the island", () => {
    const it = new MP.Interpolator(100);
    const base = { y: 0, z: 0, face: 0, speed: 0, tool: "hand", low: 0,
        swim: false, dive: false, rest: false, ground: true, act: null };
    it.push({ ...base, x: 0 }, 1000);
    it.push({ ...base, x: 2 }, 1100);
    // F12 to the far side of the island: no in-between places.
    it.push({ ...base, x: 900, z: -700 }, 1200);
    assert.equal(it.sample(1150).x, 900);
    assert.equal(it.sample(1250).z, -700);
    // Walking on from there interpolates again.
    it.push({ ...base, x: 902, z: -700 }, 1300);
    assert.ok(Math.abs(it.sample(1350).x - 901) < 0.001);
});

test("angle interpolation takes the short way around", () => {
    const a = Math.PI - 0.1, b = -Math.PI + 0.1;
    const mid = MP.angleLerp(a, b, 0.5);
    assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 0.001);
});

test("garment tints are random per player and validated", () => {
    assert.ok(MP.GARMENT_TINTS.length >= MP.MAX_PLAYERS);
    assert.equal(new Set(MP.GARMENT_TINTS).size, MP.GARMENT_TINTS.length);
    let seed = 3;
    const rnd = () => {
        seed = (seed * 16807) % 2147483647; return seed / 2147483647;
    };
    const seen = new Set();
    for (let i = 0; i < 100; i++) {
        const tint = MP.randomTint(rnd);
        assert.ok(MP.GARMENT_TINTS.includes(tint));
        seen.add(tint);
    }
    assert.ok(seen.size > 3);
    assert.equal(MP.sanitizeTint("red"), null);
    assert.equal(MP.sanitizeTint(null), null);
});

test("every tool of the game and caught frogs reach the other players", () => {
    const { Catalogs } = require("../assets/js/core.js");
    const MP = require("../assets/js/multiplayer.js");
    for (const tool of Catalogs.toolOrder) {
        assert.equal(MP.encodeState({ x: 0, y: 0, z: 0, face: 0, tool }).tool, tool);
    }
    assert.deepEqual(MP.pickWorld({ frogs: [["1,2,0", 30]], inv: {} }), { frogs: [["1,2,0", 30]] });
});

test("bow aim rides in the player state and interpolates", () => {
    const s = MP.encodeState({ x: 0, y: 0, z: 0, face: 0, tool: "bow",
        aim: 0.75, pitch: -0.2 });
    assert.equal(s.aim, 0.75);
    assert.equal(s.pitch, -0.2);
    assert.equal(MP.encodeState({ x: 0, y: 0, z: 0, face: 0, aim: 9 }).aim, 1);
    assert.equal(MP.encodeState({ x: 0, y: 0, z: 0, face: 0 }).aim, 0);
    const it = new MP.Interpolator(0);
    it.push(MP.encodeState({ x: 0, y: 0, z: 0, face: 0, aim: 0, pitch: 0 }), 1000);
    it.push(MP.encodeState({ x: 0, y: 0, z: 0, face: 0, aim: 1, pitch: 0.4 }), 1100);
    const mid = it.sample(1050);
    assert.ok(Math.abs(mid.aim - 0.5) < 0.01);
    assert.ok(Math.abs(mid.pitch - 0.2) < 0.01);
});

test("a loosed arrow is validated and clamped for the others", () => {
    const msg = MP.validateMessage({ t: "shot", id: "g1",
        shot: { x: 1, y: 2, z: 3, vx: 0, vy: 3, vz: -36 } });
    assert.equal(msg.shot.vz, -36);
    const fast = MP.validateMessage({ t: "shot", id: "g1",
        shot: { x: 0, y: 0, z: 0, vx: 400, vy: 0, vz: 0 } });
    assert.ok(Math.hypot(fast.shot.vx, fast.shot.vy, fast.shot.vz) <= 45.01);
    assert.equal(MP.validateMessage({ t: "shot", shot: { x: "a" } }), null);
    assert.equal(MP.validateMessage({ t: "shot",
        shot: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 } }), null);
});

test("joining world states keeps what either side did and is repeatable", () => {
    const cases = [
        [MP.mergeTimes, [[3, 10], ["a", 5]], [[3, 12], [4, 1]], [[3, 12], ["a", 5], [4, 1]]],
        [MP.mergeNuts, [[7, 50, 50]], [[7, 50, 51], [8, 60]], [[7, 50, 50, 51], [8, 60]]],
        [MP.mergeApples, [[2, 0, 50, 3, 56]], [[2, 3, 58, 4, 60], ["p1,2", 1, 9]], [[2, 0, 50, 3, 58, 4, 60], ["p1,2", 1, 9]]],
        [MP.mergeCuts, [[1, 2, 1.7, 10]], [[1, 2, 1.7, 12], [5, 5, 1.7, 3]], [[1, 2, 1.7, 12], [5, 5, 1.7, 3]]],
        [MP.mergeLeft, { a: 2, b: 1 }, { a: 1, b: 3, c: 0 }, { a: 1, b: 1, c: 0 }]
    ];
    for (const [merge, own, other, joined] of cases) {
        assert.deepEqual(merge(own, other), joined);
        assert.deepEqual(merge(joined, other), joined, "a second time changes nothing");
        assert.deepEqual(merge(own, own), own, "no news");
        assert.deepEqual(merge(own, null), own, "rubbish");
    }
});

test("a harvested field is not brought back by the older state of another player", () => {
    const ripe = { cells: [[1, 1, 5, 6]], wild: [] }, harvested = { cells: [[1, 1, 70, null]], wild: [[4, 70]] };
    assert.deepEqual(MP.mergeFarm(harvested, ripe), harvested);
    assert.deepEqual(MP.mergeFarm(ripe, harvested), harvested);
    assert.deepEqual(MP.mergeFarm(harvested, { cells: [[1, 1, 70, 71]] }).cells, [[1, 1, 70, 71]]);
});

test("the game applies every world field it sends", () => {
    const app = require("./app-source.js").appSource;
    const from = app.indexOf("function mpApplyWorld("), body = app.slice(from, app.indexOf("\n}\n", from));
    require("../assets/js/core.js");
    const { toolOrder } = globalThis.InselAdventure.Catalogs;
    assert.match(body, /entries = w\[Kind\.saveAs\]/);
    assert.match(body, /buildMissing\(entities\.of\(Kind\.id\), entries,/);
    const made = globalThis.InselAdventure.Entities.all().filter((/** @type {any} */ Kind) => Kind.shared).map((/** @type {any} */ Kind) => Kind.saveAs);
    assert.deepEqual(made.filter((/** @type {string} */ key) => !MP.WORLD_KEYS.includes(key)), []);
    assert.deepEqual(MP.WORLD_KEYS.filter((key) => !made.includes(key) && !new RegExp("w\\." + key + "\\b").test(body)), []);
    /* Every tool is shown in the hand of the others. */
    for (const tool of toolOrder) {
        assert.equal(MP.encodeState({ x: 0, y: 0, z: 0, face: 0, tool }).tool, tool);
    }
});

test("Esc closes the multiplayer dialog wherever the focus sits", () => {
    const fs = require("node:fs");
    const session = fs.readFileSync(__dirname + "/../assets/js/multiplayer-session.js", "utf8");
    const handler = session.slice(session.indexOf('document.addEventListener("keydown"'));
    /* No input-field restriction: a button, the chat, the code field or
       no focus at all all close it. It is a tab of the settings, which hear the
       key after it: swallowed here, Esc would close neither. */
    assert.match(handler, /e\.key === "Escape" && document\.getElementById\("settingsOverlay"\)\.classList\.contains\("open"\)\) \{\s*mpClose\(\); return;\s*\}/);
    assert.doesNotMatch(handler.slice(0, handler.indexOf("});")), /tagName/);
    /* Closing leaves no focus in the hidden dialog, or typed keys would
       keep landing in the chat field instead of the game. */
    const close = session.slice(session.indexOf("function mpClose()"),
        session.indexOf("function mpPeerError"));
    assert.match(close, /mpOverlay"\)\.contains\(active\)\) \{\s*active\.blur\(\)/);
});

test("Enter opens the MMO chat line above the tool belt", () => {
    const fs = require("node:fs");
    const session = fs.readFileSync(__dirname + "/../assets/js/multiplayer-session.js", "utf8");
    const page = fs.readFileSync(__dirname + "/../index.html", "utf8");
    /* The line sits directly above the belt, feed above the line. */
    assert.ok(page.indexOf('id="toolbelt"') < page.indexOf('id="chatBar"'));
    assert.ok(page.indexOf('id="chatFeed"') < page.indexOf('id="chatForm"'));
    assert.match(page, /#chatBar \{[^}]*bottom: calc\(max\(env\(safe-area-inset-bottom/);
    /* Enter opens only while really playing - dialogs, the build list,
       choices and other text fields keep their own Enter. */
    const canOpen = session.slice(session.indexOf("function mpChatCanOpen"),
        session.indexOf("function mpOpen()"));
    for (const guard of ["S.buildOpen", "S.inventoryOpen", "S.logbookOpen",
        "dialogOpen", "settingsOverlay", "choiceMenuOpen", "findOpen", "INPUT"]) {
        assert.ok(canOpen.includes(guard), guard);
    }
    assert.match(session, /e\.code === "Enter" \|\| e\.code === "NumpadEnter"\) && !e\.repeat && mpChatCanOpen\(e\)/);
    /* Sending goes over the same chat message as the dialog chat,
       Enter sends and closes, Esc cancels without sending. */
    assert.match(session, /mpEl\("chatForm"\)\.addEventListener\("submit"[\s\S]*?mpSendChat\(mpEl\("chatInput"\)\);\s*mpChatClose\(\);/);
    assert.match(session, /mpEl\("chatInput"\)\.addEventListener\("keydown"[\s\S]*?e\.key === "Escape"\) \{\s*e\.preventDefault\(\); mpChatClose\(\);\s*\}/);
    /* Received lines land in the feed over the belt and fade again. */
    assert.match(session, /mpChatLine\(feed, name, text, system, "chatLine"\)/);
    assert.match(session, /feed\.classList\.remove\("show"\)/);
    /* The bar around the line shows whenever the line may open: with other
       players, and alone in the debug mode for its commands. */
    const bar = session.slice(session.indexOf("function mpChatBarShow"), session.indexOf("function mpChatMeasure"));
    assert.match(bar, /const live = !!mp\.role \|\| !!game\.debug;/);
    assert.match(bar, /mpEl\("chatBar"\)\.classList\.toggle\("live", live\)/);
    assert.match(session.slice(session.indexOf("function mpChatOpen")), /^[^}]*?\{\s*return;\s*\}\s*mpChatBarShow\(\);/);
});

test("the others are told what somebody climbs, and nothing odd gets through", () => {
    const at = { x: 0, y: 0, z: 0, face: 0 }, climb = (/** @type {any} */ c) => MP.decodeState(Object.assign({ climb: c }, at)).climb;
    assert.equal(climb(undefined), null);
    assert.equal(climb({ kind: "moon" }), null);
    assert.deepEqual(climb({ kind: "trunk", radius: 0.31, tree: true, lean: 0.1, more: 1 }), { kind: "trunk", radius: 0.31, tree: true, lean: 0.1, edge: null });
    assert.equal(climb({ kind: "rock", radius: -5, lean: "x" }).radius, 0);
    assert.equal(climb({ kind: "ledge" }), null);
    assert.equal(climb({ kind: "ledge", edge: { x: 1, y: NaN, z: 0, a: 0 } }), null);
    assert.deepEqual(climb({ kind: "ledge", edge: { x: 1, y: 2, z: 3, a: 0.5 } }).edge, { x: 1, y: 2, z: 3, a: 0.5 });
    const it = new MP.Interpolator(0);
    it.push(MP.encodeState(Object.assign({ climb: { kind: "rock", lean: 0 } }, at)), 0);
    it.push(MP.encodeState(Object.assign({ climb: { kind: "rock", lean: 0.4 } }, at)), 100);
    assert.ok(Math.abs(it.sample(50).climb.lean - 0.2) < 1e-9);
});
