/**
 * Insel Adventure - simpler shapes for things further away.
 *
 * What a thing looks like from afar is in its own file: the shape key "far" (written by
 * tools/models/far.js, or by hand in Blender). There most corners lie on others, so most
 * triangles have no area. Drawn is the shape without those, from where the difference is
 * about a pixel. Crowns of trees are different, see crown-levels.js.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const FLATTER = 0.1;   // a triangle whose light was more fitting by this gets its own, so that hewn stone stays flat

    const CORNERS = 3;   // of a triangle

    /** The key of every shape that has one, how far its corners move. @type {WeakMap<any, any>} */
    const keys = new WeakMap();
    /** Simpler shape of every shape that was asked for. @type {WeakMap<any, any>} */
    const known = new WeakMap();

    /**
     * Takes the keys out of the shapes of a file that was just read, else Three.js would
     * work them into every picture and every size. Crowns (farLight) keep theirs.
     * @param {any} root
     */
    function take(root) {
        root.traverse(function (/** @type {any} */ o) {
            const number = o.isMesh && o.morphTargetDictionary && o.morphTargetDictionary.far;
            if (typeof number !== "number" || o.userData.farLight) {
                return;
            }
            const list = o.geometry.morphAttributes.position;
            if (list) {
                keys.set(o.geometry, list[number]); o.geometry.morphAttributes = {}; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere();
            }
            o.morphTargetDictionary = o.morphTargetInfluences = undefined;
        });
        return root;
    }
    /** A copy with the same corners has the same key. @param {any} copy @param {any} geometry */
    function pass(copy, geometry) {
        const key = keys.get(geometry);
        if (key) {
            keys.set(copy, key);
        }
    }

    /**
     * The number of the patch every corner belongs to: corners that triangles join, without those that only lie in the same place.
     * @param {any} index @param {number} count
     */
    function patches(index, count) {
        const first = Uint32Array.from({ length: count }, function (_, c) {
            return c;
        });
        function find(/** @type {number} */ c) {
            let end = c;
            while (first[end] !== end) {
                end = first[end] ?? end;
            }
            first[c] = end;
            return end;
        }
        for (let i = 0; index && i < index.count; i++) {
            first[find(index.getX(i))] = find(index.getX(i - i % CORNERS));   // each to the first of its triangle
        }
        return first.map(find);
    }

    /** @param {any} THREE @param {any} geometry @param {any} key */
    function reached(THREE, geometry, key) {
        const at = geometry.attributes.position, normal = geometry.attributes.normal, index = geometry.index, count = at.count;
        /** @type {number} */
        let c = 0;
        const box = new THREE.Box3().setFromBufferAttribute(at), size = box.getSize(new THREE.Vector3()), wide = Math.max(size.x, size.y, size.z) || 1;
        /* Packed files are exact to a 65,000th of the size. */
        const still = wide / 16000, cell = wide / 6000;
        const place = new Float32Array(count * 3), moves = new Uint8Array(count);
        /** @type {Map<number, number[]>} corners that stay, by the box they lie in; two boxes may share a number */
        const cells = new Map(), wideCell = cell * 8;
        function cellOf(/** @type {number} */ v) {
            return Math.floor(v / wideCell);
        }
        function numberOf(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) {
            return Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
        }
        for (c = 0; c < count; c++) {
            let dx = key.getX(c), dy = key.getY(c), dz = key.getZ(c);
            if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > still * 2) {
                moves[c] = 1;
            } else {
                dx = dy = dz = 0;
            }
            place[c * 3] = at.getX(c) + dx; place[c * 3 + 1] = at.getY(c) + dy; place[c * 3 + 2] = at.getZ(c) + dz;
            if (moves[c]) {
                continue;
            }
            const name = numberOf(cellOf(place[c * 3] || 0), cellOf(place[c * 3 + 1] || 0), cellOf(place[c * 3 + 2] || 0)), list = cells.get(name);
            if (list) {
                list.push(c);
            } else {
                cells.set(name, [c]);
            }
        }
        /** All corners that stay where this one lies, itself too. */
        function placed(/** @type {number} */ c) {
            const x = place[c * 3] || 0, y = place[c * 3 + 1] || 0, z = place[c * 3 + 2] || 0, all = [c];
            for (let i = cellOf(x - cell); i <= cellOf(x + cell); i++) {
                for (let j = cellOf(y - cell); j <= cellOf(y + cell); j++) {
                    for (let l = cellOf(z - cell); l <= cellOf(z + cell); l++) {
                        (cells.get(numberOf(i, j, l)) || []).forEach(function (o) {
                            if (o !== c && Math.abs((place[o * 3] || 0) - x) < cell && Math.abs((place[o * 3 + 1] || 0) - y) < cell && Math.abs((place[o * 3 + 2] || 0) - z) < cell) {
                                all.push(o);
                            }
                        });
                    }
                }
            }
            return all;
        }
        /** @type {number[][]} */
        const there = [], /** @type {number[]} */ corners = [], /** @type {[number, number[] | null][]} corner of the file, and its light if that is another */ used = [];
        const uv = geometry.attributes.uv, round = geometry.userData.farRound;   // round: a trunk stays round to the light, however few its sides
        /* On a body in clothes a corner takes its spot in the picture from its own patch, however close the next one lies. */
        const patch = uv && geometry.attributes.skinIndex ? patches(index, count) : null;
        const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), corner = new THREE.Vector3(), other = new THREE.Vector3(), skin = !!geometry.attributes.skinIndex, known = new Map(), total = index ? index.count : count;
        for (let i = 0; i < total; i += 3) {
            const t = [0, 1, 2].map(function (k) {
                return index ? index.getX(i + k) : i + k;
            });
            a.fromArray(place, (t[0] || 0) * 3); b.fromArray(place, (t[1] || 0) * 3).sub(a); d.fromArray(place, (t[2] || 0) * 3).sub(a);
            if (b.length() < cell || d.length() < cell || b.distanceTo(d) < cell) {
                continue;
            }
            const out = b.cross(d).normalize();
            const flat = side.fromBufferAttribute(at, t[1]).sub(corner.fromBufferAttribute(at, t[0])).cross(other.fromBufferAttribute(at, t[2]).sub(corner)).normalize();
            t.forEach(function (c) {
                /* Of the corners in one place the one whose light fits this triangle, for the edges
                   of a stone stay sharp; texture, paint and bones are right there as well. */
                let best = c, like = -Infinity, apart = Infinity;
                (there[c] || (there[c] = placed(c))).forEach(function (o) {
                    if (patch && patch[o] !== patch[c]) {
                        return;
                    }
                    const same = normal.getX(o) * out.x + normal.getY(o) * out.y + normal.getZ(o) * out.z - (moves[o] ? 1 : 0) + (o === c ? 0.02 : 0);
                    /* Where the ends of a texture meet, two are alike but for their place in it. */
                    const way = uv ? Math.abs(uv.getX(o) - uv.getX(c)) + Math.abs(uv.getY(o) - uv.getY(c)) : 0;
                    if (same > like + 0.02 || same > like - 0.02 && way < apart - 0.001 || same > like && way <= apart + 0.001) {
                        like = same; best = o; apart = way;
                    }
                });
                const fits = like + (moves[best] ? 1 : 0) - (best === c ? 0.02 : 0), was = normal.getX(c) * flat.x + normal.getY(c) * flat.y + normal.getZ(c) * flat.z;
                const bent = !skin && !round && fits < was - FLATTER, key = best + (bent ? "|" + [out.x, out.y, out.z].map(function (v) {
                    return Math.round(v * 20);
                }).join() : "");
                let n = known.get(key);
                if (n == null) {
                    known.set(key, n = used.length); used.push([best, bent ? out.toArray() : null]);
                }
                corners.push(n);
            });
        }
        const made = new THREE.BufferGeometry();
        Object.keys(geometry.attributes).forEach(function (name) {
            const from = geometry.attributes[name], items = from.itemSize, to = new from.array.constructor(used.length * items);
            used.forEach(function (o, n) {
                for (let k = 0; k < items; k++) {
                    to[n * items + k] = name === "position" ? place[o[0] * 3 + k] : name === "normal" && o[1] ? o[1][k] : from.array[o[0] * items + k];
                }
            });
            made.setAttribute(name, new THREE.BufferAttribute(to, items, from.normalized));
        });
        made.setIndex(corners);
        made.userData = Object.assign({}, geometry.userData);
        return made;
    }

    /**
     * The simpler shape, or the same one if its file has none.
     * @param {any} THREE @param {any} geometry
     */
    function of(THREE, geometry) {
        let far = known.get(geometry);
        const key = keys.get(geometry);
        if (far) {
            return far;
        }
        far = key ? reached(THREE, geometry, key) : geometry;
        known.set(geometry, far);
        return far;
    }

    /**
     * Shows near up to that distance from its origin and far beyond it. Whoever walks to
     * and fro there does not see it change all the time.
     * @param {any} THREE @param {any} near @param {any} far @param {number} distance
     */
    function both(THREE, near, far, distance) {
        const lod = new THREE.LOD();
        lod.addLevel(near, 0);
        lod.addLevel(far, distance, 0.2);   // wide, so turning or pacing there flips nothing
        return lod;
    }

    InselAdventure.FarShapes = { take: take, pass: pass, of: of, both: both };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.FarShapes;
    }
})(typeof window !== "undefined" ? window : globalThis);
