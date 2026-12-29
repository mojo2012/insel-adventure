"use strict";
/*
 * Two real games in one browser play together: hosting, joining, taking over the
 * world, building, chat and leaving. The room service is replaced by messages
 * between the two pages. Needs: npm install --no-save playwright
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const KEY = "insel-adventure-save-v1";
/* Two islands are built at once, without a graphics card: on the machines of GitHub that
   alone takes one to two and a half minutes, depending on which one it is. */
const LOADING = 300000, ANSWER = 60000;   // ms at most until both are ready, until something happens in the room
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".css": "text/css" };

/** Stands in for PeerJS: the same calls, carried by a BroadcastChannel. */
function fakePeer() {
    class Emitter {
        constructor() {
            this.heard = {};
        }
        on(name, work) {
            (this.heard[name] = this.heard[name] || []).push(work);
        }
        emit(name, value) {
            (this.heard[name] || []).forEach((work) => work(value));
        }
    }
    const air = new BroadcastChannel("room"), peers = {};
    class Connection extends Emitter {
        constructor(own, peer) {
            super(); this.own = own; this.peer = peer; this.open = false;
        }
        tell(kind, data) {
            air.postMessage({ to: this.peer, from: this.own.id, kind, data });
        }
        send(data) {
            this.tell("data", data);
        }
        close() {
            if (!this.open) {
                return;
            } this.open = false; this.tell("close"); this.emit("close");
        }
    }
    class Peer extends Emitter {
        constructor(id) {
            super();
            this.id = typeof id === "string" ? id : "guest-" + Math.random().toString(36).slice(2);
            this.links = {}; peers[this.id] = this;
            setTimeout(() => this.emit("open", this.id), 20);
        }
        connect(to) {
            const link = this.links[to] = new Connection(this, to); link.tell("connect"); return link;
        }
        destroy() {
            Object.values(this.links).forEach((link) => link.close()); delete peers[this.id];
        }
        reconnect() {}
    }
    air.onmessage = ({ data: msg }) => {
        const peer = peers[msg.to];
        if (!peer) {
            return;
        }
        let link = peer.links[msg.from];
        if (msg.kind === "connect") {
            link = peer.links[msg.from] = new Connection(peer, msg.from);
            peer.emit("connection", link);
            link.open = true; link.tell("open"); link.emit("open");
        } else if (msg.kind === "open") {
            link.open = true; link.emit("open");
        } else if (msg.kind === "data") {
            link.emit("data", msg.data);
        } else if (link.open) {
            link.open = false; link.emit("close");
        }
    };
    addEventListener("pagehide", () => Object.values(peers).forEach((peer) => peer.destroy()));
    Object.defineProperty(window, "Peer", { value: Peer, writable: false });
}

const server = http.createServer((req, res) => {
    const file = path.join(ROOT, path.normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^\/$/, "/index.html"));
    fs.readFile(file, (error, data) => {
        res.writeHead(error ? 404 : 200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
        res.end(data);
    });
});

