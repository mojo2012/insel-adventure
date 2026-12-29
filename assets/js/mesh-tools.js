/**
 * Insel Adventure - shared building blocks for procedural meshes.
 *
 * Everything the model modules have in common: putting vertex arrays into a
 * BufferGeometry, merging coloured parts and turning a distance field
 * into a surface. The modules only describe their shapes.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;

    /* Numbers per vertex; everything not listed has three. */
    var ITEM_SIZE = { uv: 2, skinIndex: 4, skinWeight: 4, aDay: 1 };

    /**
     * BufferGeometry from { position: [...], normal: [...], ... }. Plain arrays
     * become Float32 (skin indices Uint16), typed arrays are used as they are.
     * sizes overrides numbers per vertex, for example { color: 4 }.
     */
    function bufferGeometry(THREE, attributes, index, sizes) {
        var geometry = new THREE.BufferGeometry();
        Object.keys(attributes).forEach(function (name) {
            var data = attributes[name], size = sizes && sizes[name] || ITEM_SIZE[name] || 3;
            if (Array.isArray(data)) {
                data = name === "skinIndex" ? new Uint16Array(data) : new Float32Array(data);
            }
            geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
        });
        if (index) {
            geometry.setIndex(index);
        }
        return geometry;
    }

    /**
     * Merge parts { geo, matrix, color } into one geometry with vertex colours.
     * A part's color (hex) wins over the colours its geometry carries.
     */
    function mergeParts(THREE, /** @type {any[]} */ parts) {
        var pos = [], nor = [], uv = [], col = [], idx = [], base = 0;
        var v = new THREE.Vector3(), nm = new THREE.Matrix3(), tint = new THREE.Color();
        parts.forEach(function (part) {
            var g = part.geo, m = part.matrix || new THREE.Matrix4(), i;
            var p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = part.color == null ? g.attributes.color : null;
            nm.getNormalMatrix(m);
            tint.setHex(part.color == null ? 0xffffff : part.color);
            for (i = 0; i < p.count; i++) {
                v.fromBufferAttribute(p, i).applyMatrix4(m);
                pos.push(v.x, v.y, v.z);
                v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
                nor.push(v.x, v.y, v.z);
                uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
                if (c) {
                    col.push(c.getX(i), c.getY(i), c.getZ(i));
                } else {
                    col.push(tint.r, tint.g, tint.b);
                }
            }
            var count = g.index ? g.index.count : p.count;
            for (i = 0; i < count; i++) {
                idx.push(base + (g.index ? g.index.getX(i) : i));
            }
            base += p.count;
        });
        return bufferGeometry(THREE, { position: pos, normal: nor, uv: uv, color: col }, idx);
    }

    /* ---------- Polygonisation ---------- */
    /** Surface nets over bounds [x0,y0,z0,x1,y1,z1]; returns positions, normals, indices. */
    function polygonise(field, bounds, cell) {
        var nx = Math.ceil((bounds[3] - bounds[0]) / cell) + 1;
        var ny = Math.ceil((bounds[4] - bounds[1]) / cell) + 1;
        var nz = Math.ceil((bounds[5] - bounds[2]) / cell) + 1;
        var values = new Float32Array(nx * ny * nz), i, j, k;
        /* Probe blocks first and only sample finely where the surface can be. */
        var block = 4, reach = block * cell * 0.87 * 1.7;
        for (var bk = 0; bk < nz; bk += block) {
            for (var bj = 0; bj < ny; bj += block) {
                for (var bi = 0; bi < nx; bi += block) {
                    var mid = (block - 1) / 2;
                    var probe = field(bounds[0] + (bi + mid) * cell, bounds[1] + (bj + mid) * cell, bounds[2] + (bk + mid) * cell);
                    var near = Math.abs(probe) < reach;
                    for (k = bk; k < Math.min(bk + block, nz); k++) {
                        for (j = bj; j < Math.min(bj + block, ny); j++) {
                            for (i = bi; i < Math.min(bi + block, nx); i++) {
                                values[i + j * nx + k * nx * ny] = near
                                    ? field(bounds[0] + i * cell, bounds[1] + j * cell, bounds[2] + k * cell) : probe;
                            }
                        }
                    }
                }
            }
        }
        var sx = 1, sy = nx, sz = nx * ny;
        var ids = new Int32Array(values.length).fill(-1);
        var pos = [], nor = [], idx = [];
        var corners = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
        var e = cell * 0.3;
        for (k = 0; k < nz - 1; k++) {
            for (j = 0; j < ny - 1; j++) {
                for (i = 0; i < nx - 1; i++) {
                    var base = i + j * sy + k * sz, inside = 0, c;
                    for (c = 0; c < 8; c++) {
                        if (values[base + corners[c]] < 0) {
                            inside++;
                        }
                    }
                    if (inside === 0 || inside === 8) {
                        continue;
                    }
                    /* Average of the edge crossings. */
                    var px = 0, py = 0, pz = 0, hits = 0;
                    for (c = 0; c < 8; c++) {
                        for (var axis = 1; axis < 8; axis <<= 1) {
                            if (c & axis) {
                                continue;
                            }
                            var va = values[base + corners[c]], vb = values[base + corners[c | axis]];
                            if ((va < 0) === (vb < 0)) {
                                continue;
                            }
                            var t = va / (va - vb);
                            px += (c & 1) + (axis === 1 ? t : 0);
                            py += (c >> 1 & 1) + (axis === 2 ? t : 0);
                            pz += (c >> 2 & 1) + (axis === 4 ? t : 0);
                            hits++;
                        }
                    }
                    px = bounds[0] + (i + px / hits) * cell;
                    py = bounds[1] + (j + py / hits) * cell;
                    pz = bounds[2] + (k + pz / hits) * cell;
                    var gx = field(px + e, py, pz) - field(px - e, py, pz);
                    var gy = field(px, py + e, pz) - field(px, py - e, pz);
                    var gz = field(px, py, pz + e) - field(px, py, pz - e);
                    var gl = Math.hypot(gx, gy, gz) || 1;
                    gx /= gl; gy /= gl; gz /= gl;
                    /* Pull the vertex onto the surface to recover fine detail. */
                    var off = clamp(field(px, py, pz), -cell * 0.4, cell * 0.4);
                    ids[base] = pos.length / 3;
                    pos.push(px - gx * off, py - gy * off, pz - gz * off);
                    nor.push(gx, gy, gz);
                }
            }
        }
        function quad(a, b, c2, d, flip) {
            a = ids[a]; b = ids[b]; c2 = ids[c2]; d = ids[d];
            if (a < 0 || b < 0 || c2 < 0 || d < 0) {
                return;
            }
            if (flip) {
                idx.push(a, c2, b, a, d, c2);
            } else {
                idx.push(a, b, c2, a, c2, d);
            }
        }
        for (k = 1; k < nz - 1; k++) {
            for (j = 1; j < ny - 1; j++) {
                for (i = 1; i < nx - 1; i++) {
                    var o = i + j * sy + k * sz, s = values[o] < 0;
                    if (s !== values[o + sx] < 0) {
                        quad(o, o - sy, o - sy - sz, o - sz, !s);
                    }
                    if (s !== values[o + sy] < 0) {
                        quad(o, o - sz, o - sz - sx, o - sx, !s);
                    }
                    if (s !== values[o + sz] < 0) {
                        quad(o, o - sx, o - sx - sy, o - sy, !s);
                    }
                }
            }
        }
        return { pos: pos, nor: nor, idx: idx };
    }

    InselAdventure.MeshTools = {
        bufferGeometry: bufferGeometry, mergeParts: mergeParts, polygonise: polygonise
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { MeshTools: InselAdventure.MeshTools };
    }
})(typeof window !== "undefined" ? window : globalThis);
