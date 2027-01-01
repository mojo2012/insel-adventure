"use strict";
/*
 * Reads a .glb file, takes a shape key and writes it again. Only for files with shapes
 * and bones, as they are in assets/models and assets/scenes, pictures in the file included: no animations.
 */
const fs = require("node:fs");

const WIDTHS = /** @type {Record<number, number>} */ ({ 5121: 1, 5123: 2, 5125: 4, 5126: 4 }), ITEMS = /** @type {Record<string, number>} */ ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 });

class GlbFile {
  /** @param {Buffer} file */
  constructor(file) {
    const length = file.readUInt32LE(12);
    this.json = JSON.parse(file.toString("utf8", 20, 20 + length));
    this.body = file.subarray(28 + length);
    /** Pictures in place of those in the file, by their buffer view. @type {Map<number, Buffer>} */
    this.pictures = new Map();
    if (this.json.animations) throw new Error("a file with animations");
  }
  /** @param {string} path */
  static open(path) { return new GlbFile(fs.readFileSync(path)); }

  /** The bytes of an accessor, one item after the other. @param {number} number */
  bytes(number) {
    const a = this.json.accessors[number];
    if (a.own) return /** @type {Buffer} */ (a.own);
    const view = this.json.bufferViews[a.bufferView], size = (WIDTHS[a.componentType] ?? 4) * (ITEMS[a.type] ?? 1);
    const from = (view.byteOffset || 0) + (a.byteOffset || 0), step = view.byteStride || size;
    if (step === size) return this.body.subarray(from, from + size * a.count);
    return Buffer.concat(Array.from({ length: a.count }, (_, i) => this.body.subarray(from + i * step, from + i * step + size)));
  }
  /** The numbers of an accessor, a list for every item. @param {number} number @returns {number[][]} */
  read(number) {
    const a = this.json.accessors[number], bytes = this.bytes(number), width = WIDTHS[a.componentType] ?? 4, items = ITEMS[a.type] ?? 1;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: items }, (_n, k) => {
      const at = (i * items + k) * width;
      return width === 1 ? bytes.readUInt8(at) : width === 2 ? bytes.readUInt16LE(at) : a.componentType === 5126 ? bytes.readFloatLE(at) : bytes.readUInt32LE(at);
    }));
  }
  /** The corners of the triangles of a shape, three for each. @param {any} shape @returns {number[]} */
  corners(shape) {
    return shape.indices == null ? Array.from({ length: this.json.accessors[shape.attributes.POSITION].count }, (_, i) => i) : this.read(shape.indices).flat();
  }

  /**
   * Gives a mesh the shape key of that name, in place of one it had; without moves it is taken away.
   * @param {any} mesh @param {string} name
   * @param {Float32Array[] | null} moves for every shape of the mesh how far its corners move: x, y, z one after the other
   */
  setKey(mesh, name, moves) {
    /** @type {string[]} */
    const names = mesh.extras?.targetNames || [], old = names.indexOf(name), at = old < 0 ? names.length : old;
    if (!moves && old < 0) return;
    mesh.primitives.forEach((/** @type {any} */ shape, /** @type {number} */ i) => {
      const move = moves?.[i], targets = shape.targets || [];
      if (move) {
        const ends = (/** @type {(a: number, b: number) => number} */ pick, /** @type {number} */ start) =>
          [0, 1, 2].map((k) => { let end = start; for (let n = k; n < move.length; n += 3) end = pick(end, move[n] ?? 0); return end; });
        const accessor = { own: Buffer.from(move.buffer, move.byteOffset, move.byteLength), componentType: 5126, count: move.length / 3, type: "VEC3", min: ends(Math.min, Infinity), max: ends(Math.max, -Infinity) };
        targets[at] = { POSITION: this.json.accessors.push(accessor) - 1 };
      } else targets.splice(at, 1);
      if (targets.length) shape.targets = targets; else delete shape.targets;
    });
    if (moves) names[at] = name; else names.splice(at, 1);
    if (names.length) { mesh.extras = { ...mesh.extras, targetNames: names }; mesh.weights = names.map(() => 0); return; }
    delete mesh.weights;
    delete mesh.extras.targetNames;
    if (!Object.keys(mesh.extras).length) delete mesh.extras;
  }

  /**
   * Puts an object of that name beside the others, in place of one there was.
   * @param {string} name @param {{ position: number[], normal: number[], index: number[] }} shape flat lists @param {number} material
   */
  setObject(name, { position, normal, index }, material) {
    const json = this.json, list = json.scenes[json.scene || 0].nodes, old = list.find((/** @type {number} */ i) => json.nodes[i].name === name);
    const numbers = (/** @type {number[]} */ values) => {
      const ends = (/** @type {(a: number, b: number) => number} */ pick, /** @type {number} */ start) => [0, 1, 2].map((k) => values.reduce((end, v, i) => i % 3 === k ? pick(end, Math.fround(v)) : end, start));
      const own = Buffer.from(Float32Array.from(values).buffer);
      return json.accessors.push({ own, componentType: 5126, count: values.length / 3, type: "VEC3", min: ends(Math.min, Infinity), max: ends(Math.max, -Infinity) }) - 1;
    };
    const attributes = { POSITION: numbers(position), NORMAL: numbers(normal) };
    const indices = json.accessors.push({ own: Buffer.from(Uint16Array.from(index).buffer), componentType: 5123, count: index.length, type: "SCALAR" }) - 1;
    const mesh = { name, primitives: [{ attributes, indices, material }] };
    if (old != null) json.meshes[json.nodes[old].mesh] = mesh;
    else list.push(json.nodes.push({ name, mesh: json.meshes.push(mesh) - 1 }) - 1);
  }

  /** The whole file again, without numbers nothing refers to any more. */
  pack() {
    const json = structuredClone({ ...this.json, accessors: [], bufferViews: [] });
    /** @type {Map<number, number>} */
    const now = new Map();
    /** @type {Buffer[]} */
    const parts = [];
    let size = 0;
    const keep = (/** @type {number} */ number, /** @type {number | undefined} */ target) => {
      const known = now.get(number);
      if (known != null) return known;
      const { own: _own, byteOffset: _offset, ...accessor } = this.json.accessors[number], bytes = this.bytes(number), gap = -bytes.length & 3;
      json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, ...(target ? { target } : {}) });
      const place = json.accessors.push({ ...accessor, bufferView: json.bufferViews.length - 1 }) - 1;
      parts.push(bytes, Buffer.alloc(gap));
      size += bytes.length + gap;
      now.set(number, place);
      return place;
    };
    const all = (/** @type {Record<string, number>} */ list) => { for (const name of Object.keys(list)) list[name] = keep(/** @type {number} */ (list[name]), 34962); };
    for (const mesh of json.meshes || []) for (const shape of mesh.primitives) {
      all(shape.attributes);
      (shape.targets || []).forEach(all);
      if (shape.indices != null) shape.indices = keep(shape.indices, 34963);
    }
    for (const skin of json.skins || []) if (skin.inverseBindMatrices != null) skin.inverseBindMatrices = keep(skin.inverseBindMatrices, undefined);
    for (const image of json.images || []) {
      if (image.bufferView == null) continue;
      const view = this.json.bufferViews[image.bufferView], from = view.byteOffset || 0, bytes = this.pictures.get(image.bufferView) || this.body.subarray(from, from + view.byteLength), gap = -bytes.length & 3;
      image.bufferView = json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length }) - 1;
      parts.push(bytes, Buffer.alloc(gap));
      size += bytes.length + gap;
    }
    json.buffers = [{ byteLength: size }];
    const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]);
    const start = Buffer.alloc(20), middle = Buffer.alloc(8);
    [0x46546C67, 2, 28 + head.length + size, head.length, 0x4E4F534A].forEach((v, i) => start.writeUInt32LE(v, i * 4));
    [size, 0x004E4942].forEach((v, i) => middle.writeUInt32LE(v, i * 4));
    return Buffer.concat([start, head, middle, ...parts]);
  }
  /** @param {string} path */
  save(path) { fs.writeFileSync(path, this.pack()); }
}

module.exports = { GlbFile };