async function main() {
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    const url = "http://127.0.0.1:" + server.address().port + "/?graphics=low";
    const browser = await chromium.launch({ channel: process.env.SMOKE_CHANNEL || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
    const errors = [];
    const shared = await browser.newContext({ locale: "de-AT", viewport: { width: 320, height: 200 } });
    const open = async (name, save) => {
        const page = await shared.newPage();
        page.setDefaultTimeout(90000);
        page.on("pageerror", (e) => errors.push(name + ": " + (e.stack || e.message)));
        await page.addInitScript(fakePeer);
        /* Both pages share one storage, so each gets a save slot of its own. */
        await page.addInitScript(([key, own, content]) => {
            const { getItem, setItem, removeItem } = Storage.prototype, slot = (k) => k === key ? own : k;
            Storage.prototype.getItem = function (k) {
                return getItem.call(this, slot(k));
            };
            Storage.prototype.setItem = function (k, v) {
                return setItem.call(this, slot(k), v);
            };
            Storage.prototype.removeItem = function (k) {
                return removeItem.call(this, slot(k));
            };
            if (content && !localStorage.getItem(key)) {
                localStorage.setItem(key, content);
            }
        }, [KEY, KEY + "-" + name, save ? JSON.stringify(save) : null]);
        await page.goto(url);
        const from = Date.now();
        try {
            await page.waitForFunction(() => window.InselAdventureGame && document.getElementById("menuOverlay").classList.contains("open"), null, { polling: 100, timeout: LOADING });
        } catch (error) {
            const at = await page.evaluate(() => ["loadPct", "loadStep", "errBox"].map((id) => document.getElementById(id)?.textContent).join(" "));
            throw new Error(name + " is not ready after " + Math.round((Date.now() - from) / 1000) + " s, at: " + at + "\n" + errors.join("\n"), { cause: error });
        }
        console.log("ok " + name + " is loaded (" + ((Date.now() - from) / 1000).toFixed(1) + " s)");
        return page;
    };
    require("../assets/js/core.js");
    require("../assets/js/save-repository.js");
    const save = { v: globalThis.InselAdventure.SaveGameRepository.VERSION, islandSize: "normal", px: 0, pz: 0, day: 12, hour: 10, inv: {}, tools: {},
        furnaces: [[42, 6, 0.2, 100]], kilns: [[48, 6, 0.3, 0]], fires: [[0, 6]], chests: [[7, 6, 0.8, { stone: 3 }]] };
    const [host, guest] = await Promise.all([open("host", save), open("guest")]);
    const click = (page, id) => page.evaluate((id) => document.getElementById(id).click(), id);
    const text = (/** @type {any} */ page) => page.evaluate(() => document.getElementById("mpOverlay").textContent);
    const until = async (what, work) => {
        for (const from = Date.now(); Date.now() - from < ANSWER;) {
            if (await work()) {
                console.log("ok " + what); return;
            }
            await new Promise((done) => setTimeout(done, 200));
        }
        throw new Error(what + " did not happen\n" + errors.join("\n") + "\nhost: " + await text(host) + "\nguest: " + await text(guest));
    };

    await click(host, "btnMpHost");
    let code = null;
    await until("a room is open", async () => (code = ((await text(host)).match(/INSEL-[A-Z0-9]{4}/) || [])[0]) && /Du hostest/.test(await text(host)));
    await guest.evaluate((code) => {
        document.getElementById("mpCodeInput").value = code; document.getElementById("btnMpJoin").click();
    }, code);
    await until("the guest is in", async () => /Verbunden|Raum/.test(await text(guest)) && /ist beigetreten/.test(await text(host)));
    await guest.evaluate(() => {
        document.getElementById("mpChatInput").value = "Hallo Insel"; document.getElementById("btnMpChatSend").click();
    });
    await until("chat arrives", async () => /Hallo Insel/.test(await text(host)));
    // The line above the tool belt: Enter opens it, Enter sends.
    await guest.evaluate(() => {
        const enter = { key: "Enter", code: "Enter", bubbles: true, cancelable: true };
        document.getElementById("mpOverlay").classList.remove("open");
        document.body.dispatchEvent(new KeyboardEvent("keydown", enter));
        if (document.getElementById("chatForm").hidden) {
            throw new Error("the chat line stays shut");
        }
        document.getElementById("chatInput").value = "Zweite Nachricht";
        document.getElementById("chatForm").requestSubmit();
    });
    await until("the chat line sends", async () => /Zweite Nachricht/.test(await host.evaluate(() => document.getElementById("chatFeed").textContent)));
    await new Promise((done) => setTimeout(done, 2500));   // some steps and states of both
    const day = (page) => page.evaluate(() => document.body.innerText.match(/Tag (\d+)/)?.[1]);
    assert.equal(await day(guest), "12", "the guest lives in the host's time");
    await click(guest, "btnMpLeave");
    await click(guest, "btnMpLeave");   // asks once
    await until("the guest leaves", async () => /hat das Spiel verlassen/.test(await text(host)));
    assert.deepEqual(errors, []);
    console.log("multiplayer test passed");
    await browser.close();
}
main().then(() => process.exit(0), (error) => {
    console.error("multiplayer test FAILED\n" + (error.stack || error)); process.exit(1);
});
