/**
 * Insel Adventure - where hands and feet hold on while climbing.
 *
 * Every hand and foot looks for its own hold on the stone one sees, keeps it
 * while the body moves past and then reaches for the next one, always a hand
 * together with the foot of the other side. The hips and the chest keep close to
 * the rock, so that nobody hangs in the air. Only how it looks: where the
 * climber is, how fast and whether the hold breaks is said in climbing.js.
 *
 * The frame of the climber has its origin at the feet: x to the left, y along
 * the body, z towards the wall; frame: { x, y, z, face, lean } in the world.
 * feel(x, y, z, dx, dy, dz, far) -> { far, nx, ny, nz } or null is a ray against
 * the rock; without it (trunks, ladders, ropes) the holds are around the radius.
 * No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.MathUtils) {
        require("./core.js");
    }
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, smooth = MathUtils.smooth, mix = MathUtils.lerp;

    /** @typedef {{ x: number, y: number, z: number }} HoldPoint */
    /** @typedef {{ x: number, y: number, z: number, face: number, lean: number }} HoldFrame */
    /** @typedef {{ far: number, nx: number, ny: number, nz: number }} HoldHit */
    /** @typedef {(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number) => HoldHit | null} HoldFeel */
    /** at: wrist or ankle, n: way out of the stone; room: how far forward the stone lets the knee, for feet. @typedef {{ at: HoldPoint, n: HoldPoint | null, room?: number | null }} Hold */
    /** @typedef {{ hand: boolean, side: number, pair: number, home: HoldPoint, hold: Hold | null, from: Hold | null, t: number, time: number, room: number | null }} HoldLimb */
    /** middle, direction and half length of a rung, in the world. @typedef {{ x: number, y: number, z: number, sx: number, sz: number, half: number }} HoldRung */
    /** @typedef {{ radius?: number, feel?: HoldFeel | null, rungs?: HoldRung[] | null }} HoldWall */

    /** Metres the body climbs from one reach of a hand to its next, up and to the side: long and calm rather than many small ones. */
    const STRIDE = { y: 0.86, x: 0.56 };
    /** Seconds to the next hold: slowest and fastest, and the share of a stride it takes. */
    const REACH = { slow: 0.55, fast: 0.20, share: 0.42 };
    /** Metres between the places where a limb rests and the middle of its way while climbing: the hands a little lower, the feet higher. */
    const UNDERWAY = { hand: -0.04, foot: 0.20 };
    /** Rays begin this far behind the climber and end this far before them, metres. */
    const BACK = 0.5, AHEAD = 1.15;
    /** How far the hips, the chest and the head keep from the stone; the hips further on a slope that leans back (per radian): there one goes on all fours. */
    const HIPS = 0.31, CHEST = 0.25, HEAD = 0.17, SLOPE = 0.28;
    /** Shoulder and hip in the frame and how far the wrist and the ankle get from them. */
    const SHOULDER = { x: 0.19, y: 1.36, far: 0.53 }, HIP = { x: 0.10, y: 0.90, far: 0.79 };
    /** From the wrist to the middle of the palm, and half as thick as the hand; from the ankle to the ball of the foot, forward and down. */
    const PALM = 0.085, THICK = 0.028, BALL = 0.12, SOLE = 0.09;
    /** Half as thick as a rung, and how far off the wished height one may be. */
    const RUNG = 0.021, RUNG_OFF = 0.24;
    /** How far behind an edge the palm lies. */
    const OVER = 0.07;
    /** Most a foot is pitched up against the wall, and how it hangs without a hold. */
    const PITCH = 0.55, HANGS = 0.55;
    /** Metres from home: one hand and the foot across begin higher, the others lower. */
    const STAGGER = { high: 0.18, low: -0.04 };
    /** A foot does not try for what is further out of reach than this, metres. */
    const TOO_FAR = 0.10;

    /** @returns {HoldPoint} */
    function point(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) {
        return { x: x, y: y, z: z };
    }
    /** From the frame into the world; way: a direction, not a place. @param {HoldFrame} f @param {HoldPoint} p @param {boolean} [way] @returns {HoldPoint} */
    function outOf(f, p, way) {
        const c = Math.cos(f.lean), s = Math.sin(f.lean), y = p.y * c - p.z * s, z = p.y * s + p.z * c, cf = Math.cos(f.face), sf = Math.sin(f.face), k = way ? 0 : 1;
        return point(p.x * cf + z * sf + f.x * k, y + f.y * k, z * cf - p.x * sf + f.z * k);
    }
    /** And back. @param {HoldFrame} f @param {HoldPoint} p @param {boolean} [way] @returns {HoldPoint} */
    function into(f, p, way) {
        const k = way ? 0 : 1, dx = p.x - f.x * k, y = p.y - f.y * k, dz = p.z - f.z * k, cf = Math.cos(f.face), sf = Math.sin(f.face);
        const z = dx * sf + dz * cf, c = Math.cos(f.lean), s = Math.sin(f.lean);
        return point(dx * cf - dz * sf, y * c + z * s, z * c - y * s);
    }
    function between(/** @type {HoldPoint} */ a, /** @type {HoldPoint} */ b, /** @type {number} */ t) {
        return point(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t));
    }
    function unit(/** @type {HoldPoint} */ p) {
        const l = Math.hypot(p.x, p.y, p.z) || 1; return point(p.x / l, p.y / l, p.z / l);
    }

    /** How the fingers lie on stone that faces n: up the wall, and over an edge into it. @param {HoldPoint} n @returns {HoldPoint} */
    function fingers(n) {
        const up = Math.max(0, n.y), w = point(0, 1 - up * 0.8, up), d = w.x * n.x + w.y * n.y + w.z * n.z;
        return unit(point(w.x - n.x * d, w.y - n.y * d, w.z - n.z * d));
    }
    /** Pitch of a foot on stone that faces n: flat on a ledge, toes up against a wall. @param {HoldPoint} n */
    function pitch(n) {
        return -Math.min(PITCH, Math.max(0, Math.atan2(-n.z, Math.max(0, n.y))));
    }

    class ClimbHolds {
        constructor() {
            function limb(/** @type {boolean} */ hand, /** @type {number} */ side, /** @type {number} */ pair, /** @type {HoldPoint} */ home) {
                return /** @type {HoldLimb} */ ({ hand: hand, side: side, pair: pair, home: home, hold: null, from: null, t: 1, time: 1, room: null });
            }
            /** The left hand goes with the right foot. */
            this.limbs = {
                handL: limb(true, 1, 0, point(0.25, 1.63, 0)), footR: limb(false, -1, 0, point(-0.23, 0.17, 0)),
                handR: limb(true, -1, 1, point(-0.25, 1.63, 0)), footL: limb(false, 1, 1, point(0.23, 0.17, 0))
            };
            this.body = { hips: -0.10, pitch: 0.16 };
            /** @type {HoldPoint | null} */ this.last = null;
            this.speed = point(0, 0, 0);
            this.pair = 1;
            /** Strides climbed since the last reach. */ this.gone = 0;
        }
        /** All limbs, hands and feet. */
        get all() {
            return [this.limbs.handL, this.limbs.footR, this.limbs.handR, this.limbs.footL];
        }
        /** Lets go: the next climb begins with new holds. */
        release() {
            this.last = null; this.speed = point(0, 0, 0); this.gone = 0;
            this.all.forEach(function (l) {
                l.hold = l.from = null; l.t = 1; l.room = null;
            });
        }

        /** Ray along the frame's own z at a place of the body, or null: { z, n }. @param {HoldFrame} f @param {HoldFeel} feel @param {number} x @param {number} y */
        ahead(f, feel, x, y) {
            const o = outOf(f, point(x, y, -BACK)), d = outOf(f, point(0, 0, 1), true), hit = feel(o.x, o.y, o.z, d.x, d.y, d.z, BACK + AHEAD);
            return hit && { z: hit.far - BACK, n: into(f, point(hit.nx, hit.ny, hit.nz), true) };
        }
        /** The top of a ledge right behind a place found by ahead(), or null. @param {HoldFrame} f @param {HoldFeel} feel @param {number} x @param {number} y @param {number} z @returns {{ at: HoldPoint, n: HoldPoint } | null} */
        ledge(f, feel, x, y, z) {
            const over = this.ahead(f, feel, x, y + 0.2);
            if (over && over.z < z + 0.09) {
                return null;
            }
            const o = outOf(f, point(x, y + 0.2, z + 0.05)), d = outOf(f, point(0, -1, 0), true), hit = feel(o.x, o.y, o.z, d.x, d.y, d.z, 0.24);
            const n = hit && into(f, point(hit.nx, hit.ny, hit.nz), true);
            return hit && n && n.y > 0.65 ? { at: point(x, y + 0.2 - hit.far, z + 0.05), n: unit(point(n.x, n.y + 1.5, n.z)) } : null;   // right at the edge the foot still stands flat
        }
        /** Wrist or ankle for a limb that touches the stone at a place. @param {HoldLimb} limb @param {HoldPoint} at @param {HoldPoint} n @returns {HoldPoint} */
        joint(limb, at, n) {
            if (limb.hand) {
                const w = fingers(n);
                return point(at.x + n.x * THICK - w.x * PALM, at.y + n.y * THICK - w.y * PALM, at.z + n.z * THICK - w.z * PALM);
            }
            const p = pitch(n), c = Math.cos(p), s = Math.sin(p);
            /* The ball of the foot touches; it is before and below the ankle. */
            return point(at.x, at.y + SOLE * c + BALL * s, at.z - (BALL * c - SOLE * s));
        }
        /** How far a joint is out of reach, metres. @param {HoldLimb} limb @param {HoldPoint} at */
        beyond(limb, at) {
            const from = limb.hand ? SHOULDER : HIP, z = this.body.hips + (limb.hand ? Math.sin(this.body.pitch) * 0.44 : 0);
            return Math.max(0, Math.hypot(at.x - from.x * limb.side, at.y - from.y, at.z - z) - from.far);
        }
        /**
         * The best hold near a wished place of the frame: on the stone, within reach,
         * rather on a ledge; around a corner, where there is no stone, further in.
         * way: how far the body gets until the limb is there; only then it has to be within reach.
         * @param {HoldLimb} limb @param {HoldFrame} f @param {HoldFeel} feel @param {number} x @param {number} y @param {HoldPoint} way @returns {Hold | null}
         */
        search(limb, f, feel, x, y, way) {
            const self = this;
            /** @type {Hold | null} */
            let best = null, least = Infinity;
            function offer(/** @type {HoldPoint} */ at, /** @type {HoldPoint} */ n, /** @type {number} */ cost) {
                const joint = self.joint(limb, at, n), far = self.beyond(limb, point(joint.x - way.x, joint.y - way.y, joint.z)), all = cost + far * 5 + Math.max(0, 0.4 + Math.min(n.z, -n.y)) * 0.5;
                if (!limb.hand && far > TOO_FAR) {
                    return;
                }
                if (all < least) {
                    least = all; best = { at: outOf(f, joint), n: outOf(f, n, true) };
                }
            }
            const ups = limb.hand ? [0, 0.10, -0.12, -0.26, -0.45, -0.62] : [0, 0.09, -0.10, -0.20, 0.25], ins = [0, 0.09, 0.19, 0.30];
            for (let i = 0; i < ins.length && least > 0.12; i++) {
                for (let k = 0; k < ups.length; k++) {
                    const px = x - limb.side * (ins[i] || 0), py = y + (ups[k] || 0), cost = (ins[i] || 0) + Math.abs(ups[k] || 0) * 0.7;
                    const hit = this.ahead(f, feel, px, py);
                    if (!hit) {
                        continue;
                    }
                    offer(point(px, py, hit.z), hit.n, cost);
                    const top = this.ledge(f, feel, px, py, hit.z);
                    if (top) {
                        offer(top.at, top.n, cost - 0.14);
                    }
                }
            }
            return best;
        }
        /** The hold around a trunk of a radius, or on what has none: a ladder or a rope. @param {HoldLimb} limb @param {number} r @param {HoldFrame} f @param {number} x @param {number} y @returns {Hold} */
        around(limb, r, f, x, y) {
            let z = limb.hand ? 0.20 : 0.10, /** @type {HoldPoint | null} */ n = null;
            if (r) {
                x = limb.side * (limb.hand ? Math.min(0.24, r * 0.95 + 0.02) : Math.min(0.17, r * 0.8 + 0.05));
                const deep = r - Math.sqrt(Math.max(0, r * r - x * x));
                z = limb.hand ? 0.27 + deep : 0.14 + Math.min(0.12, deep);
                if (limb.hand && r > 0.09) {
                    n = outOf(f, unit(point(x, 0, deep - r)), true);
                }
            }
            return { at: outOf(f, point(x, y, z)), n: n };
        }
        /** The nearest rung of a ladder, or null beyond its ends. @param {HoldLimb} limb @param {HoldRung[]} rungs @param {HoldFrame} f @param {number} y @returns {Hold | null} */
        rung(limb, rungs, f, y) {
            let /** @type {Hold | null} */ best = null, least = RUNG_OFF;
            const n = limb.hand ? unit(point(0, 0.35, -1)) : point(0, 1, 0);
            for (let i = 0; i < rungs.length; i++) {
                const r = /** @type {HoldRung} */ (rungs[i]), at = into(f, r), off = Math.abs(at.y - y);
                if (off >= least) {
                    continue;
                }
                least = off;
                const way = into(f, point(r.sx, 0, r.sz), true), s = (way.x < 0 ? -1 : 1) * limb.side * Math.min(limb.hand ? 0.17 : 0.13, r.half - 0.07);
                const joint = this.joint(limb, point(at.x + way.x * s + n.x * RUNG, at.y + way.y * s + n.y * RUNG, at.z + way.z * s + n.z * RUNG + (limb.hand ? 0 : 0.02)), n);
                best = { at: outOf(f, joint), n: outOf(f, n, true) };
            }
            return best;
        }
        /** Strides per second. */
        pace() {
            return Math.max(Math.abs(this.speed.x) / STRIDE.x, Math.abs(this.speed.y) / STRIDE.y);
        }
        /** Sends a limb to its next hold, in seconds. @param {HoldLimb} limb @param {HoldFrame} f @param {HoldWall} wall @param {number} time @param {number} [higher] than usual, metres */
        reach(limb, f, wall, time, higher) {
            const v = this.speed, l = this.pace(), way = point(v.x * time, v.y * time, 0);
            let x = limb.home.x + way.x, y = limb.home.y + way.y + (higher || 0);
            if (l > 0.05) {
                /* As far ahead of the middle when it gets there as behind it when it lets go. */
                const half = Math.max(0, 1 / l - time) / 2;
                x += v.x * half; y += v.y * half + (limb.hand ? UNDERWAY.hand : UNDERWAY.foot) * Math.min(1, Math.abs(v.y) / STRIDE.y / l);
            }
            let next = wall.rungs ? this.rung(limb, wall.rungs, f, y) : null;
            if (!next) {
                next = wall.feel ? this.search(limb, f, wall.feel, x, y, way) : this.around(limb, wall.radius || 0, f, x, y);
            }
            /* Nothing to hold on to: the hand stays near the body, the leg hangs. */
            if (!next) {
                next = { at: outOf(f, limb.hand ? point(limb.side * 0.18, 1.25, this.body.hips + 0.26) : point(limb.side * 0.12, 0.17, this.body.hips - 0.03)), n: null };
            }
            /* The best one is where it is already. */
            if (limb.hold && Math.hypot(next.at.x - limb.hold.at.x, next.at.y - limb.hold.at.y, next.at.z - limb.hold.at.z) < 0.02) {
                return;
            }
            limb.from = limb.hold || next; limb.hold = next; limb.t = 0; limb.time = time;
        }
        /** How far a limb is from where it rests, in strides; 1 when its hold is out of reach. @param {HoldLimb} limb @param {HoldFrame} f */
        behind(limb, f) {
            if (!limb.hold) {
                return 9;
            }
            const p = into(f, limb.hold.at), home = limb.hand ? limb.home.y - PALM : limb.home.y + 0.03;
            return this.beyond(limb, p) > 0.05 ? 1 : Math.max(Math.abs(p.y - home) / STRIDE.y, Math.abs(p.x - limb.home.x) / STRIDE.x);
        }
        /** Hips and chest follow the stone. @param {number} dt @param {HoldFrame} f @param {HoldWall} wall */
        lie(dt, f, wall) {
            const feel = wall.rungs ? null : wall.feel;
            let hips = -0.10, pitch = 0.16;   // a ladder is between the body and the stone
            if (feel) {
                const self = this, near = function (/** @type {number[]} */ heights, /** @type {number} */ wide) {
                    let z = Infinity;
                    heights.forEach(function (y) {
                        [-wide, wide].forEach(function (x) {
                            const hit = self.ahead(f, /** @type {HoldFeel} */ (feel), x, y); if (hit) {
                                z = Math.min(z, hit.z);
                            }
                        });
                    });
                    return z;
                };
                let low = near([0.8, 1.0], 0.13);
                const high = near([1.2, 1.42], 0.15), head = near([1.66], 0.05);
                if (low === Infinity) {
                    low = high;
                }
                if (low < Infinity) {
                    hips = clamp(low - HIPS - Math.max(0, f.lean) * SLOPE, -0.32, 0.45);
                    pitch = high < Infinity ? Math.asin(clamp((high - CHEST - hips) / 0.42, -0.3, 0.55)) : 0.35;
                    if (head < Infinity) {
                        pitch = Math.min(pitch, Math.asin(clamp((head - HEAD - hips) / 0.70, -0.4, 0.6)));
                    }
                }
            }
            const k = this.last ? 1 - Math.exp(-dt * 7) : 1;
            this.body.hips += (hips - this.body.hips) * k; this.body.pitch += (pitch - this.body.pitch) * k;
        }
        /** One step in time. @param {number} dt @param {HoldFrame} f @param {HoldWall} wall */
        update(dt, f, wall) {
            this.lie(dt, f, wall);
            const self = this, first = !this.last;
            if (this.last && dt > 0) {
                const way = into(f, point(f.x - this.last.x, f.y - this.last.y, f.z - this.last.z), true), k = 1 - Math.exp(-dt * 14);
                this.speed = between(this.speed, point(way.x / dt, way.y / dt, 0), k);
                this.gone += Math.max(Math.abs(way.x) / STRIDE.x, Math.abs(way.y) / STRIDE.y);
            }
            this.last = point(f.x, f.y, f.z);
            if (first) {
                this.all.forEach(function (l) {
                    self.reach(l, f, wall, REACH.fast, wall.rungs ? 0 : l.pair ? STAGGER.low : STAGGER.high); l.t = 1;
                });
            }
            /* Who has only just set off, or gets faster, does not wait for a slow hand. */
            const least = Math.min(1 / REACH.fast, this.pace() / REACH.share);
            this.all.forEach(function (l) {
                l.t = Math.min(1, l.t + dt * Math.max(1 / l.time, least));
            });
            if (this.all.every(function (l) {
                return l.t >= 1;
            })) {
                const late = [0, 1].map(function (pair) {
                    return Math.max.apply(null, self.all.filter(function (l) {
                        return l.pair === pair;
                    }).map(function (l) {
                        return self.behind(l, f);
                    }));
                });
                /* In turns, half a stride apart; sooner only for a hold that gets out of reach. */
                const other = 1 - this.pair, next = (late[other] || 0) >= 1 || this.gone >= 0.5 && (late[other] || 0) >= 0.12 ? other : (late[this.pair] || 0) >= 1 ? this.pair : -1;
                if (next >= 0) {
                    const time = clamp(REACH.share / Math.max(this.pace(), 0.1), REACH.fast, REACH.slow);
                    this.gone = 0;
                    this.pair = next;
                    this.all.forEach(function (l) {
                        if (l.pair === next) {
                            self.reach(l, f, wall, time);
                        }
                    });
                }
            }
            this.knees(dt, f, wall);
            return this.seen(f);
        }
        /** How far forward the stone lets each knee, followed softly. @param {number} dt @param {HoldFrame} f @param {HoldWall} wall */
        knees(dt, f, wall) {
            const self = this, feel = wall.rungs ? null : wall.feel;
            [this.limbs.footL, this.limbs.footR].forEach(function (l) {
                if (!feel) {
                    l.room = null; return;
                }
                const y = (self.place(l, f).at.y + HIP.y) / 2 + 0.08;
                let room = Infinity;
                [y - 0.08, y + 0.08].forEach(function (h) {
                    const hit = self.ahead(f, /** @type {HoldFeel} */ (feel), l.side * 0.22, h); if (hit) {
                        room = Math.min(room, hit.z);
                    }
                });
                room = Math.min(room, self.body.hips + 0.6);
                l.room = l.room == null ? room : l.room + (room - l.room) * (1 - Math.exp(-dt * 10));
            });
        }
        /** Where a limb is right now, in the frame: { at, n }. @param {HoldLimb} limb @param {HoldFrame} f @returns {Hold} */
        place(limb, f) {
            const to = /** @type {Hold} */ (limb.hold), from = limb.from || to, t = smooth(0, 1, limb.t), at = into(f, between(from.at, to.at, t)), off = Math.sin(Math.PI * t);
            /* Off the stone in between, in an arc. */
            if (limb.t < 1) {
                at.z -= off * (limb.hand ? 0.10 : 0.09);
            }
            const n = to.n && from.n ? unit(between(from.n, to.n, t)) : to.n || from.n;
            return { at: at, n: n && into(f, n, true), room: limb.room };
        }
        /** What the figure needs to be posed: every limb, hips (how far forward) and pitch (of the upper body). @param {HoldFrame} f */
        seen(f) {
            const l = this.limbs;
            return { handL: this.place(l.handL, f), handR: this.place(l.handR, f), footL: this.place(l.footL, f), footR: this.place(l.footR, f), hips: this.body.hips, pitch: this.body.pitch };
        }
    }

    /** @param {any} root the figure @returns {HoldFrame} */
    function frameOf(root) {
        const p = root.position, r = root.rotation; return { x: p.x, y: p.y, z: p.z, face: r.y, lean: r.x };
    }
    /** Hands and feet of one figure in the world, on a wall or over an edge. feeler: what it feels (climb-feel.js). */
    class Grasp {
        constructor(/** @type {any} */ feeler) {
            this.feeler = feeler; this.holds = new ClimbHolds();
            /** The ledge the hands are on and where. @type {any} */ this.ledge = null;
            /** @type {any} */ this.grips = null;
        }
        /** What the animation needs, or null. root: the figure; on: what is climbed; ledge: what it pulls itself over. @param {number} dt @param {any} root @param {any} on @param {any} ledge */
        update(dt, root, on, ledge) {
            const p = root.position, f = frameOf(root);
            if (on) {
                return this.holds.update(dt, f, this.feeler.wall(on, p));
            }
            this.holds.release();
            if (!ledge) {
                this.ledge = null; return null;
            }
            if (!this.ledge || this.ledge.x !== ledge.x || this.ledge.y !== ledge.y || this.ledge.z !== ledge.z) {
                this.ledge = ledge; this.grips = this.feeler.grips(ledge);
            }
            const g = this.grips;
            const up = into(f, point(0, 1, 0), true), self = this;
            /* The palms lie flat on top, a little behind the edge. */
            function lies(/** @type {HoldLimb} */ limb, /** @type {HoldPoint} */ at) {
                const c = into(f, at);
                c.z += OVER;
                return self.holds.joint(limb, c, up);
            }
            return { up: up, handL: lies(this.holds.limbs.handL, g.handL), handR: lies(this.holds.limbs.handR, g.handR), footL: into(f, g.footL), footR: into(f, g.footR) };
        }
    }
    ClimbHolds.Grasp = Grasp;
    /** A place of the world in the space of a figure. @param {any} root @param {HoldPoint} p */
    ClimbHolds.into = function (root, p) {
        return into(frameOf(root), p);
    };

    /**
     * A ray against triangles (nine numbers each, wound to face outwards): the first
     * one it enters before far, or null.
     * @param {ArrayLike<number>} c @param {number} x @param {number} y @param {number} z @param {number} dx @param {number} dy @param {number} dz @param {number} far @returns {HoldHit | null}
     */
    function strike(c, x, y, z, dx, dy, dz, far) {
        let /** @type {HoldHit | null} */ best = null;
        for (let i = 0; i < c.length; i += 9) {
            const ax = Number(c[i]), ay = Number(c[i + 1]), az = Number(c[i + 2]);
            const ux = Number(c[i + 3]) - ax, uy = Number(c[i + 4]) - ay, uz = Number(c[i + 5]) - az, vx = Number(c[i + 6]) - ax, vy = Number(c[i + 7]) - ay, vz = Number(c[i + 8]) - az;
            const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
            if (det < 1e-9) {
                continue;
            }
            const tx = x - ax, ty = y - ay, tz = z - az, u = (tx * px + ty * py + tz * pz) / det;
            if (u < 0 || u > 1) {
                continue;
            }
            const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (dx * qx + dy * qy + dz * qz) / det;
            if (v < 0 || u + v > 1) {
                continue;
            }
            const d = (vx * qx + vy * qy + vz * qz) / det;
            if (d < 0 || d >= far) {
                continue;
            }
            far = d;
            const n = unit(point(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx));
            best = { far: d, nx: n.x, ny: n.y, nz: n.z };
        }
        return best;
    }
    /**
     * A ray against anything that can say how deep a point is in it (above 0: inside).
     * Who starts inside finds nothing.
     * @param {(x: number, y: number, z: number) => number} depth @param {number} x @param {number} y @param {number} z @param {number} dx @param {number} dy @param {number} dz @param {number} far @returns {HoldHit | null}
     */
    function march(depth, x, y, z, dx, dy, dz, far) {
        const STEP = 0.09;
        let a = 0, b = 0;
        const E = 0.025;
        if (depth(x, y, z) > 0) {
            return null;
        }
        for (b = STEP; ; b += STEP) {
            if (b > far) {
                b = far;
            }
            if (depth(x + dx * b, y + dy * b, z + dz * b) > 0) {
                break;
            }
            if (b >= far) {
                return null;
            }
            a = b;
        }
        for (let i = 0; i < 6; i++) {
            const half = (a + b) / 2; if (depth(x + dx * half, y + dy * half, z + dz * half) > 0) {
                b = half;
            } else {
                a = half;
            }
        }
        const px = x + dx * b, py = y + dy * b, pz = z + dz * b;
        const n = unit(point(depth(px - E, py, pz) - depth(px + E, py, pz), depth(px, py - E, pz) - depth(px, py + E, pz), depth(px, py, pz - E) - depth(px, py, pz + E)));
        return { far: b, nx: n.x, ny: n.y, nz: n.z };
    }

    InselAdventure.ClimbHolds = ClimbHolds;
    InselAdventure.HoldRays = { strike: strike, march: march, fingers: fingers, pitch: pitch, HANGS: HANGS, BALL: BALL };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = ClimbHolds;
    }
})(typeof window !== "undefined" ? window : globalThis);
