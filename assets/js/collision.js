/**
 * Insel Adventure - collision shapes.
 *
 * Everything the player can bump into is a circle or a capsule (a line with
 * a radius) on the ground plane. Hard shapes push the player out. Soft shapes
 * (bushes, fallen crowns) let the player wade in, slow them down the deeper
 * they get, and only their woody core is solid.
 *
 * Shapes with low and high are only in the way of who is between these heights: the parts of
 * animals, which come from moving().
 *
 * A shape with top(x, z) also has an upper side: whoever is high enough
 * (a jump, or a small step) passes over its edge and stands on it.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;

    /** Edges up to this height above the feet are no obstacle, in metres. */
    const STEP = 0.4;
    /** Longest push per pass out of a shape one can stand on: whoever slides off its edge is not thrown aside. */
    const GENTLE = 0.12;

    class CollisionGrid {
        constructor(cellSize) {
            /** Calls visit for what is solid but moves, animals for example, near x, z. @type {((x: number, z: number, visit: (c: any) => void) => void) | null} */
            this.moving = null;
            this.cellSize = cellSize || 40;
            this.colliders = [];
            this.grid = {};
        }
        keyOf(collider) {
            return Math.floor(collider.x / this.cellSize) + "," + Math.floor(collider.z / this.cellSize);
        }
        push(collider) {
            const key = this.keyOf(collider);
            (this.grid[key] = this.grid[key] || []).push(collider);
        }
        /** Solid circle. */
        add(x, z, r, built) {
            return this.addShape({ x: x, z: z, r: r, built: !!built });
        }
        /** Solid capsule from a to b; extra properties are kept on the collider. */
        addCapsule(ax, az, bx, bz, r, props) {
            return this.addShape(Object.assign({
                x: (ax + bx) / 2, z: (az + bz) / 2, r: r, ax: ax, az: az, bx: bx, bz: bz
            }, props));
        }
        /**
         * Collider flags: soft (bush), core (solid share of a soft radius),
         * built (building, dropped on restart), fallen (lying tree or stump),
         * sunk (metres its upper side came down with the ground),
         * floor (furniture: only in the way of feet on this height).
         */
        addShape(collider) {
            this.colliders.push(collider);
            this.push(collider);
            return collider;
        }
        remove(collider) {
            const cell = this.grid[this.keyOf(collider)] || [];
            [cell, this.colliders].forEach(function (list) {
                const i = list.indexOf(collider);
                if (i >= 0) {
                    list.splice(i, 1);
                }
            });
        }
        rebuild() {
            this.grid = {};
            this.colliders.forEach(this.push, this);
        }
        /** Drop building colliders on restart, keep world colliders. */
        retainWorldColliders() {
            this.colliders = this.colliders.filter(function (c) {
                return !c.built;
            });
            this.rebuild();
        }
        /** Call visit for every live collider in the cells around a point. */
        near(x, z, visit) {
            const cx = Math.floor(x / this.cellSize), cz = Math.floor(z / this.cellSize);
            for (let gx = cx - 1; gx <= cx + 1; gx++) {
                for (let gz = cz - 1; gz <= cz + 1; gz++) {
                    const cell = this.grid[gx + "," + gz];
                    if (!cell) {
                        continue;
                    }
                    for (let i = 0; i < cell.length; i++) {
                        if (!cell[i].dead) {
                            visit(cell[i]);
                        }
                    }
                }
            }
        }
        /** Closest point on a collider's axis. */
        static axisPoint(c, x, z) {
            if (c.ax == null) {
                return c;
            }
            const dx = c.bx - c.ax, dz = c.bz - c.az;
            const t = clamp(((x - c.ax) * dx + (z - c.az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
            return { x: c.ax + dx * t, z: c.az + dz * t };
        }
        /** Distance from a point to a collider's surface, negative inside. */
        static distance(c, x, z) {
            const p = CollisionGrid.axisPoint(c, x, z);
            return Math.hypot(x - p.x, z - p.z) - c.r;
        }
        /**
         * Push a body out of everything solid.
         * y: height of the feet; without it nothing can be stepped over.
         * @returns {{x:number, z:number, depth:number, soft:Object|null}} depth is
         *   0..1 for how deep the body stands in the soft shape it is deepest in.
         */
        resolve(x, z, radius, y) {
            let depth = 0, soft = null;
            for (let pass = 0; pass < 2; pass++) {
                /** @param {any} c */
                const push = function (c) {
                    if (c.low != null && y != null && (y + CollisionGrid.TALL < c.low || y > c.high)) {
                        return;
                    }
                    if (c.floor != null && y != null && Math.abs(y - c.floor) > 1.5) {
                        return;
                    }
                    const p = CollisionGrid.axisPoint(c, x, z);
                    let dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
                    let min = c.r + radius;
                    if (c.soft) {
                        const inside = clamp((c.r + radius * 0.4 - d) / c.r, 0, 1);
                        if (inside > depth) {
                            depth = inside; soft = c;
                        }
                        if (!c.core) {
                            return;
                        }
                        min = c.r * c.core + radius * 0.4;
                    }
                    if (d >= min) {
                        return;
                    }
                    if (c.top) {
                        if (y != null && y >= CollisionGrid.topAt(c, x, z) - STEP) {
                            return;
                        }
                        if (d > 0.001) {
                            min = Math.min(min, d + GENTLE);
                        }
                    }
                    if (d < 0.001) {
                        dx = 1; dz = 0; d = 1;
                    }
                    x = p.x + dx / d * min;
                    z = p.z + dz / d * min;
                };
                this.near(x, z, push);
                if (this.moving) {
                    this.moving(x, z, push);
                }
            }
            return { x: x, z: z, depth: depth, soft: soft };
        }
        /** Upper side of a shape at the point nearest to x, z. */
        static topAt(c, x, z) {
            const p = CollisionGrid.axisPoint(c, x, z), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), k = d > c.r ? c.r / d : 1;
            return c.top(p.x + dx * k, p.z + dz * k) - (c.sunk || 0);
        }
        /** Highest upper side that feet at height y stand on or step onto, or null. */
        floorAt(x, z, y) {
            let floor = null;
            this.near(x, z, function (c) {
                if (!c.top || CollisionGrid.distance(c, x, z) > 0.12) {
                    return;
                }
                const top = CollisionGrid.topAt(c, x, z);
                if (top === -Infinity) {
                    return;
                }   // beside the stone after all
                if (y >= top - STEP && (floor === null || top > floor)) {
                    floor = top;
                }
            });
            return floor;
        }
    }

    /**
     * Upper side of a tilted ellipsoid as a function of x and z. Towards the rim
     * it drops by at most rim, so that one stands on a stone or not at all.
     */
    function ellipsoidTop(x, y, z, axes, rim) {
        let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0, yy = 0;
        axes.forEach(function (a) {
            xx += a[0] * a[0]; zz += a[2] * a[2]; xz += a[0] * a[2]; xy += a[0] * a[1]; zy += a[2] * a[1]; yy += a[1] * a[1];
        });
        const det = xx * zz - xz * xz || 1e-9, ix = zz / det, iz = xx / det, io = -xz / det;
        const tiltX = xy * ix + zy * io, tiltZ = xy * io + zy * iz, rise = Math.max(0, yy - xy * tiltX - zy * tiltZ);
        const low = y + Math.sqrt(yy) - (rim == null ? Infinity : rim);
        return function (px, pz) {
            const dx = px - x, dz = pz - z, out = dx * dx * ix + 2 * dx * dz * io + dz * dz * iz;
            return Math.max(low, y + dx * tiltX + dz * tiltZ + Math.sqrt(rise * Math.max(0, 1 - out)));
        };
    }

    /**
     * Upper side of a mesh as a function of x and z, -Infinity beside it.
     * corners() gives world positions, nine numbers per triangle; it is asked
     * when someone first comes near, because there are thousands of stones.
     */
    function meshTop(corners, cells) {
        const n = cells || 24;
        let field = null, x0, z0, dx, dz;
        function build() {
            const c = corners();
            let i, x1 = -Infinity, z1 = -Infinity;
            x0 = z0 = Infinity;
            for (i = 0; i < c.length; i += 3) {
                x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); z0 = Math.min(z0, c[i + 2]); z1 = Math.max(z1, c[i + 2]);
            }
            dx = (x1 - x0) / (n - 1) || 1; dz = (z1 - z0) / (n - 1) || 1;
            field = new Float32Array(n * n).fill(-Infinity);
            for (i = 0; i < c.length; i += 9) {
                const ax = (c[i] - x0) / dx, az = (c[i + 2] - z0) / dz, bx = (c[i + 3] - x0) / dx, bz = (c[i + 5] - z0) / dz, ex = (c[i + 6] - x0) / dx, ez = (c[i + 8] - z0) / dz;
                const area = (bx - ax) * (ez - az) - (ex - ax) * (bz - az);
                if (Math.abs(area) < 1e-9) {
                    continue;
                }
                for (let gz = Math.max(0, Math.ceil(Math.min(az, bz, ez))), last = Math.min(n - 1, Math.max(az, bz, ez)); gz <= last; gz++) {
                    for (let gx = Math.max(0, Math.ceil(Math.min(ax, bx, ex))), end = Math.min(n - 1, Math.max(ax, bx, ex)); gx <= end; gx++) {
                        const u = ((gx - ax) * (ez - az) - (ex - ax) * (gz - az)) / area, v = ((bx - ax) * (gz - az) - (gx - ax) * (bz - az)) / area;
                        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) {
                            continue;
                        }
                        field[gz * n + gx] = Math.max(field[gz * n + gx], c[i + 1] + (c[i + 4] - c[i + 1]) * u + (c[i + 7] - c[i + 1]) * v);
                    }
                }
            }
        }
        return function (x, z) {
            if (!field) {
                build();
            }
            const gx = (x - x0) / dx, gz = (z - z0) / dz, i = Math.floor(gx), k = Math.floor(gz);
            let sum = 0, weight = 0;
            for (let a = 0; a < 2; a++) {
                for (let b = 0; b < 2; b++) {
                    const ix = i + a, iz = k + b, w = (a ? gx - i : 1 - gx + i) * (b ? gz - k : 1 - gz + k);
                    if (ix < 0 || iz < 0 || ix >= n || iz >= n || w <= 0 || field[iz * n + ix] === -Infinity) {
                        continue;
                    }
                    sum += field[iz * n + ix] * w; weight += w;
                }
            }
            return weight > 0.2 ? sum / weight : -Infinity;
        };
    }

    /** Upper side of a lying trunk whose axis rises from height ay at a to by at b. */
    function trunkTop(ax, ay, az, bx, by, bz, r) {
        const dx = bx - ax, dz = bz - az, long = dx * dx + dz * dz || 1;
        return function (x, z) {
            const t = clamp(((x - ax) * dx + (z - az) * dz) / long, 0, 1), side = Math.hypot(x - ax - dx * t, z - az - dz * t);
            return ay + (by - ay) * t + Math.max(r * 0.75, Math.sqrt(Math.max(0, r * r - side * side)));
        };
    }

    /**
     * Shape of a tilted ellipsoid seen from above: a capsule along its longer
     * axis. axes holds the three half axes as world vectors [x, y, z].
     */
    function ellipsoidFootprint(x, z, axes) {
        let xx = 0, zz = 0, xz = 0;
        axes.forEach(function (a) {
            xx += a[0] * a[0]; zz += a[2] * a[2]; xz += a[0] * a[2];
        });
        const mean = (xx + zz) / 2, spread = Math.hypot((xx - zz) / 2, xz), angle = Math.atan2(2 * xz, xx - zz) / 2;
        const long = Math.sqrt(mean + spread), short = Math.sqrt(Math.max(0, mean - spread)), half = long - short;
        return {
            ax: x - Math.cos(angle) * half, az: z - Math.sin(angle) * half,
            bx: x + Math.cos(angle) * half, bz: z + Math.sin(angle) * half, r: short
        };
    }

    /** Somebody who stands upright, metres: what is higher than that over the feet is in nobody's way. */
    CollisionGrid.TALL = 1.75;

    InselAdventure.CollisionGrid = CollisionGrid;
    InselAdventure.ellipsoidFootprint = ellipsoidFootprint;
    InselAdventure.ellipsoidTop = ellipsoidTop;
    InselAdventure.meshTop = meshTop;
    InselAdventure.trunkTop = trunkTop;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure;
    }
})(typeof window !== "undefined" ? window : globalThis);
