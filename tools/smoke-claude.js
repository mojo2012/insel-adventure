"use strict";
/*
 * Starts the real game from its file with the debug mode on, starts the MCP
 * server the way Claude does, and goes through every tool. Needs, like
 * smoke.js: npm install --no-save playwright. --webgpu tries that renderer.
 */
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, ".."), WEBGPU = process.argv.includes("--webgpu");
const SHOTS = process.env.CLAUDE_SMOKE_SHOTS;   // a folder for the pictures

async function main() {
    const server = spawn(process.execPath, [path.join(__dirname, "claude-link.js")], { stdio: ["pipe", "pipe", "inherit"], cwd: os.tmpdir() });
    const open = new Map();
    let rest = "", count = 0;
    server.stdout.on("data", (chunk) => {
        const lines = (rest + chunk).split("\n");
        rest = lines.pop() || "";
        for (const line of lines) {
            const reply = JSON.parse(line); open.get(reply.id)(reply.result); open.delete(reply.id);
        }
    });
    const ask = (method, params) => new Promise((done) => {
        open.set(++count, done); server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: count, method, params }) + "\n");
    });
    const use = async (name, input) => {
        const from = Date.now(), result = await ask("tools/call", { name, arguments: input || {} });
        const text = result.content.find((c) => c.type === "text").text;
        console.log((result.isError ? "refused " : "ok ") + name + " (" + ((Date.now() - from) / 1000).toFixed(1) + " s)" + (process.argv.includes("--verbose") ? " " + text.slice(0, 3000) : ""));
        return { error: result.isError ? text : null, image: result.content.find((c) => c.type === "image"), data: result.isError ? null : name === "game_reload" ? text : JSON.parse(text) };
    };
    const good = async (name, input) => {
        const got = await use(name, input); assert.equal(got.error, null); return got.data;
    };

    const args = WEBGPU ? ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-features=Vulkan", "--use-vulkan=swiftshader", "--use-angle=vulkan", "--ignore-gpu-blocklist"] : ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"];
    const browser = await chromium.launch({ channel: process.env.SMOKE_CHANNEL || undefined, args });
    try {
        assert.equal((await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } })).serverInfo.name, "insel-adventure");
        const { tools } = await ask("tools/list"), left = new Set(tools.map((t) => t.name));
        const page = await browser.newPage({ locale: "de-AT", viewport: { width: 480, height: 300 } });
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.stack || e.message));
        /* Otherwise the game takes the software renderer for a computer without graphics card and draws a stamp. */
        await page.addInitScript(() => {
            const get = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (name) {
                return name === 37446 ? "Test card" : get.call(this, name);
            };
        });
        await page.addInitScript(() => {
            if (!localStorage.getItem("insel-adventure-settings-v1")) {
                localStorage.setItem("insel-adventure-settings-v1", JSON.stringify({ debug: true }));
            }
        });
        await page.goto(pathToFileURL(path.join(ROOT, "index.html")).href + "?graphics=low" + (WEBGPU ? "&renderer=webgpu" : ""));
        await page.waitForFunction(() => window.InselAdventureGame && document.getElementById("menuOverlay").classList.contains("open"), null, { polling: 100, timeout: 120000 });

        assert.match((await use("game_press", { actions: ["nonsense"] })).error, /No key/);
        assert.match((await use("game_look", { heading: 90 })).error, /game_start/);
        assert.equal((await good("game_state")).mode, "menu");
        const begun = await good("game_start");
        assert.equal(begun.mode, "playing");
        assert.equal(begun.graphics.renderer, WEBGPU ? "webgpu" : "webgl");
        assert.equal(await page.evaluate(() => document.getElementById("claudeNote").hidden), false);
        assert.equal((await good("game_look", { heading: 90, pitch: 10 })).heading, 90);
        const walked = await good("game_press", { actions: ["forward", "sprint"], seconds: WEBGPU ? 15 : 2 });
        assert.ok(walked.to.x > walked.from.x && walked.metres > (WEBGPU ? 0.05 : 0.5), JSON.stringify(walked));
        assert.equal((await good("game_press", { actions: ["inventory"] })).dialog, "inventory");
        assert.match((await good("game_state")).onScreen, /Inventar/);
        assert.equal((await good("game_press", { actions: ["escape"] })).dialog, null);
        const seen = await good("game_around", { radius: 60 });
        assert.ok(seen.found.length > 3);
        const under = (await good("game_point", { u: 0.5, v: 0.9 })).hits;
        assert.ok(under.length > 0);
        assert.match(under[0].madeBy, /^[\w-]+\.js:\d+/);
        const set = await good("game_set", { hour: 15, weather: "storm", quality: "low" });
        assert.equal(set.weather.label, "Gewitter");
        assert.ok(set.clock.hour >= 15);
        await good("game_set", { weather: "natural" });
        assert.match((await use("game_teleport", { place: "Nirgendwo" })).error, /There are/);
        const cave = await good("game_teleport", { place: "cave2" });
        assert.equal(cave.name, "cave2");
        const shot = await use("game_screenshot", { width: 400 });
        assert.equal(shot.image.mimeType, "image/jpeg");
        if (SHOTS) {
            fs.writeFileSync(path.join(SHOTS, "claude.jpg"), Buffer.from(shot.image.data, "base64"));
        }
        if (SHOTS) {
            await page.screenshot({ path: path.join(SHOTS, "page.png") });
        }
        assert.ok(shot.image.data.length > 4000);
        const speed = await good("game_performance", { seconds: 3 });
        assert.ok(speed.pictures > 0 && speed.triangles > 1000 && speed.fps > 0, JSON.stringify(speed));
        assert.deepEqual((await good("game_errors")).notes.filter((n) => n.kind === "error"), []);
        /* Changing the world: everything at once, back again, and what is taken away stays away after loading. */
        await good("game_teleport", { x: 60, z: 1440 });
        const there = await good("game_around", { radius: 60 }), one = (what) => there.found.find((f) => f.id && f.id.startsWith(what + ":"));
        const gone = ["tree", "forest", "gather", "boulder", "rock"].map(one).filter(Boolean).map((f) => f.id), { x, z } = there.from;
        assert.ok(gone.length >= 3, JSON.stringify(there));
        const wood = begun.inventory.wood;
        assert.match((await use("game_change", { changes: [{ do: "give", item: "wood", count: 7 }, { do: "give", item: "gold", count: 1 }] })).error, /Unknown item/);
        assert.equal((await good("game_state")).inventory.wood, wood);
        if (SHOTS) {
            await page.screenshot({ path: path.join(SHOTS, "before.png") });
        }
        const changed = await good("game_change", { why: "test", changes: /** @type {any[]} */ ([{ do: "give", item: "wood", count: 7 }, { do: "body", hunger: 50 }, { do: "build", kind: "chest", x: x + 3, z }, { do: "build", kind: "bed", x: x + 4, z: z + 3 }]).concat(gone.map((id) => ({ do: "remove", id }))) });
        assert.equal(changed.saved, true);
        if (SHOTS) {
            await page.screenshot({ path: path.join(SHOTS, "after.png") });
        }
        let now = await good("game_around", { radius: 60 });
        assert.ok(Math.hypot(now.from.x - x, now.from.z - z) < 1);
        assert.deepEqual(now.found.filter((f) => gone.includes(f.id)), []);
        const chest = now.found.find((f) => f.kind === "chest");
        await good("game_change", { changes: [{ do: "move", id: chest.id, x: x - 4, z, turn: 90 }] });
        now = await good("game_around", { radius: 60 });
        assert.deepEqual(now.found.filter((f) => f.kind === "chest").map((f) => Math.round(f.x - x)), [-4]);
        await good("game_undo");
        now = await good("game_around", { radius: 60 });
        assert.deepEqual(now.found.filter((f) => f.kind === "chest").map((f) => f.id), [chest.id]);
        assert.equal((await good("game_undo", { list: true })).backups.length, 2);
        const stays = (await good("game_state")).place;
        const again = await use("game_reload");
        assert.equal(again.error, null);
        const after = await good("game_state");
        assert.ok(Math.hypot(after.place.x - stays.x, after.place.z - stays.z) < 3);
        assert.equal(after.mode, "playing");
        assert.equal(after.inventory.wood, wood + 7);
        now = await good("game_around", { radius: 60 });
        assert.deepEqual(now.found.filter((f) => gone.includes(f.id)), []);
        assert.ok(now.found.some((f) => f.id === chest.id) && now.found.some((f) => f.kind === "bed"));
        await good("game_undo", { anyway: true });
        now = await good("game_around", { radius: 60 });
        assert.deepEqual(gone.filter((id) => !now.found.some((f) => f.id === id)), []);
        assert.ok(!now.found.some((f) => f.what === "building"));
        assert.equal((await good("game_state")).inventory.wood, wood);
        for (const name of ["game_change", "game_undo", "game_state", "game_start", "game_look", "game_press", "game_around", "game_point", "game_set", "game_teleport", "game_screenshot", "game_performance", "game_errors", "game_reload"]) {
            left.delete(name);
        }
        assert.deepEqual([...left], [], "tools without a check");
        /* Without the debug mode the game hangs up. */
        await page.evaluate(() => document.querySelector('[data-debug="off"]').click());
        await page.waitForFunction(() => document.getElementById("claudeNote").hidden, null, { timeout: 15000 });
        assert.deepEqual(errors, []);
        console.log("claude smoke test passed");
    } finally {
        await browser.close();
        server.stdin.end();
    }
}
main().catch((error) => {
    console.error(error); process.exitCode = 1;
});
