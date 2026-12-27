"use strict";
/*
 * Writes the shape key "far" into crowns and fronds of assets/models/nature:
 *
 *   node tools/models/far.js              all of them
 *   node tools/models/far.js tree-crown   only this one
 *
 * It is what the leaves become with the distance: most shrink to a point, the others
 * grow wider in their places, inside the same outline. The game follows it little by
 * little (tree-fading.js), so nobody sees a change. It can be edited in Blender like
 * any shape key; this tool then would write over it. Run it after changing the leaves
 * of a crown, and tools/models/pack.js afterwards.
 */
const fs = require("node:fs");
const path = require("node:path");

const DIR = path.join(__dirname, "..", "..", "assets", "models", "nature");
/** keep: cards of leaves that stay; wider: how much they grow; light: brightness then, so that it looks the same. */
/** @type {Record<string, { keep: number, wider: number, light: number }>} */
const CROWNS = {
  "tree-crown": { keep: 62, wider: 1.34, light: 0.90 },
  "tree-crown-big": { keep: 180, wider: 1.6, light: 0.88 },
  "birch-crown": { keep: 36, wider: 1.36, light: 0.99 },
  "willow-crown": { keep: 34, wider: 1.5, light: 1 },
  "pine-crown": { keep: 46, wider: 1.4, light: 1 },
  "shrub": { keep: 30, wider: 1.3, light: 1 },
  "palm-frond": { keep: 24, wider: 1.9, light: 1 }
};
const CARD = 10;   // corners of the largest card of leaves; pieces with more are core or stem

/** @typedef {[number, number, number]} Point */
/** @typedef {{ rows: number[][], middle: Point, far: number, light: number, taken: boolean }} Card */

/** @param {number[][]} points @returns {Point} */
function middleOf(points) {
  const sum = (/** @type {number} */ k) => points.reduce((all, p) => all + (p[k] ?? 0), 0) / points.length;
  return [sum(0), sum(1), sum(2)];
}
/** The pieces of a shape that hang together: lists of corners. @param {number[]} index @param {number} count */
function pieces(index, count) {
  const root = Array.from({ length: count }, (_, i) => i);
  /** @param {number} a */
  const find = (a) => { let r = a; while (root[r] !== r) r = root[r] ?? r; root[a] = r; return r; };
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) root[find(index[i] ?? 0)] = find(index[i + k] ?? 0);
  /** @type {Map<number, number[]>} */
  const groups = new Map();
  for (let i = 0; i < count; i++) { const r = find(i), list = groups.get(r); if (list) list.push(i); else groups.set(r, [i]); }
  return [...groups.values()];
}
/**
 * How far every corner moves: x, y, z one after the other.
 * @param {{ position: number[][], uv: number[][], color: number[][], index: number[] }} shape
 * @param {number} keep @param {number} wider
 */
function farther(shape, keep, wider) {
  const { position, uv, color, index } = shape, moved = new Float32Array(position.length * 3);
  const at = (/** @type {number} */ c) => position[c] ?? [0, 0, 0];
  const out = (/** @type {number[]} */ p) => Math.hypot(p[0] ?? 0, p[2] ?? 0), up = (/** @type {number[]} */ p) => p[1] ?? 0;
  const put = (/** @type {number} */ c, /** @type {number[]} */ to) => at(c).forEach((v, k) => { moved[c * 3 + k] = (to[k] ?? 0) - v; });
  /** @type {Card[]} */
  const cards = [];
  for (const corners of pieces(index, position.length)) {
    if (corners.length > CARD) continue;
    /* Rows from the stalk to the tip. */
    /** @type {Map<number, number[]>} */
    const rows = new Map();
    for (const c of corners) { const v = Math.round((uv[c]?.[1] ?? 0) * 500), row = rows.get(v); if (row) row.push(c); else rows.set(v, [c]); }
    cards.push({
      rows: [...rows.values()], middle: middleOf(corners.map(at)), far: Infinity, taken: false,
      light: 0.6 + corners.reduce((sum, c) => sum + (color[c]?.[1] ?? 1), 0) / corners.length
    });
  }
  /* Always the card furthest from all that are taken, the outermost first; dark ones inside are hidden anyway. */
  /** @type {Card | null} */
  let next = cards.reduce((best, card) => Math.hypot(...card.middle) > Math.hypot(...best.middle) ? card : best);
  for (let n = Math.min(keep, cards.length); n > 0 && next; n--) {
    /** @type {Card} */
    const card = next;
    card.taken = true;
    const corners = card.rows.flat(), before = corners.map(at), square = corners.length === 4;
    const bigger = card.rows.flatMap((row) => {
      const mid = middleOf(row.map(at));
      return row.map((c) => at(c).map((v, k) => v + (v - (mid[k] ?? 0)) * (wider - 1) + (square ? ((mid[k] ?? 0) - (card.middle[k] ?? 0)) * (wider - 1) : 0)));
    });
    /* No card reaches further out than it did. */
    const most = (/** @type {number[][]} */ list, /** @type {(p: number[]) => number} */ f) => Math.max(...list.map(f));
    const over = Math.max(0, most(bigger, out) - most(before, out)), away = out(card.middle) || 1;
    const high = Math.max(0, most(bigger, up) - most(before, up)), low = Math.max(0, most(bigger, (p) => -up(p)) - most(before, (p) => -up(p)));
    const shift = [-card.middle[0] / away * over, card.middle[1] > 0 ? -high : low, -card.middle[2] / away * over];
    corners.forEach((c, i) => put(c, (bigger[i] ?? []).map((v, k) => v + (shift[k] ?? 0))));
    next = null;
    for (const other of cards) {
      if (other.taken) continue;
      other.far = Math.min(other.far, Math.hypot(...other.middle.map((v, k) => v - (card.middle[k] ?? 0))));
      if (!next || other.far * other.light > next.far * next.light) next = other;
    }
  }
  for (const card of cards) if (!card.taken) for (const c of card.rows.flat()) put(c, card.middle);
  return moved;
}

