/**
 * Insel Adventure - tall rocks overgrown with vines.
 *
 * Their shapes are files (assets/models/nature/vine-rock-*), where they stand is in
 * data/world.js. TowerRock measures the shape once: how far the wall is from the axis by
 * direction and height, how high the top is, how much moss grows. Collision, the ground on top,
 * climbing and the vines all read that, so they follow whatever Blender made of the rock,
 * overhangs included. The vines are laid over it from the pieces in parts/ivy.
 * TowerRock needs no Three.js; create() builds the meshes.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.MathUtils) {
        require("./core.js");
    }
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, turn = MathUtils.turn, TAU = Math.PI * 2;

    const SIDES = 96, FOOT = 2.2, ROW = 0.45, RINGS = 8;   // directions in the table; metres it reaches into the ground; metres between its rows; steps from the middle of the top to its edge

    class TowerRock {
    /**
     * spec: { x, z, y (ground at its foot), r, room, vine (direction) }, see "rocks" in data/world.js;
     * h: height at which the wall ends and the top begins;
     * corners: of the shape, nine numbers for every triangle; paint: their colours likewise.
     * @param {any} spec @param {number} h @param {ArrayLike<number>} corners @param {ArrayLike<number>} [paint]
     */
        constructor(spec, h, corners, paint) {
            this.x = spec.x; this.z = spec.z; this.y = spec.y; this.r = spec.r; this.h = h;
            this.vine = spec.vine; this.spread = 1.5 / spec.r + 0.16;
            /** Metres around the middle where nothing is planted. */
            this.room = spec.room;
            this.rows = Math.ceil((h + FOOT) / ROW);
            this.table = new Float32Array(SIDES * (this.rows + 1));
            this.moss = new Float32Array(SIDES * (this.rows + 1));
            this.tops = new Float32Array(SIDES * (RINGS + 1));
            this.measureWall(corners, paint);
            this.measureTop(corners);
            this.reach = this.table.reduce(function (most, r) {
                return Math.max(most, r);
            });
            /** @type {any[] | null} */ this.meshes = null;
            /** @type {{ rock: any[], vines: any[] } | null} */ this.levels = null;   // near, far
        }
        /** Height of a row of the table above the foot. @param {number} i */
        rowAt(i) {
            return clamp(i / this.rows * (this.h + FOOT) - FOOT, -FOOT + 0.02, this.h - 0.02);
        }
        /**
         * Cuts the shape level at every row: where a cut triangle crosses a direction, there is the wall. The outermost counts.
         * @param {ArrayLike<number>} c @param {ArrayLike<number>} [paint]
         */
        measureWall(c, paint) {
            const step = TAU / SIDES, table = this.table, moss = this.moss, rise = (this.h + FOOT) / this.rows;
            let i, k;
            for (let t = 0; t < c.length; t += 9) {
                const low = Math.min(c[t + 1] || 0, c[t + 4] || 0, c[t + 7] || 0), high = Math.max(c[t + 1] || 0, c[t + 4] || 0, c[t + 7] || 0);
                const green = paint ? mossOf(paint, t) : 0;
                for (i = Math.max(0, Math.floor((low + FOOT) / rise)); i <= Math.min(this.rows, Math.ceil((high + FOOT) / rise)); i++) {
                    const y = this.rowAt(i), ends = [];
                    if (y < low || y >= high) {
                        continue;
                    }
                    for (k = 0; k < 3; k++) {
                        const p = t + k * 3, q = t + (k + 1) % 3 * 3, y0 = c[p + 1] || 0, y1 = c[q + 1] || 0;
                        if (y0 <= y === y1 <= y) {
                            continue;
                        }
                        const f = (y - y0) / (y1 - y0);
                        ends.push(mix(c[p] || 0, c[q] || 0, f), mix(c[p + 2] || 0, c[q + 2] || 0, f));
                    }
                    if (ends.length < 4) {
                        continue;
                    }
                    const ax = ends[0] || 0, az = ends[1] || 0, bx = ends[2] || 0, bz = ends[3] || 0, from = Math.atan2(az, ax), span = turn(from, Math.atan2(bz, bx));
                    for (k = Math.ceil(Math.min(from, from + span) / step - 1e-3); k <= Math.floor(Math.max(from, from + span) / step + 1e-3); k++) {
                        const cos = Math.cos(k * step), sin = Math.sin(k * step), beside = cos * (bz - az) - sin * (bx - ax), at = i * SIDES + (k % SIDES + SIDES) % SIDES;
                        const d = Math.abs(beside) < 1e-6 ? Math.max(Math.hypot(ax, az), Math.hypot(bx, bz)) : (ax * bz - az * bx) / beside;
                        if (d > (table[at] || 0)) {
                            table[at] = d; moss[at] = green;
                        }
                    }
                }
            }
            /* Where the shape has a hole, or ends above the lowest row, the wall goes on from below, from above or from beside. */
            for (i = SIDES; i < table.length; i++) {
                if (!table[i]) {
                    table[i] = table[i - SIDES] || 0;
                }
            }
            for (i = table.length - SIDES - 1; i >= 0; i--) {
                if (!table[i]) {
                    table[i] = table[i + SIDES] || 0;
                }
            }
            for (i = 0; i < table.length * 2; i++) {
                if (!table[i % table.length]) {
                    table[i % table.length] = table[(i + table.length - 1) % table.length] || 0;
                }
            }
        }
        /** How high the top is, in rings from the middle to the edge. @param {ArrayLike<number>} c */
        measureTop(c) {
            const over = /** @type {number[]} */ ([]);
            let i;
            for (let t = 0; t < c.length; t += 9) {
                const ux = (c[t + 3] || 0) - (c[t] || 0), uz = (c[t + 5] || 0) - (c[t + 2] || 0), vx = (c[t + 6] || 0) - (c[t] || 0), vz = (c[t + 8] || 0) - (c[t + 2] || 0);
                if (Math.max(c[t + 1] || 0, c[t + 4] || 0, c[t + 7] || 0) > this.h - 1.5 && uz * vx - ux * vz > 1e-6) {
                    for (i = 0; i < 9; i++) {
                        over.push(c[t + i] || 0);
                    }
                }
            }
            for (let k = 0; k < SIDES; k++) {
                const a = k / SIDES * TAU, rim = this.table[this.rows * SIDES + k] || 0;
                for (let ring = RINGS; ring >= 0; ring--) {
                    const d = rim * Math.min(0.97, ring / RINGS), high = heightOver(over, Math.cos(a) * d, Math.sin(a) * d);
                    this.tops[ring * SIDES + k] = high === null ? ring < RINGS ? this.tops[(ring + 1) * SIDES + k] || this.h : this.h : high;
                }
            }
        }
        /** Distance of the wall from the axis; y in metres above the foot. */
        radiusAt(a, y) {
            const u = ((a / TAU) % 1 + 1) % 1 * SIDES, k = Math.floor(u) % SIDES, k1 = (k + 1) % SIDES, fu = u - Math.floor(u);
            const v = clamp((y + FOOT) / (this.h + FOOT), 0, 1) * this.rows, i = Math.min(this.rows - 1, Math.floor(v)), fv = v - i, t = this.table;
            return mix(mix(t[i * SIDES + k], t[i * SIDES + k1], fu), mix(t[(i + 1) * SIDES + k], t[(i + 1) * SIDES + k1], fu), fv);
        }
        /** Moss there, 0 to 1, as it is painted. @param {number} a @param {number} y */
        mossAt(a, y) {
            const k = Math.round(((a / TAU) % 1 + 1) % 1 * SIDES) % SIDES;
            return this.moss[Math.round(clamp((y + FOOT) / (this.h + FOOT), 0, 1) * this.rows) * SIDES + k] || 0;
        }
        /** Height of the top above the foot; share: 0 in the middle, 1 at the edge. @param {number} a @param {number} share */
        crest(a, share) {
            const u = ((a / TAU) % 1 + 1) % 1 * SIDES, k = Math.floor(u) % SIDES, k1 = (k + 1) % SIDES, fu = u - Math.floor(u), v = clamp(share, 0, 1) * RINGS, i = Math.min(RINGS - 1, Math.floor(v)), t = this.tops;
            return mix(mix(t[i * SIDES + k] || 0, t[i * SIDES + k1] || 0, fu), mix(t[(i + 1) * SIDES + k] || 0, t[(i + 1) * SIDES + k1] || 0, fu), v - i);
        }
        /** World height of the rock over a point, or null beside it. */
        heightAt(x, z) {
            const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz);
            if (d > this.reach) {
                return null;
            }
            const a = Math.atan2(dz, dx), top = this.topAt(a, d);
            if (top !== null) {
                return top;
            }
            /* Overhangs: the highest ledge over the point is its height. */
            for (let y = this.h; y >= -FOOT; y -= 0.225) {
                if (this.radiusAt(a, y) >= d) {
                    return this.y + y;
                }
            }
            return null;
        }
        /** How deep a point of the world is in the rock, below 0 outside, about. @param {number} x @param {number} y @param {number} z */
        depthAt(x, y, z) {
            const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), wall = this.radiusAt(a, y - this.y) - d, top = this.topAt(a, d);
            return top === null ? y > this.y + this.h ? Math.min(wall, this.y + this.h - y) : wall : Math.min(Math.max(wall, 0.01), top - y);
        }
        /** Height of the top at a distance from the axis, null beside it. */
        topAt(a, d) {
            const rim = this.radiusAt(a, this.h);
            return d <= rim ? this.y + this.crest(a, d / rim) : null;
        }
        /** Do vines grow in this direction? */
        overgrown(a) {
            return Math.abs(turn(this.vine, a)) < this.spread;
        }
    }

    /** How green three corners are painted, 0 (bare stone) to 1 (moss). @param {ArrayLike<number>} paint @param {number} t */
    function mossOf(paint, t) {
        const red = (paint[t] || 0) + (paint[t + 3] || 0) + (paint[t + 6] || 0), green = (paint[t + 1] || 0) + (paint[t + 4] || 0) + (paint[t + 7] || 0);
        return clamp((green / (red || 1) - 1) / 0.45, 0, 1);
    }
    /** The highest of some triangles over a point, or null. @param {number[]} c @param {number} x @param {number} z */
    function heightOver(c, x, z) {
        let best = /** @type {number | null} */ (null);
        for (let t = 0; t < c.length; t += 9) {
            const ax = c[t] || 0, az = c[t + 2] || 0, ux = (c[t + 3] || 0) - ax, uz = (c[t + 5] || 0) - az, vx = (c[t + 6] || 0) - ax, vz = (c[t + 8] || 0) - az, px = x - ax, pz = z - az;
            const full = ux * vz - uz * vx, s = (px * vz - pz * vx) / full, r = (ux * pz - uz * px) / full;
            if (s < -1e-3 || r < -1e-3 || s + r > 1.001) {
                continue;
            }
            const y0 = c[t + 1] || 0, y = y0 + ((c[t + 4] || 0) - y0) * s + ((c[t + 7] || 0) - y0) * r;
            if (best === null || y > best) {
                best = y;
            }
        }
        return best;
    }

    /** The wall of a rock as a surface to climb (see climbing.js). */
    class TowerSurface {
        constructor(rock, a, y, ground) {
            this.rock = rock; this.a = a; this.y = y; this.ground = ground; this.drops = true;
        }
        /**
         * How good the holds are: vines hold outright; bare rock holds where moss
         * grows and where the stone steps in and out. Smooth, sun-baked
         * stretches between them are the dangerous ones.
         */
        grip() {
            const rock = this.rock;
            if (rock.overgrown(this.a)) {
                return 1;
            }
            const y = clamp(this.y + 0.9, 0, rock.h);
            const steps = Math.abs(rock.radiusAt(this.a, Math.min(rock.h, y + 0.8)) - rock.radiusAt(this.a, Math.max(0, y - 0.8)))
        + Math.abs(rock.radiusAt(this.a + 0.16, y) - rock.radiusAt(this.a - 0.16, y));
            return clamp(0.42 + 0.50 * rock.mossAt(this.a, y) + 0.65 * Math.min(0.5, steps), 0.08, 0.88);
        }
        /** Metres of rock still above the climber. */
        wallRise() {
            return Math.max(0, this.rock.h - this.y);
        }
        at() {
            const rock = this.rock, y = clamp(this.y + 0.9, 0, rock.h), r = rock.radiusAt(this.a, y), c = Math.cos(this.a), s = Math.sin(this.a);
            const back = Math.atan2(rock.radiusAt(this.a, y - 0.7) - rock.radiusAt(this.a, Math.min(rock.h, y + 0.7)), 1.4);
            return { x: rock.x + c * r, y: rock.y + this.y, z: rock.z + s * r, nx: c, nz: s, lean: back, safe: rock.overgrown(this.a), grip: this.grip() };
        }
        floor() {
            const r = this.rock.radiusAt(this.a, 0.9) + 0.4;
            return this.ground(this.rock.x + Math.cos(this.a) * r, this.rock.z + Math.sin(this.a) * r) - this.rock.y;
        }
        move(up, side) {
            this.y += up;
            /* Facing the rock, right is where the angle falls. */
            this.a -= side / this.rock.radiusAt(this.a, clamp(this.y, 0, this.rock.h));
            if (this.y > this.rock.h - 0.9) {
                return up > 0 ? "top" : null;
            }
            const floor = this.floor();
            if (this.y <= floor) {
                this.y = floor; return up < 0 ? "bottom" : null;
            }
            return null;
        }
        /** Can someone at the end of a ladder reach the edge? */
        get atTop() {
            return this.y > this.rock.h - 2.6;
        }
        /** The rim once the hands reach it, as RockFace.edge(). */
        edge() {
            const rock = this.rock, c = Math.cos(this.a), s = Math.sin(this.a), r = rock.radiusAt(this.a, rock.h);
            function on(d) {
                const x = rock.x + c * (r - d), z = rock.z + s * (r - d); return { x: x, y: rock.heightAt(x, z), z: z };
            }
            const rim = on(0.12), to = on(0.62);
            if (rim.y - rock.y - this.y > 1.45) {
                return null;
            }
            return { x: rim.x, y: rim.y, z: rim.z, nx: -c, nz: -s, to: to };
        }
        exit(end) {
            const rock = this.rock, d = end === "top" ? rock.radiusAt(this.a, rock.h) - 0.9 : rock.radiusAt(this.a, 0.9 + this.y) + 0.55;
            const x = rock.x + Math.cos(this.a) * d, z = rock.z + Math.sin(this.a) * d;
            return { x: x, y: end === "top" ? rock.heightAt(x, z) : this.ground(x, z), z: z };
        }
    }

    /** All rocks of the island with the questions the game asks about them. */
    class VineRockField {
        constructor(rocks, ground) {
            this.rocks = rocks; this.ground = ground; this.group = null; this.look = null;
        }
        /** Takes away rocks that stand where something was built before they existed. */
        giveWay(built, margin) {
            this.rocks = this.rocks.filter(function (rock) {
                const blocked = built.some(function (b) {
                    return Math.hypot(b.x - rock.x, b.z - rock.z) < rock.reach + margin;
                });
                if (blocked && rock.meshes) {
                    rock.meshes.forEach(function (mesh) {
                        mesh.visible = false;
                    });
                }
                return !blocked;
            });
        }
        /** The rock whose room a point is in, margin metres around it: for what is planted and built. */
        near(x, z, margin) {
            return this.within(x, z, margin, "room");
        }
        /** The rock a point is on or beside, margin metres around it. @param {number} x @param {number} z @param {number} margin */
        at(x, z, margin) {
            return this.within(x, z, margin, "reach");
        }
        /** @param {number} x @param {number} z @param {number} margin @param {"room" | "reach"} size */
        within(x, z, margin, size) {
            for (let i = 0; i < this.rocks.length; i++) {
                const r = this.rocks[i], reach = r[size] + margin;
                if (Math.abs(x - r.x) < reach && Math.abs(z - r.z) < reach && Math.hypot(x - r.x, z - r.z) < reach) {
                    return r;
                }
            }
            return null;
        }
        /** Top of a rock under someone at height y, or null. Its walls carry nobody. */
        floorAt(x, z, y) {
            const rock = this.at(x, z, 0), h = rock ? rock.topAt(Math.atan2(z - rock.z, x - rock.x), Math.hypot(x - rock.x, z - rock.z)) : null;
            return h !== null && y > h - 0.9 ? h : null;
        }
        /** Pushes a body of a radius at height y out of the rock. */
        resolve(x, z, y, radius) {
            const rock = this.at(x, z, radius);
            if (!rock || this.floorAt(x, z, y) !== null) {
                return { x: x, z: z };
            }
            const dx = x - rock.x, dz = z - rock.z, d = Math.hypot(dx, dz) || 0.01, r = rock.radiusAt(Math.atan2(dz, dx), y - rock.y + 0.9) + radius;
            if (y > rock.y + rock.h || d >= r) {
                return { x: x, z: z };
            }
            return { x: rock.x + dx / d * r, z: rock.z + dz / d * r };
        }
        /** Free way of a ray in metres, at most limit. */
        sight(x, y, z, dx, dy, dz, limit) {
            const rock = this.at(x, z, limit);
            if (!rock) {
                return limit;
            }
            for (let s = 0.4; s < limit; s += 0.4) {
                const h = rock.heightAt(x + dx * s, z + dz * s);
                if (h !== null && y + dy * s < h + 0.15) {
                    return Math.max(0.3, s - 0.5);
                }
            }
            return limit;
        }
        /** Climb from where someone stands and looks: up from the foot or down from the top. */
        climbFrom(x, y, z, fx, fz) {
            const rock = this.at(x, z, 1.5);
            if (!rock) {
                return null;
            }
            const dx = x - rock.x, dz = z - rock.z, d = Math.hypot(dx, dz) || 0.01, a = Math.atan2(dz, dx), out = (dx * fx + dz * fz) / d;
            if (y > rock.y + rock.h - 0.9) {
                return rock.overgrown(a) && out > 0.3 && d > rock.radiusAt(a, rock.h) - 1.7 ? { surface: new TowerSurface(rock, a, rock.h - 1.0, this.ground), down: true, safe: true } : null;
            }
            if (out > -0.35 || d > rock.radiusAt(a, y - rock.y + 0.9) + 1.3) {
                return null;
            }
            return { surface: new TowerSurface(rock, a, y - rock.y, this.ground), down: false, safe: rock.overgrown(a) };
        }
    }

    /* ---------- Meshes ---------- */
    /** Beyond this distance (m) a leaf is two triangles instead of eight; beyond the other the rock is simpler. */
    const VINES_FAR = 110, ROCK_FAR = 300;
    /**
     * Strands along the wall and over the edge, with leaves and a few flowers. pieces: the
     * shapes of parts/ivy: leaf (1 m long, along y from its stalk, facing z), flower (life size) and stem (1 m along y, radius 1).
     * @param {any} THREE @param {TowerRock} rock @param {{ leaf: any, flower: any, stem: any }} pieces @param {number} seed
     */
    function vineGeometry(THREE, rock, pieces, seed) {
        const r = InselAdventure.SeededRandom.source(seed), pos = /** @type {number[]} */ ([]), nor = /** @type {number[]} */ ([]), col = /** @type {number[]} */ ([]), idx = /** @type {number[]} */ ([]);
        const up = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3();
        /** Point s metres up the wall in a direction, lift above the rock. @param {number} a @param {number} s @param {number} lift */
        function wall(a, s, lift) {
            const over = s - rock.h;
            let d, y;
            if (over > 0) {
                const rim = rock.radiusAt(a, rock.h); d = Math.max(0.2, rim - over); y = rock.crest(a, d / rim) + lift;
            } else {
                d = rock.radiusAt(a, s) + lift; y = s;
            }
            return new THREE.Vector3(Math.cos(a) * d, y, Math.sin(a) * d);
        }
        /** @param {number} a @param {number} s */
        function frame(a, s) {
            up.copy(wall(a, s + 0.25, 0)).sub(wall(a, s - 0.25, 0)).normalize();
            side.set(-Math.sin(a), 0, Math.cos(a));
            out.crossVectors(side, up).normalize();
            if (out.x * Math.cos(a) + out.z * Math.sin(a) < 0 && out.y < 0.2) {
                out.negate();
            }
        }
        /** Adds a piece. where(corner): its place; x, y, z: its axes, for the light. @param {any} piece @param {(v: any) => any} where @param {any} x @param {any} y @param {any} z @param {number[]} tint */
        function add(piece, where, x, y, z, tint) {
            const at = piece.attributes.position, light = piece.attributes.normal, paint = piece.attributes.color, first = pos.length / 3, v = new THREE.Vector3();
            let i;
            for (i = 0; i < at.count; i++) {
                where(v.fromBufferAttribute(at, i)).toArray(pos, pos.length);
                v.set(0, 0, 0).addScaledVector(x, light.getX(i)).addScaledVector(y, light.getY(i)).addScaledVector(z, light.getZ(i)).toArray(nor, nor.length);
                col.push(paint.getX(i) * (tint[0] || 0), paint.getY(i) * (tint[1] || 0), paint.getZ(i) * (tint[2] || 0));
            }
            for (i = 0; i < piece.index.count; i++) {
                idx.push(first + piece.index.getX(i));
            }
        }
        /** @param {number} a @param {number} s @param {number} size */
        function leaf(a, s, size) {
            frame(a, s);
            const base = wall(a, s, 0.05 + r() * 0.16), swing = (r() - 0.5) * 2.0, c = Math.cos(swing), sn = Math.sin(swing);
            /* Leaves hang down and stand off the wall like roof tiles. */
            const tip = up.clone().multiplyScalar(-c).addScaledVector(side, sn).addScaledVector(out, 0.25 + r() * 0.5).normalize();
            const wide = new THREE.Vector3().crossVectors(out, tip).normalize(), face = new THREE.Vector3().crossVectors(tip, wide).normalize();
            if (face.dot(out) < 0) {
                face.negate();
            }
            face.lerp(out, 0.35).normalize();
            const tone = 0.55 + r() * 0.55, young = r() < 0.16;
            add(pieces.leaf, function (v) {
                return base.clone().addScaledVector(tip, size * v.y).addScaledVector(wide, size * v.x).addScaledVector(out, size * v.z);
            }, wide, tip, face,
            young ? [2.6 * tone, 1.75 * tone, 1.55 * tone] : [tone, tone, tone]);
        }
        /** @param {number} a @param {number} s */
        function flower(a, s) {
            frame(a, s);
            const c = wall(a, s, 0.22);
            add(pieces.flower, function (v) {
                return c.clone().addScaledVector(side, v.x).addScaledVector(up, v.y).addScaledVector(out, v.z);
            }, side, up, out, [1, 1, 1]);
        }
        /** @param {number} a0 @param {number} from @param {number} to @param {number} thick @param {number} leaves */
        function strand(a0, from, to, thick, leaves) {
            const ph = r() * 6, steps = Math.ceil((to - from) / 0.4), bark = [0.87 + r() * 0.33, 1, 1];
            let last = /** @type {any} */ (null);
            for (let i = 0; i <= steps; i++) {
                const s = mix(from, to, i / steps), a = a0 + (0.22 * Math.sin(s * 0.55 + ph) + 0.10 * Math.sin(s * 1.7 + ph * 2)) / rock.r, w = thick * mix(1, 0.45, i / steps);
                frame(a, s);
                const here = { at: wall(a, s, w * 0.8 + 0.02 * Math.sin(s * 3 + ph)), side: side.clone(), out: out.clone(), w: w };
                if (last) {
                    add(pieces.stem, function (v) {
                        const end = v.y > 0.5 ? here : last;
                        return end.at.clone().addScaledVector(end.side, v.x * end.w).addScaledVector(end.out, v.z * end.w);
                    }, side, up, out, bark);
                }
                last = here;
                for (let k = 0; k < leaves; k++) {
                    if (r() < 0.8) {
                        leaf(a + (r() + r() - 1) * 0.62 / rock.r, s + (r() - 0.5) * 0.4, 0.13 + r() * 0.16);
                    }
                }
            }
        }
        const strands = Math.round(rock.spread * rock.r * 5.5);
        let i;
        for (i = 0; i < strands; i++) {
            strand(rock.vine + ((i + 0.5) / strands * 2 - 1) * (rock.spread - 0.03), -0.4, rock.h + 0.5 + r() * 1.5, 0.022 + r() * 0.030, 7);
        }
        /* A few stragglers all around, too thin to climb. */
        for (i = 0; i < 9; i++) {
            const top = rock.h + 0.6, hang = 1.5 + r() * rock.h * 0.45; strand(r() * TAU, top - hang, top, 0.014, 5);
        }
        for (i = 0; i < 26; i++) {
            flower(rock.vine + (r() - 0.5) * 2 * rock.spread, 1 + r() * (rock.h - 1));
        }
        return InselAdventure.MeshTools.bufferGeometry(THREE, { position: pos, normal: nor, color: col }, idx);
    }

    /** The corners of an attribute one triangle after the other. @param {any} attribute @param {any} order */
    function unrolled(attribute, order) {
        const out = new Float32Array((order || attribute).count * 3);
        for (let i = 0; i < out.length / 3; i++) {
            for (let k = 0; k < 3; k++) {
                out[i * 3 + k] = attribute.getComponent(order ? order.getX(i) : i, k);
            }
        }
        return out;
    }
    /**
     * The rock of a place, measured from its file.
     * @param {any} place one of "rocks" in data/world.js @param {any} parts the shapes of its file by name @param {(x: number, z: number) => number} ground
     */
    function rockOf(place, parts, ground) {
        let low = Infinity;
        const shape = parts.rock;
        for (let k = 0; k < 8; k++) {
            low = Math.min(low, ground(place.x + Math.cos(k * 0.785) * place.r, place.z + Math.sin(k * 0.785) * place.r));
        }
        return new TowerRock(Object.assign({ y: low }, place), shape.userData.top, unrolled(shape.attributes.position, shape.index), shape.attributes.color && unrolled(shape.attributes.color, shape.index));
    }

    /**
     * options: { places ("rocks" of data/world.js), models (ModelStore), ground(x, z), rockMaterial }
     * - returns a VineRockField with .group.
     * @param {any} THREE @param {any} options
     */
    function create(THREE, options) {
        const FarShapes = InselAdventure.FarShapes, ivy = options.models.shapes("parts/ivy"), farIvy = { leaf: FarShapes.of(THREE, ivy.leaf), flower: ivy.flower, stem: ivy.stem };
        options.rockMaterial.vertexColors = true;
        const leaves = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), group = new THREE.Group();
        const rocks = options.places.map(function (/** @type {any} */ place, /** @type {number} */ i) {
            const parts = options.models.shapes(place.model), shapes = Object.keys(parts).map(function (name) {
                    return parts[name];
                }), rock = rockOf(place, parts, options.ground);
            /** @param {any[]} list */
            function whole(list) {
                const g = InselAdventure.MeshTools.mergeParts(THREE, list.map(function (geo) {
                    return { geo: geo };
                }));
                g.deleteAttribute("uv");
                return g;
            }
            /* The rock surface takes the size of its larger pattern from the scale. */
            /** @param {any} g */
            function small(g) {
                return g.scale(1 / rock.r, 1 / rock.r, 1 / rock.r);
            }
            rock.levels = {
                rock: [whole(shapes), whole(shapes.map(function (shape) {
                    return FarShapes.of(THREE, shape);
                }))].map(small),
                vines: [vineGeometry(THREE, rock, ivy, 760 + i * 3), vineGeometry(THREE, rock, /** @type {any} */ (farIvy), 760 + i * 3)].map(small)
            };
            rock.meshes = [new THREE.Mesh(rock.levels.rock[0], options.rockMaterial), new THREE.Mesh(rock.levels.vines[0], leaves)];
            rock.meshes.forEach(function (/** @type {any} */ mesh) {
                mesh.scale.setScalar(rock.r);
                mesh.position.set(rock.x, rock.y, rock.z);
                mesh.castShadow = mesh.receiveShadow = true;
                group.add(mesh);
            });
            return rock;
        });
        const field = new VineRockField(rocks, options.ground);
        field.group = group;
        /** Choose the detail of the rock and its vines for a viewer at (x, z). */
        field.look = function (/** @type {number} */ x, /** @type {number} */ z) {
            rocks.forEach(function (/** @type {any} */ rock) {
                const d = Math.hypot(rock.x - x, rock.z - z);
                rock.meshes[0].geometry = rock.levels.rock[d > ROCK_FAR ? 1 : 0];
                rock.meshes[1].geometry = rock.levels.vines[d > VINES_FAR ? 1 : 0];
            });
        };
        return field;
    }

    const api = { TowerRock: TowerRock, TowerSurface: TowerSurface, VineRockField: VineRockField, rockOf: rockOf, create: create };
    InselAdventure.VineRocks = api;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
