"use strict";
/*
 * Writes what the game draws by code as GLB files for Blender and others:
 *
 *   node tools/models/export.js fire hut
 *
 * makes assets/models/drafts/hut.glb ... Kinds are those of KINDS in
 * home-buildings.js. With the id of a cave, like cave1, it writes the bare rock to
 * assets/scenes/drafts/cave1-rock.glb, to see it around the furniture in the editor.
 * Named parts stay parts of their own and so does every stone, as
 * each has its own tint; everything else becomes one mesh per material. Lights, smoke
 * and flames are left out. Needs: npm install --no-save playwright
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..", "..");
const DRAFTS = path.join(ROOT, "assets", "models", "drafts"), ROCKS = path.join(ROOT, "assets", "scenes", "drafts");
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

  const materials = new Map(), shapes = new Map(), props = (m) => m.userData.built || (m.userData.surface ? { surface: m.userData.surface } : {});
  function materialOf(old) {
    const given = props(old), glow = old.emissive && old.emissive.getHex(), both = old.side === THREE.DoubleSide;
    const color = given.surface === "water" ? "2f6f7a" : old.color.getHexString(), rough = old.roughness == null ? 1 : old.roughness;
    const key = JSON.stringify([given, color, rough, both, glow]);
    if (!materials.has(key)) {
      const made = new THREE.MeshStandardMaterial({ color: new THREE.Color("#" + color), roughness: rough, metalness: 0, side: both ? THREE.DoubleSide : THREE.FrontSide });
      if (glow) made.emissive.setHex(glow);
      made.name = (glow ? "glow" : given.surface || "plain") + "-" + color;
      Object.assign(made.userData, given);
      materials.set(key, made);
    }
    return key;
  }
  /** The same shape only once, so that equal stones share one mesh. */
  function shared(geometry) {
    const key = ["position", "normal"].map((name) => [...geometry.attributes[name].array].map((v) => v.toFixed(4)).join()).join("|");
    if (!shapes.has(key)) shapes.set(key, geometry);
    return shapes.get(key);
  }
  function flat(mesh, into, keepUv) {
    let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (!keepUv) g.deleteAttribute("uv");
    if (mesh.material.side === THREE.BackSide) {
      for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) {
        const v = a.getComponent(i, k);
        a.setComponent(i, k, a.getComponent(i + 1, k));
        a.setComponent(i + 1, k, v);
      }
      g.computeVertexNormals();
    }
    if (mesh.material.flatShading || !g.attributes.normal) g.computeVertexNormals();
    return into === mesh ? g : g.applyMatrix4(new THREE.Matrix4().copy(into.matrixWorld).invert().multiply(mesh.matrixWorld));
  }
  function part(old) {
    const made = new THREE.Group(), lists = new Map();
    made.name = old.name || kind;
    if (old !== source) { made.position.copy(old.position); made.quaternion.copy(old.quaternion); made.scale.copy(old.scale); }
    let stones = 0;
    (function visit(o) {
      const surface = o.isMesh && props(o.material).surface;
      if (o.isMesh && o.visible && surface === "stone") {
        const stone = new THREE.Mesh(shared(mergeVertices(flat(o, o, false), 1e-5)), materials.get(materialOf(o.material)));
        new THREE.Matrix4().copy(old.matrixWorld).invert().multiply(o.matrixWorld).decompose(stone.position, stone.quaternion, stone.scale);
        stone.name = made.name + "-stone" + ++stones;
        made.add(stone);
      } else if (o.isMesh && o.visible && (surface === "water" || !o.material.isShaderMaterial)) {
        const key = materialOf(o.material);
        if (!lists.has(key)) lists.set(key, []);
        lists.get(key).push(flat(o, old, surface && old.name !== "foot"));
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

/** Runs in the page: the rock of a cave as base64, or null. */
async function rockOf(id) {
  const THREE = window.THREE, { GLTFExporter, mergeVertices } = window.ModelExport;
  const cave = window.InselAdventureGame.caves.find((c) => c.place.id === id);
  if (!cave) return null;
  const shape = cave.root.children.find((o) => o.isMesh).geometry.clone();
  for (const name of Object.keys(shape.attributes)) if (!["position", "normal"].includes(name)) shape.deleteAttribute(name);
  const rock = new THREE.Mesh(mergeVertices(shape, 1e-4), new THREE.MeshStandardMaterial({ color: 0x837d72, roughness: 1 }));
  rock.name = id + "-rock";
  const bytes = new Uint8Array(await new GLTFExporter().parseAsync(rock, { binary: true }));
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

(async () => {
  const kinds = process.argv.slice(2);
  if (!kinds.length) throw new Error("which kinds? node tools/models/export.js fire hut");
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    page.setDefaultTimeout(180000);
    await page.goto(`http://127.0.0.1:${server.address().port}/?graphics=low`);
    await page.waitForFunction(() => window.InselAdventureGame && !document.body.classList.contains("loading"), null, { polling: 300 });
    await page.addScriptTag({ path: path.join(__dirname, "gltf-exporter.min.js") });
    for (const kind of kinds) {
      const model = await page.evaluate(convert, kind), text = model || await page.evaluate(rockOf, kind);
      if (!text) { console.error(kind + ": no such building or cave"); process.exitCode = 1; continue; }
      const file = model ? path.join(DRAFTS, kind + ".glb") : path.join(ROCKS, kind + "-rock.glb");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(text, "base64"));
      console.log(path.relative(ROOT, file), fs.statSync(file).size, "bytes");
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