const WIDTHS = /** @type {Record<number, number>} */ ({ 5121: 1, 5123: 2, 5125: 4, 5126: 4 }), ITEMS = /** @type {Record<string, number>} */ ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 });
/** The file with its key. @param {Buffer} file @param {{ keep: number, wider: number, light: number }} how */
function withFar(file, how) {
  const length = file.readUInt32LE(12), json = JSON.parse(file.toString("utf8", 20, 20 + length)), body = file.subarray(28 + length);
  if (json.meshes.length !== 1 || json.meshes[0].primitives.length !== 1) throw new Error("only one mesh of one material can have the key");
  const mesh = json.meshes[0], shape = mesh.primitives[0];
  /** @param {number} number @returns {number[][]} */
  const read = (number) => {
    const a = json.accessors[number], view = json.bufferViews[a.bufferView], width = WIDTHS[a.componentType] ?? 4, items = ITEMS[a.type] ?? 1;
    const from = (view.byteOffset || 0) + (a.byteOffset || 0), stride = view.byteStride || width * items;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: items }, (_n, k) => {
      const place = from + i * stride + k * width;
      return width === 1 ? body.readUInt8(place) : width === 2 ? body.readUInt16LE(place) : a.componentType === 5126 ? body.readFloatLE(place) : body.readUInt32LE(place);
    }));
  };
  const moved = farther({ position: read(shape.attributes.POSITION), uv: read(shape.attributes.TEXCOORD_0), color: read(shape.attributes.COLOR_0), index: read(shape.indices).flat() }, how.keep, how.wider);
  const low = [0, 1, 2].map((k) => moved.reduce((m, v, i) => i % 3 === k ? Math.min(m, v) : m, Infinity)), high = [0, 1, 2].map((k) => moved.reduce((m, v, i) => i % 3 === k ? Math.max(m, v) : m, -Infinity));
  let data = body.subarray(0, json.buffers[0].byteLength);
  const bytes = Buffer.from(moved.buffer), old = (mesh.extras?.targetNames || []).indexOf("far");
  if (old < 0) {
    data = Buffer.concat([data, Buffer.alloc(-data.length & 3), bytes]);
    json.bufferViews.push({ buffer: 0, byteOffset: data.length - bytes.length, byteLength: bytes.length, target: 34962 });
    json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5126, count: moved.length / 3, type: "VEC3", min: low, max: high });
    shape.targets = [...(shape.targets || []), { POSITION: json.accessors.length - 1 }];
    mesh.extras = { ...mesh.extras, targetNames: [...(mesh.extras?.targetNames || []), "far"] };
    mesh.weights = shape.targets.map(() => 0);
  } else {
    const a = json.accessors[shape.targets[old].POSITION], view = json.bufferViews[a.bufferView];
    data = Buffer.from(data);
    bytes.copy(data, (view.byteOffset || 0) + (a.byteOffset || 0));
    a.min = low; a.max = high;
  }
  mesh.extras.farLight = how.light;
  json.buffers[0].byteLength = data.length;
  const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]), rest = Buffer.concat([data, Buffer.alloc(-data.length & 3)]);
  const start = Buffer.alloc(20), middle = Buffer.alloc(8);
  [0x46546C67, 2, 28 + head.length + rest.length, head.length, 0x4E4F534A].forEach((v, i) => start.writeUInt32LE(v, i * 4));
  [rest.length, 0x004E4942].forEach((v, i) => middle.writeUInt32LE(v, i * 4));
  return Buffer.concat([start, head, middle, rest]);
}

module.exports = { withFar, CROWNS, DIR };
if (require.main === module) {
  const asked = process.argv.slice(2);
  for (const name of asked.length ? asked : Object.keys(CROWNS)) {
    const how = CROWNS[name], file = path.join(DIR, name + ".glb");
    if (!how) throw new Error(`${name} has no line in the table of tools/models/far.js`);
    fs.writeFileSync(file, withFar(fs.readFileSync(file), how));
    console.log(name, fs.statSync(file).size, "bytes");
  }
}
