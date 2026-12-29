"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "claude-link-")), "key.js");
process.env.CLAUDE_LINK_KEY_FILE = file;
const { TOOLS, GameLine, answer, reader, frameOf, localPage, nameOf, listed } = require("../tools/claude-link.js");
const Link = require("../assets/js/claude-link.js");
const Tools = require("../assets/js/claude-tools.js");

/** What a browser sends: masked frames. */
function masked(text, opcode, last) {
    const body = Buffer.from(text), mask = Buffer.from([7, 99, 200, 13]), head = frameOf(Buffer.alloc(body.length), opcode).subarray(0, body.length < 126 ? 2 : body.length < 65536 ? 4 : 10);
    if (!last) {
        head[0] &= 0x7f;
    }
    head[1] |= 0x80;
    return Buffer.concat([head, mask, body.map((b, i) => b ^ mask[i & 3])]);
}
/** Knocks at the door; answers with the socket and the first line of the reply. */
function knock(line, change) {
    const o = Object.assign({ key: line.key, origin: "file://", host: "127.0.0.1:" + line.port }, change);
    return new Promise((done) => {
        const socket = net.connect(line.port, "127.0.0.1", () => socket.write(`GET /?key=${o.key} HTTP/1.1\r\nHost: ${o.host}\r\n${o.origin ? "Origin: " + o.origin + "\r\n" : ""}Connection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`));
        socket.once("data", (data) => done({ socket, first: data.toString("latin1").split("\r\n")[0], text: data.toString("latin1") }));
    });
}

test("only the game on this computer gets in, and only with the key", async (t) => {
    const line = new GameLine();
    await line.ready;
    t.after(() => {
        line.release(); line.server.close(); if (line.socket) {
            line.socket.destroy();
        }
    });
    assert.equal(line.server.address().address, "127.0.0.1");
    for (const wrong of [{ key: "" }, { key: line.key.slice(1) }, { key: "x".repeat(line.key.length) }, { origin: "https://example.com" }, { origin: "https://localhost.example.com" }, { origin: null }, { host: "example.com:" + line.port }]) {
        const { first, socket } = await knock(line, wrong);
        assert.match(first, /403/, JSON.stringify(wrong));
        socket.destroy();
        assert.equal(line.socket, null);
    }
    const { text, socket } = await knock(line, {});
    assert.match(text, /101 Switching/);
    assert.match(text, /s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/);   // the example of the standard

    const asked = [];
    socket.on("data", (data) => {
        const n = data[1] < 126 ? 2 : 4, question = JSON.parse(data.subarray(n).toString());
        asked.push(question);
        /* The answer comes in pieces, like a large picture does. */
        const reply = JSON.stringify(question.tool === "game_look" ? { id: question.id, error: "not now" } : { id: question.id, result: { image: "data:image/jpeg;base64," + "A".repeat(200000), hour: 7 } });
        const all = Buffer.concat([masked(reply.slice(0, 90), 1, false), masked(reply.slice(90), 0, true)]);
        for (let i = 0; i < all.length; i += 7001) {
            socket.write(all.subarray(i, i + 7001));
        }
    });
    const /** @type {any} */ shot = await answer(line, { id: 1, method: "tools/call", params: { name: "game_screenshot", arguments: { width: 300 } } });
    assert.deepEqual(asked[0].input, { width: 300 });
    assert.equal(shot.result.content[0].data.length, 200000);
    assert.equal(shot.result.content[1].text, '{"hour":7}');
    const /** @type {any} */ no = await answer(line, { id: 2, method: "tools/call", params: { name: "game_look", arguments: {} } });
    assert.deepEqual([no.result.isError, no.result.content[0].text], [true, "not now"]);
    const /** @type {any} */ odd = await answer(line, { id: 3, method: "tools/call", params: { name: "delete_everything" } });
    assert.equal(odd.result.isError, true);
    assert.equal(asked.length, 2);
    /* A second window takes the place of the first, which is told so. */
    const told = new Promise((done) => {
        socket.removeAllListeners("data"); socket.once("data", done);
    });
    const second = await knock(line, {}), bye = await told;
    assert.deepEqual([bye[0], bye.readUInt16BE(2)], [0x88, 4000]);
    second.socket.destroy();
    socket.destroy();
});

test("the address lies in a file only the owner reads, and goes away again", async () => {
    const line = new GameLine();
    await line.ready;
    const [, address] = /** @type {RegExpExecArray} */ (/^InselAdventure\.ClaudeLink\.found\((.*)\);\n$/.exec(fs.readFileSync(file, "utf8")));
    assert.deepEqual(JSON.parse(address), [{ port: line.port, key: line.key, pid: process.pid, who: "Claude" }]);
    if (process.platform !== "win32") {
        assert.equal(fs.statSync(file).mode & 0o77, 0);
    }
    line.release();
    assert.equal(fs.existsSync(file), false);
    line.server.close();
    assert.match(fs.readFileSync(path.join(__dirname, "..", ".gitignore"), "utf8"), /^claude-link\.key\.js$/m);
});

