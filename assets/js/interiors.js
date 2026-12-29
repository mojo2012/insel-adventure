/**
 * Insel Adventure - places the player can walk into.
 *
 * CaveField describes a cave as rounded passages between nodes: how far a
 * point is from the rock, where the floor is and how much daylight arrives.
 * SolidBoxes holds walls, stairs, decks and roofs of buildings. Both answer
 * the same questions: what do the feet stand on, how far does a body have to
 * move out of the wall, and how far may the camera go. No DOM, no Three.js.
 *
 * Local frame of a cave: x to the side, y up from the door sill, z out of
 * the hill (the mouth is at z = 0, the depths have negative z).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.caves)) {
        require("./data/caves.js");
    }
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp;

    /* The shapes are data/caves.js. */
    const PLANS = InselAdventure.GameData.caves;

    /* Rock around a window: metres beside it, and metres before the hill. */
    const FRAME = 2.8, AHEAD = 2.6;

    class CaveField {
    /** groundAt(x, z) is the terrain height; noise a NoiseField. */
        constructor(place, plan, groundAt, noise) {
            this.place = place;
            this.plan = PLANS[plan];
            this.planName = plan;
            this.groundAt = groundAt;
            this.noise = noise;
            this.seed = place.x * 0.13 + place.z * 0.07;
            const paths = this.plan.paths.concat(this.plan.windows || []), segments = this.segments = [];
            const box = this.bounds = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: 5.6 };
            paths.forEach(function (path) {
                path.forEach(function (n, i) {
                    if (i + 1 < path.length) {
                        segments.push([n, path[i + 1]]);
                    }
                    if (n[0] > 5 && n[3] > 3) {
                        return;
                    }
                    box.x0 = Math.min(box.x0, n[1] - n[3] - 1.6); box.x1 = Math.max(box.x1, n[1] + n[3] + 1.6);
                    box.y0 = Math.min(box.y0, n[2] - 1.2); box.y1 = Math.max(box.y1, n[2] + n[4] + 1.6);
                    box.z0 = Math.min(box.z0, n[0] - n[3] - 1.6);
                });
            });
            const door = this.plan.paths[0][1];
            this.door = { r: door[3], h: door[4] };
            box.x0 = Math.min(box.x0, -door[3] - 4.4); box.x1 = Math.max(box.x1, door[3] + 4.4);
            box.y1 = Math.max(box.y1, door[4] + 4.4);
            (this.plan.windows || []).forEach(function (w) {
                box.x0 = Math.min(box.x0, w[1][1] - w[1][3] - FRAME - 1.2); box.x1 = Math.max(box.x1, w[1][1] + w[1][3] + FRAME + 1.2);
            });
            this.reach = Math.max(-box.z0, box.x1, -box.x0) + 10;
            this.lowest = box.y0 + 1.2;
            this.at = { floor: 0, wall: 0, size: 1 };
        }
        toLocal(x, z) {
            const p = this.place, dx = x - p.x, dz = z - p.z;
            return { x: dx * p.uz - dz * p.ux, z: dx * p.ux + dz * p.uz };
        }
        toWorld(x, z) {
            const p = this.place;
            return { x: p.x + x * p.uz + z * p.ux, z: p.z - x * p.ux + z * p.uz };
        }
        near(x, z, margin) {
            return Math.hypot(x - this.place.x, z - this.place.z) < this.reach + (margin || 0);
        }

        /** Is a point much too far from a passage for it to matter? */
        apart(segment, x, z) {
            const a = segment[0], b = segment[1], far = Math.max(a[3], b[3]) * 1.6 + 4;
            return z < Math.min(a[0], b[0]) - far || z > Math.max(a[0], b[0]) + far || x < Math.min(a[1], b[1]) - far || x > Math.max(a[1], b[1]) + far;
        }
        /** Distance to the walls (negative in the open) and the floor below. */
        probe(x, y, z) {
            const dug = this.plan.pool || this.plan.lava ? this.dugAt(x, z) : 0;
            let wall = 1e9, size = 1, floorSum = 0, weight = 0;
            const square = this.plan.square ? 5 : 2.6;
            for (let i = 0; i < this.segments.length; i++) {
                /* A large mine has many galleries, and most of them are far away. */
                if (this.plan.large && this.apart(this.segments[i], x, z)) {
                    continue;
                }
                const a = this.segments[i][0], b = this.segments[i][1], dz = b[0] - a[0], dx = b[1] - a[1];
                const t = clamp(((z - a[0]) * dz + (x - a[1]) * dx) / (dz * dz + dx * dx), 0, 1), e = t * t * (3 - 2 * t);
                const d = Math.hypot(z - a[0] - dz * t, x - a[1] - dx * t), r = mix(a[3], b[3], e), h = mix(a[4], b[4], e), f = mix(a[2], b[2], t);
                const up = Math.max(0, y - f), q = Math.pow(Math.pow(d / r, square) + Math.pow(up / h, square), 1 / square);
                let dist = (q - 1) * Math.min(r, h);
                /* A window sill is above the floor of the room. */
                if (y < f - dug) {
                    dist = Math.max(dist, f - dug - y);
                }
                if (dist < wall) {
                    size = r;
                }
                const k = Math.exp(-5 * Math.max(0, d / r - 0.6)) + 1e-9;
                if (i < this.segments.length - (this.plan.windows || []).length) {
                    floorSum += f * k; weight += k;
                }
                const s = clamp(0.5 + (wall - dist) / 1.0, 0, 1);
                wall = wall > 1e8 ? dist : mix(wall, dist, s) - 0.25 * s * (1 - s);
            }
            if (!weight) {
                floorSum = this.lowest; weight = 1; wall = 5;
            }
            this.at.floor = floorSum / weight;
            this.at.wall = wall;
            this.at.size = size;
            return this.at;
        }
        /** How deep the floor is dug out for water or lava. */
        dugAt(x, z) {
            const plan = this.plan;
            let deep = 0;
            if (plan.pool) {
                deep += 1.0 * clamp(1.15 - Math.hypot(z - plan.pool[0], x - plan.pool[1]) / plan.pool[3], 0, 0.7);
            }
            (plan.lava || []).forEach(function (l) {
                deep += 2.2 * clamp(1.15 - Math.hypot(z - l[0], x - l[1]) / l[3], 0, 0.75);
            });
            return deep;
        }
        floorLocal(x, z) {
            return this.floorOf(this.probe(x, 1, z), x, z);
        }
        /** The rough floor from a probe at any height above x, z. */
        floorOf(probe, x, z) {
            return probe.floor - this.dugAt(x, z) + 0.03 + 0.035 * this.noise.value(x * 0.9 + this.seed, z * 0.9);
        }
        /** Distance to the rough rock wall, negative inside the cave. */
        wallLocal(x, y, z) {
            const wall = this.probe(x, y, z).wall;
            if (wall > 1.5 || wall < -2.5) {
                return wall;
            }
            /* Narrow windows are cut cleaner than wide halls. */
            const n = this.noise, s = this.seed, rough = (this.plan.square ? 0.6 : 1) * clamp((this.at.size - 0.4) / 1.4, 0.25, 1);
            const layer = y * 1.5 + 0.8 * n.value(x * 0.25 + s, z * 0.25), step = layer - Math.floor(layer);
            return wall + rough * (0.24 * n.value(x * 0.55 + y * 0.31 + s, z * 0.55 - y * 0.27) + 0.13 * n.value(x * 1.4 - y * 1.1, z * 1.4 + y * 0.9 + s) +
        0.10 * (step - 0.5) * (0.5 + n.value(s, layer - step)));
        }
        caveLocal(x, y, z) {
            /* wallLocal has just probed this spot. */
            const wall = this.wallLocal(x, y, z);
            return Math.max(wall, this.floorOf(this.at, x, z) - y);
        }

        /** Rock around the mouth, rough and layered. */
        outcropLocal(x, y, z) {
            const r = this.door.r + (this.plan.square ? 2.0 : 2.7), h = this.door.h + (this.plan.square ? 1.3 : 2.0), n = this.noise, s = this.seed;
            const q = Math.pow(Math.pow(Math.abs(x) / r, 3) + Math.pow(Math.max(0, y) / h, 3) + Math.pow(Math.abs(z + 2.6) / 3.3, 3), 1 / 3);
            const layer = y * 0.9 + 0.7 * n.value(x * 0.3 + s, z * 0.3 + 5), step = layer - Math.floor(layer);
            return (q - 1) * 3.0 + 0.75 * n.value(x * 0.42 + s, y * 0.42 + z * 0.35) + 0.30 * n.value(x * 1.1 + z * 0.8, y * 1.1 + s) + 0.32 * (step - 0.5);
        }
        /**
         * Rock around the windows. The sheet of the cliff stands a little before
         * the hill and leaves wide gaps for them; this closes the space between.
         */
        frameLocal(x, y, z) {
            const windows = this.plan.windows;
            let best = 9;
            for (let i = 0; windows && i < windows.length; i++) {
                const a = windows[i][0], b = windows[i][1], t = (z - a[0]) / (b[0] - a[0]);
                if (t < 0.2 || t > 1) {
                    continue;
                }
                const r = mix(a[3], b[3], t), h = mix(a[4], b[4], t) / 2, dx = Math.abs(x - mix(a[1], b[1], t)) / (r + FRAME), dy = Math.abs(y - mix(a[2], b[2], t) - h) / (h + FRAME);
                if (dx > 1.6 || dy > 1.6) {
                    continue;
                }
                const ring = (Math.pow(Math.pow(dx, 2.6) + Math.pow(dy, 2.6), 1 / 2.6) - 1) * (r + FRAME), n = this.noise, s = this.seed;
                const layer = y * 0.9 + 0.7 * n.value(x * 0.3 + s, z * 0.3 + 5), step = layer - Math.floor(layer);
                /* As the hill, only further out. */
                const before = this.toWorld(x, z - AHEAD), front = (y + this.place.h - this.groundAt(before.x, before.z)) * 0.4;
                best = Math.min(best, Math.max(ring, front) + 0.35 * n.value(x * 0.42 + s, y * 0.42 + z * 0.35) + 0.22 * n.value(x * 1.1 + z * 0.8, y * 1.1 + s) + 0.24 * (step - 0.5));
            }
            return best;
        }
        /** Rock that stands out of the hill. */
        bulgeLocal(x, y, z) {
            return Math.min(z > -7 ? this.outcropLocal(x, y, z) : 9, this.frameLocal(x, y, z));
        }
        /** Positive in the air, negative in rock; skin tells hidden soil surface. */
        solidLocal(x, y, z) {
            const world = this.toWorld(x, z), above = y + this.place.h - this.groundAt(world.x, world.z);
            /* Hidden a little below the soil, but right up to it around the gap in the ground, or one could look in under its edge. */
            const soil = (above + (Math.abs(above) < 1 && this.cutAway(x, y - above, z, 0.8) ? 0.07 : 0.15)) * 0.75;
            return Math.max(Math.min(soil, this.bulgeLocal(x, y, z)), -this.caveLocal(x, y, z));
        }
        isSkin(x, y, z) {
            return this.caveLocal(x, y, z) > 0.55 && this.bulgeLocal(x, y, z) > 0.12 && !this.cutAway(x, y + 0.15, z, 2.5);
        }
        /**
         * Where the ground shader leaves the hill out: the way from inside to
         * outside as [x, z], the sill, half the width at both ends and the share
         * of the way after which it widens. See GroundCover.surface.
         */
        openings() {
            if (!this.cuts) {
                const r = this.door.r;
                this.cuts = [{ from: [0, -6], to: [0, 5.4], sill: 0, r0: r, r1: r + (3.4 - r) * 0.55, flare: 0.62 }].concat((this.plan.windows || []).map(function (w) {
                    /* As far as the cut cliff reaches; the rest is open air. */
                    const a = w[0], b = w[1], t = (5.4 - a[0]) / (b[0] - a[0]);
                    return { from: [a[1], a[0]], to: [mix(a[1], b[1], t), 5.4], sill: a[2], r0: a[3], r1: mix(a[3], b[3], t), flare: 0 };
                }));
            }
            return this.cuts;
        }
        /** Is ground at this point left out, or closer than a margin to such a gap? The rock has to close it there. */
        cutAway(x, y, z, margin) {
            return this.openings().some(function (o) {
                const ax = o.to[0] - o.from[0], az = o.to[1] - o.from[1], dx = x - o.from[0], dz = z - o.from[1], long = ax * ax + az * az;
                const s = (dx * ax + dz * az) / long, over = margin / Math.sqrt(long);
                if (s <= -over || s >= 1 + over) {
                    return false;
                }
                const wide = mix(o.r0, o.r1, clamp((s - o.flare) / (1 - o.flare), 0, 1)) + 0.25, high = wide * 1.62;
                if (y - o.sill <= 0.02 * high - margin) {
                    return false;
                }
                return Math.pow(Math.hypot(dx - ax * s, dz - az * s) / (wide + margin), 2.6) + Math.pow(Math.max(0, y - o.sill) / (high + margin), 2.6) < 1;
            });
        }

        /** Share of daylight at a point: through the mouth and the windows. */
        daylight(x, y, z) {
            if (z > 0.5) {
                return 1;
            }
            let d = Math.hypot(Math.max(0, -1 - z), x * 0.8), light = 1 / (1 + Math.pow(d / (this.plan.windows ? 8 : 5), 2.4));
            if (this.plan.paths[0].length > 4) {
                light *= Math.exp(Math.min(0, z + 4) * 0.14);
            }
            (this.plan.windows || []).forEach(function (w) {
                d = Math.hypot(z + 1, (x - w[1][1]) * 0.9, (y - 2) * 0.5);
                light = Math.max(light, 0.9 / (1 + Math.pow(d / 11, 2.4)));
            });
            return Math.max(0.012, light);
        }

        /**
         * The mouth and the windows that can be seen from a point, as spheres
         * { x, y, z, r } in the world; null close to the mouth. Walls are taken
         * thinner than they are, so that none is ever missing.
         */
        exitsFrom(x, y, z) {
            const self = this, from = this.toLocal(x, z), up = y - this.place.h;
            if (from.z > -5) {
                return null;
            }
            if (!this.exits) {
                this.exits = [[0.5, 0, 0, this.door.r, this.door.h]].concat((this.plan.windows || []).map(function (w) {
                    return w[1];
                }));
            }
            return this.exits.filter(function (e) {
                for (let i = -2; i <= 2; i++) {
                    for (let j = 0; j <= 3; j++) {
                        if (self.clear(from.x, up, from.z, e[1] + e[3] * i / 2, e[2] + 0.1 + e[4] * j / 3, e[0])) {
                            return true;
                        }
                    }
                }
                return false;
            }).map(function (e) {
                const at = self.toWorld(e[1], e[0]);
                return { x: at.x, y: self.place.h + e[2] + e[4] / 2, z: at.z, r: Math.hypot(e[3], e[4] / 2) + 1 };
            });
        }
        /** Free way between two local points, walls half a metre thinner. */
        clear(x, y, z, tx, ty, tz) {
            const steps = Math.ceil(Math.hypot(tx - x, ty - y, tz - z) / 0.6);
            for (let i = 1; i < steps; i++) {
                const t = i / steps;
                if (this.probe(mix(x, tx, t), mix(y, ty, t), mix(z, tz, t)).wall > 0.6) {
                    return false;
                }
            }
            return true;
        }

        /** In the open space of the cave with the feet at height y? */
        contains(x, z, y) {
            if (!this.near(x, z)) {
                return false;
            }
            const l = this.toLocal(x, z);
            return l.z < this.bounds.z1 && l.z > this.bounds.z0 && this.probe(l.x, y - this.place.h + 0.9, l.z).wall < 0.25;
        }
        /** Floor for feet at height y, or null outside of the cave. */
        floorAt(x, z, y) {
            if (!this.contains(x, z, y)) {
                return null;
            }
            const l = this.toLocal(x, z);
            return this.floorLocal(l.x, l.z) + this.place.h;
        }
        /** Keeps a body in the open space; returns world x and z. */
        resolve(x, z, y, radius) {
            if (!this.contains(x, z, y)) {
                return null;
            }
            const l = this.toLocal(x, z), h = y - this.place.h + 1.1, e = 0.12;
            /* The cut through the hill has walls as far as the hill reaches. */
            const cut = l.z < 0.8 || this.groundAt(x, z) > this.place.h + 0.6;
            for (let i = 0; i < 4 && cut; i++) {
                let d = this.wallLocal(l.x, h, l.z) + radius;
                if (d <= 0) {
                    break;
                }
                const gx = this.wallLocal(l.x + e, h, l.z) - this.wallLocal(l.x - e, h, l.z), gz = this.wallLocal(l.x, h, l.z + e) - this.wallLocal(l.x, h, l.z - e);
                const g = Math.hypot(gx, gz) || 1;
                d = Math.min(d, 0.3);
                l.x -= gx / g * d; l.z -= gz / g * d;
            }
            return this.toWorld(l.x, l.z);
        }
        /** Pushes a body of a radius and height, feet at y, out of the rock around the mouth and the windows. */
        keepOut(x, z, y, radius, tall) {
            if (!this.near(x, z) || Math.abs(y - this.place.h) > 12) {
                return { x: x, z: z };
            }
            const self = this, l = this.toLocal(x, z), feet = y - this.place.h, e = 0.12;
            let moved = false;
            if (l.z < -7 || l.z > 8) {
                return { x: x, z: z };
            }
            /* The way through the mouth has walls of its own, see resolve. */
            const path = this.plan.paths[0];
            let k = 0;
            while (k < path.length - 2 && path[k + 1][0] > l.z) {
                k++;
            }
            if (Math.abs(l.x - mix(path[k][1], path[k + 1][1], clamp((l.z - path[k][0]) / (path[k + 1][0] - path[k][0]), 0, 1))) < this.door.r * (l.z < 0.8 ? 1 : 0.8)) {
                return { x: x, z: z };
            }
            function rock(px, h, pz) {
                return Math.max(self.bulgeLocal(px, h, pz), -self.caveLocal(px, h, pz));
            }
            for (let i = 0; i < 6; i++) {
                const h = feet + mix(0.5, Math.max(0.6, (tall || 1.7) - 0.15), i % 3 / 2);
                let d = rock(l.x, h, l.z);
                if (d >= radius) {
                    continue;
                }
                const gx = rock(l.x + e, h, l.z) - rock(l.x - e, h, l.z), gz = rock(l.x, h, l.z + e) - rock(l.x, h, l.z - e), g = Math.hypot(gx, gz);
                if (g < 0.02) {
                    continue;
                }
                d = Math.min(radius - d, 0.3);
                l.x += gx / g * d; l.z += gz / g * d; moved = true;
            }
            return moved ? this.toWorld(l.x, l.z) : { x: x, z: z };
        }
        /** Moves a point with a height out of the rock until it has a margin; walls lean in overhead. */
        keepOff(x, y, z, margin) {
            const l = this.toLocal(x, z);
            let h = y - this.place.h;
            const e = 0.12;
            if (l.z > 0.5) {
                return { x: x, y: y, z: z };
            }
            for (let i = 0; i < 8; i++) {
                h = Math.max(h, this.floorLocal(l.x, l.z) + margin);
                let d = this.wallLocal(l.x, h, l.z) + margin;
                if (d <= 0) {
                    break;
                }
                const gx = this.wallLocal(l.x + e, h, l.z) - this.wallLocal(l.x - e, h, l.z), gy = this.wallLocal(l.x, h + e, l.z) - this.wallLocal(l.x, h - e, l.z), gz = this.wallLocal(l.x, h, l.z + e) - this.wallLocal(l.x, h, l.z - e);
                const g = Math.hypot(gx, gy, gz) || 1;
                d = Math.min(d + 0.01, 0.3);
                l.x -= gx / g * d; h -= gy / g * d; l.z -= gz / g * d;
            }
            const at = this.toWorld(l.x, l.z);
            return { x: at.x, y: h + this.place.h, z: at.z };
        }
        /** Is a camera at this point free of rock? */
        open(x, y, z, margin) {
            const l = this.toLocal(x, z), h = y - this.place.h;
            if (l.z > 0.5) {
                return true;
            }
            return this.wallLocal(l.x, h, l.z) < -margin && h > this.floorLocal(l.x, l.z) + margin;
        }
    }

    /* ---------- Buildings ---------- */
    const CELL = 12, STEP = 0.62;

    class SolidBoxes {
        constructor() {
            this.cells = {}; this.count = 0;
        }
        /**
         * Box around x, z with half sizes hx, hz, turned by rot, from y0 to y1.
         * With y2 the top is a ramp from y1 at -hz to y2 at +hz.
         */
        add(box) {
            const c = box.cos = Math.cos(box.rot || 0), s = box.sin = Math.sin(box.rot || 0);
            const ex = Math.abs(c) * box.hx + Math.abs(s) * box.hz + 0.5, ez = Math.abs(s) * box.hx + Math.abs(c) * box.hz + 0.5;
            if (box.y2 == null) {
                box.y2 = box.y1;
            }
            for (let i = Math.floor((box.x - ex) / CELL); i <= Math.floor((box.x + ex) / CELL); i++) {
                for (let k = Math.floor((box.z - ez) / CELL); k <= Math.floor((box.z + ez) / CELL); k++) {
                    (this.cells[i + "," + k] = this.cells[i + "," + k] || []).push(box);
                }
            }
            this.count++;
            return box;
        }
        remove(box) {
            for (const key in this.cells) {
                const i = this.cells[key].indexOf(box);
                if (i >= 0) {
                    this.cells[key].splice(i, 1);
                }
            }
            this.count--;
        }
        at(x, z) {
            return this.cells[Math.floor(x / CELL) + "," + Math.floor(z / CELL)];
        }
        static top(b, lz) {
            return mix(b.y1, b.y2, clamp((lz + b.hz) / (2 * b.hz), 0, 1));
        }
        /**
         * Calls visit(box, lx, lz) for every closed box around a point, with the
         * point in the frame of the box, until one returns true.
         */
        some(x, z, visit) {
            const list = this.at(x, z);
            if (!list) {
                return false;
            }
            for (let i = 0; i < list.length; i++) {
                const b = list[i], dx = x - b.x, dz = z - b.z;
                if (b.off) {
                    continue;
                }   // an opened gate
                if (visit(b, dx * b.cos - dz * b.sin, dx * b.sin + dz * b.cos)) {
                    return true;
                }
            }
            return false;
        }
        /** Highest top a foot at height y can stand on or step onto, or null. */
        floorAt(x, z, y) {
            let best = null;
            this.some(x, z, function (b, lx, lz) {
                if (Math.abs(lx) > b.hx || Math.abs(lz) > b.hz) {
                    return;
                }
                const top = SolidBoxes.top(b, lz);
                if (top <= y + STEP && (best === null || top > best)) {
                    best = top;
                }
            });
            return best;
        }
        /** Pushes a body of a radius out of walls between knee and head; tall: its height. */
        resolve(x, z, y, radius, tall) {
            const list = this.at(x, z);
            if (!list) {
                return { x: x, z: z };
            }
            /* Every push moves the point the next box is tested with. */
            for (let i = 0; i < list.length; i++) {
                const b = list[i], dx = x - b.x, dz = z - b.z;
                let lx = dx * b.cos - dz * b.sin, lz = dx * b.sin + dz * b.cos;
                const ox = b.hx + radius - Math.abs(lx), oz = b.hz + radius - Math.abs(lz);
                if (b.off || ox <= 0 || oz <= 0 || SolidBoxes.top(b, lz) <= y + STEP || b.y0 >= y + (tall || 1.65) || b.slab && y < b.y0) {
                    continue;
                }
                if (ox < oz) {
                    lx += lx < 0 ? -ox : ox;
                } else {
                    lz += lz < 0 ? -oz : oz;
                }
                x = b.x + lx * b.cos + lz * b.sin; z = b.z - lx * b.sin + lz * b.cos;
            }
            return { x: x, z: z };
        }
        /** Lowest underside above a point, or null under the open sky. */
        ceilingAt(x, z, y) {
            let best = null;
            this.some(x, z, function (b, lx, lz) {
                if (Math.abs(lx) <= b.hx && Math.abs(lz) <= b.hz && b.y0 > y && (best === null || b.y0 < best)) {
                    best = b.y0;
                }
            });
            return best;
        }
        /** Is a point at least a margin away from every box? */
        open(x, y, z, margin) {
            return !this.some(x, z, function (b, lx, lz) {
                return Math.abs(lx) < b.hx + margin && Math.abs(lz) < b.hz + margin &&
          y > b.y0 - margin && y < SolidBoxes.top(b, lz) + margin;
            });
        }
    }

    InselAdventure.Interiors = { CaveField: CaveField, SolidBoxes: SolidBoxes, PLANS: PLANS };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Interiors;
    }
})(typeof window !== "undefined" ? window : globalThis);
