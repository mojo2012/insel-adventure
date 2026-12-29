/**
 * Insel Adventure - how far it is to the surface of a closed shape from a file.
 *
 * Rock that comes from Blender has to stop people, carry them and hide them from the
 * camera just as it looks. MeshSolid measures it once on a grid: the nearest triangle of
 * every point, and whether the point lies inside. In between it is interpolated.
 * The shape may be open below and consist of several bodies in one another; what faces up
 * and what faces down tells inside from outside. No Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** Metres up to which the distance is exact. */
    const CLOSE = 1.5;

    /** Squared distance of a point to the triangle that begins at t in a list of corners. @param {Float32Array} c @param {number} t @param {number} x @param {number} y @param {number} z */
    function apart(c, t, x, y, z) {
        const ax = c[t] || 0, ay = c[t + 1] || 0, az = c[t + 2] || 0;
        const ux = (c[t + 3] || 0) - ax, uy = (c[t + 4] || 0) - ay, uz = (c[t + 5] || 0) - az, vx = (c[t + 6] || 0) - ax, vy = (c[t + 7] || 0) - ay, vz = (c[t + 8] || 0) - az;
        const px = x - ax, py = y - ay, pz = z - az;
        const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, pu = px * ux + py * uy + pz * uz, pv = px * vx + py * vy + pz * vz;
        const full = uu * vv - uv * uv;
        let s = vv * pu - uv * pv, r = uu * pv - uv * pu;
        if (full > 1e-12 && s >= 0 && r >= 0 && s + r <= full) {
            s /= full; r /= full; return length(px - ux * s - vx * r, py - uy * s - vy * r, pz - uz * s - vz * r);
        }
        /* Beside it: the nearest of the three edges. */
        s = uu ? within(pu / uu) : 0;
        r = vv ? within(pv / vv) : 0;
        const ww = uu - 2 * uv + vv, w = ww ? within((uu - uv - pu + pv) / ww) : 0, l = 1 - w;
        return Math.min(length(px - ux * s, py - uy * s, pz - uz * s), length(px - vx * r, py - vy * r, pz - vz * r), length(px - ux * l - vx * w, py - uy * l - vy * w, pz - uz * l - vz * w));
    }
    /** Squared. @param {number} x @param {number} y @param {number} z */
    function length(x, y, z) {
        return x * x + y * y + z * z;
    }
    /** @param {number} t */
    function within(t) {
        return t < 0 ? 0 : t > 1 ? 1 : t;
    }

    class MeshSolid {
    /**
     * @param {ArrayLike<number>} position corners, three numbers each
     * @param {ArrayLike<number> | null} index three corners for every triangle
     * @param {number} cell metres between the points of the grid
     */
        constructor(position, index, cell) {
            const total = index ? index.length : position.length / 3, corners = new Float32Array(total * 3);
            let i, k;
            /** @type {number[]} */ this.min = [Infinity, Infinity, Infinity];
            /** @type {number[]} */ this.max = [-Infinity, -Infinity, -Infinity];
            for (i = 0; i < total; i++) {
                for (k = 0; k < 3; k++) {
                    const v = corners[i * 3 + k] = position[(index ? index[i] || 0 : i) * 3 + k] || 0;
                    this.min[k] = Math.min(this.min[k] ?? v, v); this.max[k] = Math.max(this.max[k] ?? v, v);
                }
            }
            this.cell = cell;
            /* Two points more on every side. */
            const from = this.min.map(function (v) {
                    return v - 2 * cell;
                }), size = this.max.map(function (v, n) {
                    return Math.ceil((v - (from[n] ?? 0)) / cell) + 3;
                });
            this.x0 = from[0] ?? 0; this.y0 = from[1] ?? 0; this.z0 = from[2] ?? 0;
            this.nx = size[0] ?? 0; this.ny = size[1] ?? 0; this.nz = size[2] ?? 0;
            this.grid = this.measure(corners);
        }
        /** @param {Float32Array} corners */
        measure(corners) {
            const nx = this.nx, ny = this.ny, nz = this.nz, cell = this.cell, x0 = this.x0, y0 = this.y0, z0 = this.z0, count = nx * ny * nz;
            const far = new Float32Array(count).fill(1e9), nearest = new Int32Array(count).fill(-1), turns = new Int8Array(count);
            let i, j, k;
            /** The least and the most of the three numbers of a triangle. @param {number} n */
            function ends(n) {
                const a = corners[n] || 0, b = corners[n + 3] || 0, c = corners[n + 6] || 0; return [Math.min(a, b, c), Math.max(a, b, c)];
            }
            /** @param {number} i @param {number} j @param {number} k @param {number} t */
            function offer(i, j, k, t) {
                const at = i + j * nx + k * nx * ny, d = apart(corners, t, x0 + i * cell, y0 + j * cell, z0 + k * cell);
                if (d < (far[at] ?? 0)) {
                    far[at] = d; nearest[at] = t;
                }
            }
            for (let t = 0; t < corners.length; t += 9) {
                const ex = ends(t), ey = ends(t + 1), ez = ends(t + 2);
                const i0 = Math.floor(((ex[0] ?? 0) - x0) / cell), i1 = Math.ceil(((ex[1] ?? 0) - x0) / cell), j0 = Math.floor(((ey[0] ?? 0) - y0) / cell), j1 = Math.ceil(((ey[1] ?? 0) - y0) / cell);
                const k0 = Math.floor(((ez[0] ?? 0) - z0) / cell), k1 = Math.ceil(((ez[1] ?? 0) - z0) / cell);
                for (k = k0; k <= k1; k++) {
                    for (j = j0; j <= j1; j++) {
                        for (i = i0; i <= i1; i++) {
                            offer(i, j, k, t);
                        }
                    }
                }
                this.crossings(corners, t, turns, i0, i1, k0, k1);
            }
            /* What is nearest to a point is nearest to its neighbours or close to it. */
            for (let pass = 0; pass < 8; pass++) {
                const di = pass & 1 ? 1 : -1, dj = pass & 2 ? 1 : -1, dk = pass & 4 ? 1 : -1;
                for (k = dk < 0 ? 1 : nz - 2; k >= 0 && k < nz; k -= dk) {
                    for (j = dj < 0 ? 1 : ny - 2; j >= 0 && j < ny; j -= dj) {
                        for (i = di < 0 ? 1 : nx - 2; i >= 0 && i < nx; i -= di) {
                            const here = i + j * nx + k * nx * ny, own = nearest[here];
                            let last = own;
                            for (let n = 1; n < 8; n++) {
                                const beside = (n & 1 ? i + di : i) + (n & 2 ? j + dj : j) * nx + (n & 4 ? k + dk : k) * nx * ny, other = nearest[beside] ?? -1;
                                if (other < 0 || other === own || other === last) {
                                    continue;
                                }
                                let step = Math.sqrt(far[beside] ?? 0);
                                if (step < CLOSE) {
                                    offer(i, j, k, last = other); continue;
                                }
                                /* Further away it need not be exact. */
                                step += Math.sqrt((n & 1) + (n >> 1 & 1) + (n >> 2)) * cell;
                                if (step * step < (far[here] ?? 0)) {
                                    far[here] = step * step; nearest[here] = other;
                                }
                            }
                        }
                    }
                }
            }
            /* Downwards: into the shape where a side faces up, out of it where one faces down. */
            for (k = 0; k < nz; k++) {
                for (i = 0; i < nx; i++) {
                    let deep = 0;
                    for (j = ny - 1; j >= 0; j--) {
                        const at = i + j * nx + k * nx * ny;
                        deep += turns[at] ?? 0;
                        far[at] = Math.sqrt(far[at] ?? 0) * (deep > 0 ? -1 : 1);
                    }
                }
            }
            return far;
        }
        /** Notes under which points of the grid the upright lines through it cross a triangle. @param {Float32Array} c @param {number} t @param {Int8Array} turns @param {number} i0 @param {number} i1 @param {number} k0 @param {number} k1 */
        crossings(c, t, turns, i0, i1, k0, k1) {
            const ax = c[t] || 0, ay = c[t + 1] || 0, az = c[t + 2] || 0, ux = (c[t + 3] || 0) - ax, uy = (c[t + 4] || 0) - ay, uz = (c[t + 5] || 0) - az, vx = (c[t + 6] || 0) - ax, vy = (c[t + 7] || 0) - ay, vz = (c[t + 8] || 0) - az;
            const full = ux * vz - uz * vx;
            if (Math.abs(full) < 1e-12) {
                return;
            }
            for (let k = k0; k <= k1; k++) {
                for (let i = i0; i <= i1; i++) {
                    /* A hair beside the point, so that no line runs along an edge. */
                    const px = this.x0 + i * this.cell + 1.37e-4 - ax, pz = this.z0 + k * this.cell + 2.71e-4 - az, s = (px * vz - pz * vx) / full, r = (ux * pz - uz * px) / full;
                    if (s < 0 || r < 0 || s + r > 1) {
                        continue;
                    }
                    const j = Math.floor((ay + uy * s + vy * r - this.y0) / this.cell), at = i + j * this.nx + k * this.nx * this.ny;
                    turns[at] = (turns[at] ?? 0) + (full < 0 ? 1 : -1);
                }
            }
        }
        /** Metres to the surface, negative inside. @param {number} x @param {number} y @param {number} z */
        distance(x, y, z) {
            const nx = this.nx, row = nx * this.ny, g = this.grid, u = (x - this.x0) / this.cell, v = (y - this.y0) / this.cell, w = (z - this.z0) / this.cell;
            const iu = Math.max(0, Math.min(nx - 1.001, u)), iv = Math.max(0, Math.min(this.ny - 1.001, v)), iw = Math.max(0, Math.min(this.nz - 1.001, w));
            const i = Math.floor(iu), j = Math.floor(iv), k = Math.floor(iw), fu = iu - i, fv = iv - j, fw = iw - k, at = i + j * nx + k * row;
            /** @param {number} n */
            function along(n) {
                const a = g[n] ?? 0; return a + ((g[n + 1] ?? 0) - a) * fu;
            }
            const low = along(at) * (1 - fv) + along(at + nx) * fv, high = along(at + row) * (1 - fv) + along(at + row + nx) * fv;
            /* Beside the grid: the way to it as well. */
            return low + (high - low) * fw + Math.hypot(u - iu, v - iv, w - iw) * this.cell;
        }
    }

    InselAdventure.MeshSolid = MeshSolid;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { MeshSolid: MeshSolid };
    }
})(typeof window !== "undefined" ? window : globalThis);
