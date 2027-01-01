"use strict";
/*
 * A file as phones get it: every shape that has the shape key "far" is that simpler shape, and
 * nothing else. The .glb file stays as it is; pack.js writes what comes out here into
 * models-light.js and scenes-light.js, see assets/js/light-edition.js. Crowns (farLight) and the
 * figure keep both, for the game blends the one into the other close by.
 */
const crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");
const { GlbFile } = require("./glb-file.js");

/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "..", "assets", file));
asset("three.min.js");
const THREE = /** @type {any} */ (globalThis).THREE, FarShapes = asset("js/far-shapes.js");

const KEY = "far", PICTURES = path.join(__dirname, "light-pictures"), NAME = 16;   // letters of the name of a small picture
const ARRAYS = /** @type {Record<number, any>} */ ({ 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array });
const ITEMS = /** @type {Record<string, number>} */ ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 });
/** Names of the attributes in the file and in Three.js. @type {Record<string, string>} */
const NAMES = { POSITION: "position", NORMAL: "normal", TEXCOORD_0: "uv", COLOR_0: "color", JOINTS_0: "skinIndex", WEIGHTS_0: "skinWeight" };

/** The simpler shape of one shape of a mesh in the place of the whole one. @param {any} glb @param {any} shape @param {number} far number of its key */
function simpler(glb, shape, far) {
  const { json } = glb, whole = new THREE.BufferGeometry();
  const attribute = (/** @type {number} */ number) => {
    const a = json.accessors[number];
    return new THREE.BufferAttribute(ARRAYS[a.componentType].from(glb.read(number).flat()), ITEMS[a.type]);
  };
  const inFile = (/** @type {string} */ name) => NAMES[name] || name.toLowerCase();
  for (const name of Object.keys(shape.attributes)) whole.setAttribute(inFile(name), attribute(shape.attributes[name]));
  if (shape.indices != null) whole.setIndex(attribute(shape.indices));
  whole.morphAttributes.position = [attribute(shape.targets[far].POSITION)];
  const mesh = new THREE.Mesh(whole);
  mesh.morphTargetDictionary = { far: 0 };
  const made = FarShapes.of(THREE, FarShapes.take(mesh).geometry);
  const store = (/** @type {any} */ from, /** @type {number} */ like) => {
    const { componentType, type } = json.accessors[like], list = ARRAYS[componentType].from(from.array), ends = { min: new Array(from.itemSize).fill(Infinity), max: new Array(from.itemSize).fill(-Infinity) };
    list.forEach((/** @type {number} */ v, /** @type {number} */ i) => {
      const k = i % from.itemSize;
      ends.min[k] = Math.min(ends.min[k], v); ends.max[k] = Math.max(ends.max[k], v);
    });
    return json.accessors.push({ own: Buffer.from(list.buffer), componentType, type, count: from.count, ...ends }) - 1;
  };
  const attributes = Object.fromEntries(Object.keys(shape.attributes).map((name) => [name, store(made.attributes[inFile(name)], shape.attributes[name])]));
  const index = made.index, number = index.count && json.accessors.push({ own: Buffer.from(Uint16Array.from(index.array).buffer), componentType: 5123, type: "SCALAR", count: index.count }) - 1;
  return number ? { attributes, indices: number } : null;
}

/** The small picture tools/light-pictures.py has made of one. @param {Buffer} whole @param {{ name?: string, mimeType: string }} image */
function smallPicture(whole, image) {
  const name = crypto.createHash("sha1").update(whole).digest("hex").slice(0, NAME) + "." + image.mimeType.split("/")[1], file = path.join(PICTURES, name);
  if (!fs.existsSync(file)) throw new Error(`no small picture of ${image.name}: run python3 tools/light-pictures.py`);
  return fs.readFileSync(file);
}

/** @param {Buffer} file a .glb file @returns {Buffer} */
function light(file) {
  const glb = new GlbFile(file), { json } = glb, keepsBoth = new Set();
  for (const node of json.nodes) if (node.mesh != null && (node.extras?.farLight || json.meshes[node.mesh].extras?.farLight)) keepsBoth.add(node.mesh);
  /** @type {Map<string, any>} */
  const known = new Map();
  let changed = false;
  for (const image of json.images || []) {
    const view = json.bufferViews[image.bufferView], from = view.byteOffset || 0, small = smallPicture(glb.body.subarray(from, from + view.byteLength), image);
    glb.pictures.set(image.bufferView, small);
    changed = true;
  }
  json.meshes?.forEach((/** @type {any} */ mesh, /** @type {number} */ number) => {
    const far = (mesh.extras?.targetNames || []).indexOf(KEY);
    if (far < 0 || keepsBoth.has(number)) return;
    for (const shape of mesh.primitives) {
      const key = JSON.stringify([shape.attributes, shape.indices, shape.targets[far]]);
      if (!known.has(key)) known.set(key, simpler(glb, shape, far));
      const made = known.get(key);
      if (made) Object.assign(shape, made);
    }
    glb.setKey(mesh, KEY, null);
    changed = true;
  });
  return changed ? glb.pack() : file;
}

module.exports = { light };
