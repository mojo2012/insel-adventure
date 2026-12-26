"use strict";
/*
 * Writes what the game draws by code as GLB files for Blender and others:
 *
 *   node tools/models/export.js well forge
 *
 * makes assets/models/drafts/well.glb ... Kinds are those of KINDS in
 * home-buildings.js. Named parts stay parts of their own, everything else becomes one
 * mesh per material. Lights, smoke and flames are left out. Needs: npm install
 * --no-save playwright
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..", ".."), OUT = path.join(ROOT, "assets", "models", "drafts");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, path.normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^\/$/, "/index.html"));
  fs.readFile(file, (error, data) => {
    res.writeHead(error ? 404 : 200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

/** Runs in the page: the model of a kind as base64, or null. */
async function convert(kind) {
  const THREE = window.THREE, IA = window.InselAdventure, { GLTFExporter, mergeGeometries, mergeVertices } = window.ModelExport;
  const game = window.InselAdventureGame, entry = game.buildingKinds[kind];
  if (!entry) return null;
  const source = entry.model({ x: game.state.px, z: game.state.pz, rot: 0, y: IA.Catalogs.buildings[kind].floor ? 0 : undefined }).group;
  source.position.set(0, 0, 0);
  source.scale.set(1, 1, 1);
  /* Texture coordinates as the game lays them, without the texture. */
  Object.getPrototypeOf(IA.PhotoScans.surfaces).dress.call({ coat() {} }, THREE, source);
  source.updateMatrixWorld(true);

  const materials = new Map();
  function materialOf(old) {
    const kindOf = old.userData.surface, color = old.color ? old.color.getHexString() : "888888";
    const key = [kindOf || "plain", color, old.roughness, old.side].join("-");
    if (!materials.has(key)) {
      const made = new THREE.MeshStandardMaterial({ color: old.color, roughness: old.roughness == null ? 1 : old.roughness, metalness: old.metalness || 0, side: old.side });
      made.name = (kindOf || "plain") + "-" + color;
      if (kindOf) made.userData.surface = kindOf;
      materials.set(key, made);
    }
    return key;
  }
  function flat(mesh, into, keepUv) {
    let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (!keepUv) g.deleteAttribute("uv");
    if (mesh.material.flatShading || !g.attributes.normal) g.computeVertexNormals();
    return g.applyMatrix4(new THREE.Matrix4().copy(into.matrixWorld).invert().multiply(mesh.matrixWorld));
  }
  function part(old) {
    const made = new THREE.Group(), lists = new Map();
    made.name = old.name || kind;
    if (old !== source) { made.position.copy(old.position); made.quaternion.copy(old.quaternion); }
    (function visit(o) {
      if (o.isMesh && o.visible && !o.material.isShaderMaterial) {
        const key = materialOf(o.material);
        if (!lists.has(key)) lists.set(key, []);
        lists.get(key).push(flat(o, old, o.material.userData.surface && old.name !== "foot"));
      }
      for (const child of o.children) {
        if (child.name) made.add(part(child));
        else if (!child.isLight && child.visible) visit(child);
      }
    })(old);
    for (const [key, list] of lists) {
      const mesh = new THREE.Mesh(mergeVertices(mergeGeometries(list), 1e-5), materials.get(key));
      mesh.name = made.name + "-" + mesh.material.name;
      made.add(mesh);
    }
    Object.assign(made.userData, old.userData);
    return made;
  }
  const bytes = new Uint8Array(await new GLTFExporter().parseAsync(part(source), { binary: true, onlyVisible: false }));
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

(async () => {
  const kinds = process.argv.slice(2);
  if (!kinds.length) throw new Error("which kinds? node tools/models/export.js well forge");
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    page.setDefaultTimeout(180000);
    await page.goto(`http://127.0.0.1:${server.address().port}/?graphics=low`);
    await page.waitForFunction(() => window.InselAdventureGame && !document.body.classList.contains("loading"), null, { polling: 300 });
    await page.addScriptTag({ path: path.join(__dirname, "gltf-exporter.min.js") });
    fs.mkdirSync(OUT, { recursive: true });
    for (const kind of kinds) {
      const text = await page.evaluate(convert, kind);
      if (!text) { console.error(kind + ": no such building"); process.exitCode = 1; continue; }
      const file = path.join(OUT, kind + ".glb");
      fs.writeFileSync(file, Buffer.from(text, "base64"));
      console.log(path.relative(ROOT, file), fs.statSync(file).size, "bytes");
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