test("several sessions stand in the file at once, and leave one by one", async () => {
    const one = new GameLine(), two = new GameLine();
    await Promise.all([one.ready, two.ready]);
    two.who = "Flauschi";
    two.claim();
    assert.deepEqual(listed().map((at) => at.who).sort(), ["Claude", "Flauschi"]);
    one.release();
    assert.deepEqual(listed().map((at) => at.who), ["Flauschi"]);
    two.release();
    assert.equal(fs.existsSync(file), false);
    one.server.close();
    two.server.close();
});

test("broken frames end the line", () => {
    assert.equal(reader(() => {})(frameOf("unmasked", 1)), false);
    const huge = Buffer.alloc(14); huge[0] = 0x81; huge[1] = 0xff; huge.writeBigUInt64BE(1n << 40n, 2);
    assert.equal(reader(() => {})(huge), false);
});

test("pages of this computer are told from others", () => {
    for (const origin of ["null", "file://", "http://localhost:8000", "http://127.0.0.1", "http://[::1]:3000"]) {
        assert.ok(localPage(origin), origin);
    }
    for (const origin of [undefined, "", "https://mojo2012.github.io", "http://127.0.0.1.example.com"]) {
        assert.ok(!localPage(origin), String(origin));
    }
    assert.ok(Link.atHome({ protocol: "file:", hostname: "" }) && Link.atHome({ protocol: "http:", hostname: "localhost" }));
    assert.ok(!Link.atHome({ protocol: "https:", hostname: "mojo2012.github.io" }));
});

test("the server introduces itself and the game knows every tool", async () => {
    const /** @type {any} */ hello = await answer(null, { id: 0, method: "initialize", params: { protocolVersion: "2025-03-26" } });
    assert.equal(hello.result.protocolVersion, "2025-03-26");
    assert.equal(await answer(null, { method: "notifications/initialized" }), undefined);
    assert.equal((await answer(null, { id: 1, method: "nonsense" }))?.error.code, -32601);
    const { tools } = /** @type {any} */ (await answer(null, { id: 2, method: "tools/list" })).result, source = fs.readFileSync(path.join(__dirname, "../assets/js/claude-tools.js"), "utf8");
    assert.equal(tools, TOOLS);
    for (const { name, inputSchema } of tools) {
        assert.match(source, new RegExp("\\b" + name + ": \\w"), name);
        assert.equal(inputSchema.type, "object");
    }
});

test("the sign in the game shows who introduced themselves", async () => {
    assert.equal(nameOf(" Flauschi "), "Flauschi");
    assert.equal(nameOf(""), "Claude");
    assert.equal(nameOf(undefined), "Claude");
    assert.equal(nameOf("x".repeat(60)).length, 40);
    const line = { who: "Claude", told: "", introduce() {
        this.told = this.who;
    }, claim() {} };
    await answer(line, { id: 0, method: "initialize", params: { clientInfo: { name: "Flauschi" } } });
    assert.deepEqual([line.who, line.told], ["Flauschi", "Flauschi"]);
    const de = fs.readFileSync(path.join(__dirname, "../assets/js/lang/de.js"), "utf8");
    const en = fs.readFileSync(path.join(__dirname, "../assets/js/lang/en.js"), "utf8");
    assert.match(de, /here: "\{who\} ist dabei"/);
    assert.match(en, /here: "\{who\} is here"/);
});

test("directions, times and the way back to the source are right", () => {
    assert.deepEqual([0, -Math.PI / 2, Math.PI / 2, 4 * Math.PI].map(Tools.headingOf), [0, 90, 270, 0]);
    assert.deepEqual([[0, -1], [1, 0], [0, 1], [-1, 0]].map(([x, z]) => Tools.wayTo(x, z)), [0, 90, 180, 270]);
    const times = Tools.timing([10, 10, 10, 90].map((gap) => ({ gap, logic: 2, draw: 3 })));
    assert.equal(times.fps, 33.3);
    assert.deepEqual([times.msPerPicture.median, times.msPerPicture.longest, times.processorMs.drawMedian], [10, 90, 3]);
    assert.equal(Tools.timing([]).fps, 0);
    assert.equal(Link.placesIn("Error\n at scene.add (file:///x/assets/js/claude-link.js:50:1)\n at a (file:///x/assets/js/crags.js:12:3)\n at b (file:///x/assets/js/game-app.js:7:1)\n at c (file:///x/assets/js/game-app.js:9:1)"), "crags.js:12 < game-app.js:7");
});
