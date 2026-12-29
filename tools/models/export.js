"use strict";
/*
 * Writes the bare rock of a cave as a GLB file, to see it around the furniture in
 * Blender and other editors:
 *
 *   node tools/models/export.js cave1
 *
 * makes assets/scenes/drafts/cave1-rock.glb.
 * Needs: npm install --no-save playwright
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..", "..");
const ROCKS = path.join(ROOT, "assets", "scenes", "drafts");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
    const file = path.join(ROOT, path.normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^\/$/, "/index.html"));
    fs.readFile(file, (error, data) => {
        res.writeHead(error ? 404 : 200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
        res.end(data);
    });
});

/** Runs in the page: the rock of a cave as base64, or null. */
async function rockOf(id) {
    const THREE = window.THREE, { GLTFExporter, mergeVertices } = window.ModelExport;
    const cave = window.InselAdventureGame.caves.find((c) => c.place.id === id);
    if (!cave) {
        return null;
    }
    const shape = cave.root.children.find((o) => o.isMesh).geometry.clone();
    for (const name of Object.keys(shape.attributes)) {
        if (!["position", "normal"].includes(name)) {
            shape.deleteAttribute(name);
        }
    }
    const rock = new THREE.Mesh(mergeVertices(shape, 1e-4), new THREE.MeshStandardMaterial({ color: 0x837d72, roughness: 1 }));
    rock.name = id + "-rock";
    const bytes = new Uint8Array(await new GLTFExporter().parseAsync(rock, { binary: true }));
    let text = "";
    for (const byte of bytes) {
        text += String.fromCharCode(byte);
    }
    return btoa(text);
}

(async () => {
    const caves = process.argv.slice(2);
    if (!caves.length) {
        throw new Error("which caves? node tools/models/export.js cave1");
    }
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
    try {
        const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
        page.setDefaultTimeout(180000);
        await page.goto(`http://127.0.0.1:${server.address().port}/?graphics=low`);
        await page.waitForFunction(() => window.InselAdventureGame && !document.body.classList.contains("loading"), null, { polling: 300 });
        await page.addScriptTag({ path: path.join(__dirname, "gltf-exporter.min.js") });
        for (const id of caves) {
            const text = await page.evaluate(rockOf, id);
            if (!text) {
                console.error(id + ": no such cave"); process.exitCode = 1; continue;
            }
            const file = path.join(ROCKS, id + "-rock.glb");
            fs.mkdirSync(ROCKS, { recursive: true });
            fs.writeFileSync(file, Buffer.from(text, "base64"));
            console.log(path.relative(ROOT, file), fs.statSync(file).size, "bytes");
        }
    } finally {
        await browser.close();
        server.close();
    }
})().catch((error) => {
    console.error(error); process.exit(1);
});
