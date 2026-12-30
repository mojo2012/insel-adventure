"use strict";
/*
 * Starts the real game in a headless browser with a rich save, opens every
 * dialog, walks, uses the workplaces, joins the state of another player, saves,
 * reloads and compares. Fails on any error. Needs: npm install --no-save playwright
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const KEY = "insel-adventure-save-v1";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".css": "text/css" };

require("../assets/js/core.js");
require("../assets/js/save-repository.js");
const IA = globalThis.InselAdventure;

/** One of everything that can be built, in a wide row on dry ground. */
const ROW = {
    fires: [[0, 0]], huts: [[14, 0, 0.5, "hut"]], mats: [[24, 0, 1]], beds: [[30, 0, 1]], wells: [[36, 0, 0]],
    furnaces: [[42, 0, 0.2, 100]], kilns: [[48, 0, 0.3, 0]], forges: [[54, 0, 0.4, 0]], smokehouses: [[60, 0, 0.5, 0]],
    saltPans: [[66, 0, 0.6, 0]], cabinets: [[72, 0, 0.7, { wood: 4 }]], chests: [[7, 0, 0.8, { stone: 3 }]]
};
function richSave(x, z) {
    const save = { v: IA.SaveGameRepository.VERSION, islandSize: "normal", px: x, pz: z, day: 12, hour: 10, playTime: 5000,
        health: 90, hunger: 80, thirst: 80, stamina: 100, inv: {}, totals: { food: 3 }, starterKit: true, expansionKit: true, bandsawKit: true,
        farmingKit: true, netKit: true, panKit: true, tools: { equipped: "axe" }, felled: [[5, 270, 1, 0, null], [9, 271, 2, 0, null]], nodes: [[3, 200]],
        pruneCuts: { t12: [273] }, logbook: { notes: "Notiz", discoveries: [] }, waypoint: { x: 100, z: 50 } };
    for (const key of Object.keys(IA.GameState.create({ x: 0, z: 0 }, 0).inv)) {
        save.inv[key] = 9;
    }
    for (const tool of IA.Catalogs.toolOrder) {
        save.tools[tool] = true;
    }
    for (const key of Object.keys(ROW)) {
        save[key] = ROW[key].map((e) => [e[0] + x, e[1] + z + 6].concat(e.slice(2)));
    }
    return save;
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
    const page = await browser.newPage({ locale: "de-AT", viewport: { width: 480, height: 300 } });
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.stack || e.message));
    page.on("console", (m) => {
        if (m.type() === "error" && !/favicon|404/.test(m.text())) {
            errors.push(m.text());
        }
    });
    const spot = { x: 0, z: 0 };
    await page.addInitScript(([key, save]) => {
        if (!localStorage.getItem(key)) {
            localStorage.setItem(key, save);
        }
    }, [KEY, JSON.stringify(richSave(spot.x, spot.z))]);
    const step = async (name, work) => {
        const from = Date.now(), result = await work();
        const box = await page.evaluate(() => document.getElementById("errBox").textContent);
        if (box) {
            errors.push(box);
        }
        if (errors.length) {
            throw new Error(name + ":\n" + errors.join("\n"));
        }
        console.log("ok " + name + " (" + ((Date.now() - from) / 1000).toFixed(1) + " s)");
        return result;
    };
    const ready = () => page.waitForFunction(() => window.InselAdventureGame && document.getElementById("menuOverlay").classList.contains("open"), null, { polling: 100 });
    const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "null"), KEY);
    const start = () => page.evaluate(() => document.getElementById("btnStart").click());
    /** Everything a save holds that must not change by itself. */
    const lasting = (s) => Object.fromEntries(Object.keys(ROW).concat("inv", "tools", "totals", "felled", "pruneCuts", "logbook", "waypoint", "knownItems")
        .map((key) => [key, key === "furnaces" ? s[key].map((e) => e.slice(0, 3)) : s[key]]));

    await step("loads a rich save", async () => {
        await page.goto(url); await ready();
    });
    const first = await step("starts and saves", async () => {
        await start(); await page.waitForTimeout(500); return saved();
    });
    for (const key of Object.keys(ROW)) {
        assert.equal(first[key].length, 1, key + " kept");
    }
    assert.ok(first.felled.length > 0);
    assert.equal(first.inv.wood, 9);
    assert.deepEqual(first.pruneCuts, { t12: [273] });

    await step("walks and opens every dialog", async () => {
        await page.keyboard.down("w"); await page.waitForTimeout(700); await page.keyboard.up("w");
        for (const key of ["m", "l", "i", "b"]) {
            await page.keyboard.press(key); await page.waitForTimeout(350);
            assert.ok(await page.evaluate(() => document.body.dataset.dialog || document.body.className), key);
            await page.keyboard.press(key); await page.waitForTimeout(150);
        }
        await page.evaluate(() => {
            const g = window.InselAdventureGame; g.toggleBuild(true);
        });
        for (const tab of await page.$$eval("#buildTabs button, [data-buildtab]", (l) => l.map((_, i) => i))) {
            await page.evaluate((i) => document.querySelectorAll("#buildTabs button, [data-buildtab]")[i].click(), tab);
            await page.waitForTimeout(120);
        }
        await page.evaluate(() => window.InselAdventureGame.toggleBuild(false));
    });

    const dialog = () => page.evaluate(() => document.body.dataset.dialog);
    await step("Esc closes a dialog, and opens the settings when there is none", async () => {
        const press = async (/** @type {string} */ key) => {
            await page.keyboard.press(key); await page.waitForTimeout(250);
            return dialog();
        };
        for (const [key, name] of Object.entries({ m: "map", l: "logbook", i: "inventory", b: "build" })) {
            assert.equal(await press(key), name);
            assert.equal(await press("Escape"), "", "Esc closes " + name);
        }
        assert.equal(await press("Escape"), "settings");
        assert.equal(await press("Escape"), "");
        /* With the mouse captured the browser only takes the mouse away, the key never arrives. */
        await page.mouse.click(300, 170, { button: "middle" });
        await page.waitForFunction(() => document.pointerLockElement, null, { timeout: 10000 });
        await page.evaluate(() => document.exitPointerLock());
        await page.waitForFunction(() => document.body.dataset.dialog === "settings", null, { timeout: 10000 });
        await page.waitForTimeout(600);   // a key right after it counts as the same Esc
        assert.equal(await press("Escape"), "");
    });

    const prompts = await step("stands at every workplace", async () => {
        const seen = {};
        for (const key of Object.keys(ROW)) {
            const at = first[key][0];
            await page.evaluate(([x, z]) => {
                const s = window.InselAdventureGame.state;
                s.px = x; s.pz = z - 2.4; s.py = window.InselAdventureGame.groundH(s.px, s.pz); s.face = 0; s.yaw = Math.PI;
            }, at);
            await page.waitForTimeout(400);
            seen[key] = await page.evaluate(() => document.getElementById("prompt").textContent);
            await page.keyboard.press("e"); await page.waitForTimeout(250);
            /* Esc closes what E has opened; with nothing open it would bring up the settings. */
            if (await dialog()) {
                await page.keyboard.press("Escape"); await page.waitForTimeout(100);
            }
        }
        return seen;
    });
    if (process.argv.includes("--verbose")) {
        console.log(prompts);
    }
    for (const [key, word] of /** @type {[string, RegExp][]} */ ([["furnaces", /Schmelzofen/], ["kilns", /Köhlerei/], ["forges", /Schmiede/], ["smokehouses", /Räucherofen/],
        ["saltPans", /Salzsiedepfanne/], ["cabinets", /Schrank/], ["chests", /Kiste/]])) {
        assert.match(prompts[key], word);
    }

    const before = await step("saves when leaving", async () => {
        await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
        return saved();
    });
    const after = await step("loads its own save again", async () => {
        await page.reload(); await ready(); await start(); await page.waitForTimeout(300);
        return saved();
    });
    assert.deepEqual(lasting(after), lasting(before));
    await step("restarts", async () => {
        await page.evaluate(() => {
            document.getElementById("btnRestart").click(); document.getElementById("btnRestartConfirm").click();
        });
        await page.waitForFunction(() => window.InselAdventureGame.state.day === 1 && window.InselAdventureGame.state.mode === "playing");
        await page.waitForTimeout(500);
    });
    const fresh = await saved();
    for (const key of Object.keys(ROW)) {
        assert.equal(fresh[key].length, 0, key + " gone after a restart");
    }
    await browser.close();
}

main().then(() => {
    server.close(); console.log("smoke test passed"); process.exit(0);
},
(error) => {
    console.error("smoke test FAILED\n" + (error.stack || error)); process.exit(1);
});
