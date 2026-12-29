/**
 * Insel Adventure - the great mine "Sankt Barbara": its rails and its work.
 *
 * How a lorry rolls along the line, for the ride (mine-cart.js). What a vein gives is in
 * wilds/stones.js. Galleries, rails and the fall of rock are in data/caves.js.
 * What stands there, the rails too, is in assets/scenes: colliery.glb inside the
 * mountain, settlement.glb before it. Metres in the frame of the mine: x to the
 * side, z out of the mountain, the mouth at z = 0.
 * No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.caves)) {
        require("./data/caves.js");
    }
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;

    const PLAN = InselAdventure.GameData.caves.colliery;

    /** A smooth line through points [z, x] with the way along it. */
    class Rails {
        constructor(points) {
            const list = this.points = [];
            let length = 0;
            function at(i) {
                return points[clamp(i, 0, points.length - 1)];
            }
            for (let i = 0; i + 1 < points.length; i++) {
                const steps = Math.max(1, Math.round(Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]) / 0.5));
                for (let k = 0; k < steps + (i + 2 === points.length ? 1 : 0); k++) {
                    const t = k / steps, p = [0, 1].map(function (c) {
                            const a = at(i - 1)[c], b = at(i)[c], d = at(i + 1)[c], e = at(i + 2)[c];
                            return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
                        }), last = list[list.length - 1];
                    if (last) {
                        length += Math.hypot(p[1] - last.x, p[0] - last.z);
                    }
                    list.push({ x: p[1], z: p[0], s: length });
                }
            }
            this.length = length;
        }
        /** Point at a way s with the direction of growing s. */
        at(s) {
            const list = this.points;
            let lo = 0, hi = list.length - 1;
            s = clamp(s, 0, this.length);
            while (hi - lo > 1) {
                const mid = lo + hi >> 1; if (list[mid].s <= s) {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            const a = list[lo], b = list[hi], t = (s - a.s) / (b.s - a.s || 1), d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
            return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / d, dz: (b.z - a.z) / d };
        }
        /** Way of the point closest to x, z. */
        nearest(x, z) {
            let best = 0, bestD = Infinity;
            this.points.forEach(function (p) {
                const d = Math.hypot(p.x - x, p.z - z); if (d < bestD) {
                    bestD = d; best = p.s;
                }
            });
            return best;
        }
    }
    const main = new Rails(PLAN.rails);

    /**
     * One step of a rolling lorry. cart: { s, v }; push -1..1 along growing s;
     * slope: rise per metre along s; from, to: the free piece of the track.
     * Returns the speed of a bump against its end, or 0.
     */
    function roll(cart, dt, push, slope, from, to) {
        const drag = 0.16 + Math.abs(cart.v) * 0.05, pull = push * 2.6 - 9.8 * slope * 0.6;
        let v = cart.v + pull * dt;
        /* Rolling resistance slows down, but never pushes back. */
        const slowed = drag * dt * (push ? 0.6 : 1);
        v = Math.abs(v) <= slowed && !push ? 0 : v - Math.sign(v) * Math.min(Math.abs(v), slowed);
        cart.v = clamp(v, -7.5, 7.5);
        cart.s += cart.v * dt;
        if (cart.s >= from && cart.s <= to) {
            return 0;
        }
        const hit = Math.abs(cart.v);
        cart.s = clamp(cart.s, from, to);
        cart.v = hit > 1 ? -cart.v * 0.25 : 0;
        return hit;
    }

    InselAdventure.MinePlan = { PLAN: PLAN, FALL: PLAN.fall, Rails: Rails, main: main, roll: roll, START: main.nearest(0, 17) };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.MinePlan;
    }
})(typeof window !== "undefined" ? window : globalThis);
