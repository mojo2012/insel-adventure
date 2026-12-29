/**
 * Insel Adventure - an upright body against triangles.
 *
 * Whoever walks here is a capsule: an upright cylinder with round ends, the
 * usual shape for figures in games. It is measured against the very triangles
 * that are drawn, and every question is answered exactly, without samples:
 *
 *   contact()  where a capsule reaches into a solid deepest, and how far
 *   rest()     how far down its round foot comes: what it stands on
 *   rise()     how far up its round head comes: the ceiling
 *   settle()   the free place next to a wanted one, sliding along walls
 *   nearest()  the way from the nearest face to a point, for the camera
 *
 * A solid is anything with triangles(x0, x1, y0, y1, z0, z1, visit): it calls
 * visit(corners, i) for the triangles that may reach into that space, nine
 * numbers from corners[i] on, wound so that they face outwards.
 *
 * A move that starts in the open and ends where contact() finds nothing never
 * leads into a solid, however uneven it is. Free of DOM and Three.js.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** Corners of triangles one after the other, three numbers each. @typedef {any} CapsuleCorners */
    /**
     * @typedef {{ triangles: (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, visit: (corners: CapsuleCorners, i: number) => void) => void }} CapsuleSolid
     * @typedef {{ x: number, z: number }} CapsuleSpot
     * @typedef {{ depth: number, x: number, z: number, away: number }} CapsuleContact depth in metres; x, z: level direction out; away: way out along it
     */

    /** Half the width of a body, metres. */
    const RADIUS = 0.4;
    /** The hair above the height of the stance. */
    const HAIR = 0.1;
    /** What faces up at least this much (cosine of the slope, here 53 degrees) can be stood on; steeper is a wall. */
    const WALKABLE = 0.6;
    /** Touching is not reaching in: a body comes to rest this much closer than its
        width, and only twice as much counts as contact. Rounding errors hold nobody. */
    const SKIN = 0.01;

    /** The level reach of a body this high: lying it is lower than wide. */
    function radiusOf(/** @type {number} */ height) {
        return Math.min(RADIUS, height / 2);
    }
    function clamp01(/** @type {number} */ v) {
        return v < 0 ? 0 : v > 1 ? 1 : v;
    }

    /* The nearest pair found so far: from a point of the axis to one of the triangle. */
    const near = { d2: 0, x: 0, y: 0, z: 0 };
    function offer(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) {
        const d2 = x * x + y * y + z * z;
        if (d2 < near.d2) {
            near.d2 = d2; near.x = x; near.y = y; near.z = z;
        }
    }
    /**
     * Axis from (0, 0, 0) up to (0, l, 0) against the edge from a along e.
     * @param {number} l @param {number} ax @param {number} ay @param {number} az @param {number} ex @param {number} ey @param {number} ez
     */
    function edge(l, ax, ay, az, ex, ey, ez) {
        const ee = ex * ex + ey * ey + ez * ez, flat = ex * ex + ez * ez;
        /* Nearest to the endless upright line, then with the height kept on the axis. */
        let s = flat > 1e-12 ? clamp01(-(ax * ex + az * ez) / flat) : clamp01(-ay / (ey || 1));
        let y = ay + ey * s;
        const t = y < 0 ? 0 : y > l ? l : y;
        if (t !== y && ee > 0) {
            s = clamp01(-(ax * ex + (ay - t) * ey + az * ez) / ee);
        }
        y = ay + ey * s;
        offer(-(ax + ex * s), (y < 0 ? 0 : y > l ? l : y) - y, -(az + ez * s));
    }

    /**
     * Where the body with its feet at y and its head at top reaches deepest into the solid, or null.
     * @param {CapsuleSolid} solid @param {number} x @param {number} y @param {number} z @param {number} top @returns {CapsuleContact | null}
     */
    function contact(solid, x, y, z, top) {
        const r = radiusOf(top - y), foot = y + r, l = Math.max(0, top - r - foot);
        /** @type {CapsuleContact | null} */
        let deepest = null;
        solid.triangles(x - r, x + r, y, top, z - r, z + r, function (c, i) {
            const ax = c[i] - x, ay = c[i + 1] - foot, az = c[i + 2] - z, bx = c[i + 3] - x, by = c[i + 4] - foot, bz = c[i + 5] - z, cx = c[i + 6] - x, cy = c[i + 7] - foot, cz = c[i + 8] - z;
            const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
            let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            const n = Math.hypot(nx, ny, nz);
            if (n < 1e-9) {
                return;
            }
            nx /= n; ny /= n; nz /= n;
            near.d2 = r * r;
            const found = near.d2;
            edge(l, ax, ay, az, ux, uy, uz); edge(l, bx, by, bz, cx - bx, cy - by, cz - bz); edge(l, cx, cy, cz, -vx, -vy, -vz);
            /* The ends of the axis against the face; in between it can only be nearer where it pierces it. */
            const a = ax * nx + ay * ny + az * nz;
            let pierces = false;
            [0, l].forEach(function (end) {
                const d = end * ny - a;   // before the face, or behind it
                if (within(ax, ay, az, ux, uy, uz, vx, vy, vz, nx, ny, nz, -d * nx, end - d * ny, -d * nz)) {
                    offer(d * nx, d * ny, d * nz);
                }
            });
            if (Math.abs(ny) > 1e-9) {
                const h = a / ny;
                pierces = h >= 0 && h <= l && within(ax, ay, az, ux, uy, uz, vx, vy, vz, nx, ny, nz, 0, h, 0);
            }
            if (!pierces && near.d2 >= found) {
                return;
            }
            const d = pierces ? 0 : Math.sqrt(near.d2), depth = r - d;
            if (depth <= 2 * SKIN || deepest && depth <= deepest.depth) {
                return;
            }
            /* Level way out. What meets the body from right above or below has none. */
            const ox = pierces ? nx : near.x, oz = pierces ? nz : near.z, level = Math.hypot(ox, oz), rise = pierces ? 0 : near.y;
            if (level < 1e-6) {
                deepest = { depth: depth, x: 0, z: 0, away: Infinity }; return;
            }
            deepest = { depth: depth, x: ox / level, z: oz / level, away: Math.sqrt(Math.max(0, r * r - rise * rise)) - (pierces ? 0 : level) };
        });
        return deepest;
    }
    /** Is the point p of the plane of the triangle a, a + u, a + v inside it? */
    function within(/** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ az, /** @type {number} */ ux, /** @type {number} */ uy, /** @type {number} */ uz, /** @type {number} */ vx, /** @type {number} */ vy, /** @type {number} */ vz,
    /** @type {number} */ nx, /** @type {number} */ ny, /** @type {number} */ nz, /** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ pz) {
        const wx = px - ax, wy = py - ay, wz = pz - az;
        function turn(/** @type {number} */ ex, /** @type {number} */ ey, /** @type {number} */ ez, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) {
            return (ey * z - ez * y) * nx + (ez * x - ex * z) * ny + (ex * y - ey * x) * nz;
        }
        return turn(ux, uy, uz, wx, wy, wz) >= 0 && turn(wx, wy, wz, vx, vy, vz) >= 0 && turn(vx - ux, vy - uy, vz - uz, wx - ux, wy - uy, wz - uz) >= 0;
    }

    /**
     * Height of the middle of a ball that comes straight down over the origin
     * and touches the triangle, or -Infinity if it misses. up: 1, or -1 for a
     * ball that comes up from below (heights are then upside down).
     * @param {CapsuleCorners} c @param {number} i @param {number} x @param {number} z @param {number} r @param {number} up @param {number} least how much the face has to face the ball
     */
    function drop(c, i, x, z, r, up, least) {
        const ax = c[i] - x, ay = c[i + 1] * up, az = c[i + 2] - z, bx = c[i + 3] - x, by = c[i + 4] * up, bz = c[i + 5] - z, cx = c[i + 6] - x, cy = c[i + 7] * up, cz = c[i + 8] - z;
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        /* Upside down the winding turns round, too. */
        let nx = (uy * vz - uz * vy) * up, ny = (uz * vx - ux * vz) * up, nz = (ux * vy - uy * vx) * up;
        const n = Math.hypot(nx, ny, nz);
        if (n < 1e-9 || ny / n < least) {
            return -Infinity;
        }
        nx /= n; ny /= n; nz /= n;
        /* On the face. */
        const px = -nx * r, pz = -nz * r, area = uz * vx - ux * vz;
        const s = (pz * vx - px * vz) - (az * vx - ax * vz), t = (uz * px - ux * pz) - (uz * ax - ux * az);
        if (area && s / area >= 0 && t / area >= 0 && (s + t) / area <= 1) {
            return ay + (r + nx * ax + nz * az) / ny;
        }
        return Math.max(roll(ax, ay, az, bx, by, bz, r), roll(bx, by, bz, cx, cy, cz, r), roll(cx, cy, cz, ax, ay, az, r));
    }
    /** The same on the edge from a to b, its ends included. */
    function roll(/** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ az, /** @type {number} */ bx, /** @type {number} */ by, /** @type {number} */ bz, /** @type {number} */ r) {
        let best = -Infinity;
        const a2 = ax * ax + az * az, b2 = bx * bx + bz * bz;
        if (a2 < r * r) {
            best = ay + Math.sqrt(r * r - a2);
        }
        if (b2 < r * r) {
            best = Math.max(best, by + Math.sqrt(r * r - b2));
        }
        let ex = bx - ax, ey = by - ay, ez = bz - az;
        const l = Math.hypot(ex, ey, ez);
        if (l < 1e-9) {
            return best;
        }
        ex /= l; ey /= l; ez /= l;
        const k = -(ax * ex + az * ez), p = 1 - ey * ey, q = k * ey, root = q * q - p * (a2 - k * k - r * r);
        if (p < 1e-9 || root < 0) {
            return best;
        }
        const h = (q + Math.sqrt(root)) / p, along = k + h * ey;
        return along >= 0 && along <= l ? Math.max(best, ay + h) : best;
    }

    /**
     * Height of the feet of a body that comes down at (x, z) from the height y, on the
     * first thing that can be stood on, or null. The foot is round: it bridges
     * a crack and rolls over an edge.
     * @param {CapsuleSolid} solid @param {number} x @param {number} y @param {number} z @returns {number | null}
     */
    function rest(solid, x, y, z) {
        const r = RADIUS - SKIN;
        let best = -Infinity;
        solid.triangles(x - r, x + r, -Infinity, y + 2 * r, z - r, z + r, function (c, i) {
            const h = drop(c, i, x, z, r, 1, WALKABLE) - r;
            if (h <= y && h > best) {
                best = h;
            }
        });
        return best === -Infinity ? null : best;
    }
    /**
     * How high the head of a body at (x, z) can come that now reaches up to top; Infinity below the open sky.
     * @param {CapsuleSolid} solid @param {number} x @param {number} top @param {number} z
     */
    function rise(solid, x, top, z) {
        const r = RADIUS - SKIN;
        let best = -Infinity;
        solid.triangles(x - r, x + r, top - 2 * r, Infinity, z - r, z + r, function (c, i) {
            const h = drop(c, i, x, z, r, -1, 1e-6) - r;
            /* What touches the head already lets it no higher. */
            if (h <= -top + 0.05 && h > best) {
                best = h;
            }
        });
        return -best;
    }

    /**
     * The free place for a body that wants to (x, z): there, or as far out of
     * the solid as it takes; null if it does not fit. feet(x, z) and head(x, z) say how high
     * the body would be there.
     * @param {CapsuleSolid} solid @param {number} x @param {number} z @param {number} most farthest it may be pushed
     * @param {(x: number, z: number) => number} feet @param {(x: number, z: number) => number} head @returns {CapsuleSpot | null}
     */
    function settle(solid, x, z, most, feet, head) {
        const startX = x, startZ = z;
        for (let round = 0; round < 8; round++) {
            const hit = contact(solid, x, feet(x, z), z, head(x, z));
            if (!hit) {
                return { x: x, z: z };
            }
            if (hit.away === Infinity) {
                return null;
            }
            x += hit.x * hit.away; z += hit.z * hit.away;
            if (Math.hypot(x - startX, z - startZ) > most) {
                return null;
            }
        }
        return null;
    }

    /**
     * How far the nearest face is from a point, and the way from that face to it; null if none is nearer than most.
     * @param {CapsuleSolid} solid @param {number} x @param {number} y @param {number} z @param {number} most metres
     * @returns {{ away: number, x: number, y: number, z: number } | null}
     */
    function nearest(solid, x, y, z, most) {
        let best = most * most, bx = 0, by = 0, bz = 0, found = false;
        solid.triangles(x - most, x + most, y - most, y + most, z - most, z + most, function (c, i) {
            const ax = c[i] - x, ay = c[i + 1] - y, az = c[i + 2] - z, ux = c[i + 3] - x - ax, uy = c[i + 4] - y - ay, uz = c[i + 5] - z - az, vx = c[i + 6] - x - ax, vy = c[i + 7] - y - ay, vz = c[i + 8] - z - az;
            let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            const n = Math.hypot(nx, ny, nz);
            if (n < 1e-9) {
                return;
            }
            nx /= n; ny /= n; nz /= n;
            near.d2 = best;
            edge(0, ax, ay, az, ux, uy, uz); edge(0, ax + ux, ay + uy, az + uz, vx - ux, vy - uy, vz - uz); edge(0, ax + vx, ay + vy, az + vz, -vx, -vy, -vz);
            const d = -(ax * nx + ay * ny + az * nz);
            if (within(ax, ay, az, ux, uy, uz, vx, vy, vz, nx, ny, nz, -d * nx, -d * ny, -d * nz)) {
                offer(d * nx, d * ny, d * nz);
            }
            if (near.d2 < best) {
                best = near.d2; bx = near.x; by = near.y; bz = near.z; found = true;
            }
        });
        return found ? { away: Math.sqrt(best), x: bx, y: by, z: bz } : null;
    }

    InselAdventure.Capsule = { RADIUS: RADIUS, HAIR: HAIR, nearest: nearest, contact: contact, rest: rest, rise: rise, settle: settle };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Capsule;
    }
})(typeof window !== "undefined" ? window : globalThis);
