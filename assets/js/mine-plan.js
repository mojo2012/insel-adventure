/**
 * Insel Adventure - the great mine "Sankt Barbara": its rails and its work.
 *
 * How a lorry rolls along the line, for the ride (mine-cart.js), and what the pickaxe
 * brings (rock-work.js). Galleries, rails and the fall of rock are in data/caves.js.
 * What stands there, the rails too, is in assets/scenes: colliery.glb inside the
 * mountain, settlement.glb before it. Metres in the frame of the mine: x to the
 * side, z out of the mountain, the mouth at z = 0.
 * No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.caves)) {
        require("./data/caves.js");
    }
    var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;

    var PLAN = InselAdventure.GameData.caves.colliery;

    /**
     * What one blow of the pickaxe brings: mostly the ore, always a chance of
     * stone; gold is rare even in its vein, and a worked-out vein gives little.
     */
    function yieldOf(type, tired, oreRoll, stoneRoll) {
        var share = (type === "goldNugget" ? 0.18 : type === "coal" ? 0.75 : 0.55) * (tired ? 0.15 : 1);
        return { ore: oreRoll < share ? 1 : 0, stone: stoneRoll < 0.5 ? 1 : 0 };
    }

    /** A smooth line through points [z, x] with the way along it. */
    class Rails {
        constructor(points) {
            var list = this.points = [], length = 0;
            function at(i) {
                return points[clamp(i, 0, points.length - 1)];
            }
            for (var i = 0; i + 1 < points.length; i++) {
                var steps = Math.max(1, Math.round(Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]) / 0.5));
                for (var k = 0; k < steps + (i + 2 === points.length ? 1 : 0); k++) {
                    var t = k / steps, p = [0, 1].map(function (c) {
                            var a = at(i - 1)[c], b = at(i)[c], d = at(i + 1)[c], e = at(i + 2)[c];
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
            var list = this.points, lo = 0, hi = list.length - 1;
            s = clamp(s, 0, this.length);
            while (hi - lo > 1) {
                var mid = lo + hi >> 1; if (list[mid].s <= s) {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            var a = list[lo], b = list[hi], t = (s - a.s) / (b.s - a.s || 1), d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
            return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / d, dz: (b.z - a.z) / d };
        }
        /** Way of the point closest to x, z. */
        nearest(x, z) {
            var best = 0, bestD = Infinity;
            this.points.forEach(function (p) {
                var d = Math.hypot(p.x - x, p.z - z); if (d < bestD) {
                    bestD = d; best = p.s;
                }
            });
            return best;
        }
    }
    var main = new Rails(PLAN.rails);

    /**
     * One step of a rolling lorry. cart: { s, v }; push -1..1 along growing s;
     * slope: rise per metre along s; from, to: the free piece of the track.
     * Returns the speed of a bump against its end, or 0.
     */
    function roll(cart, dt, push, slope, from, to) {
        var drag = 0.16 + Math.abs(cart.v) * 0.05, pull = push * 2.6 - 9.8 * slope * 0.6, v = cart.v + pull * dt;
        /* Rolling resistance slows down, but never pushes back. */
        var slowed = drag * dt * (push ? 0.6 : 1);
        v = Math.abs(v) <= slowed && !push ? 0 : v - Math.sign(v) * Math.min(Math.abs(v), slowed);
        cart.v = clamp(v, -7.5, 7.5);
        cart.s += cart.v * dt;
        if (cart.s >= from && cart.s <= to) {
            return 0;
        }
        var hit = Math.abs(cart.v);
        cart.s = clamp(cart.s, from, to);
        cart.v = hit > 1 ? -cart.v * 0.25 : 0;
        return hit;
    }

    InselAdventure.MinePlan = { PLAN: PLAN, FALL: PLAN.fall, Rails: Rails, main: main, yieldOf: yieldOf, roll: roll, START: main.nearest(0, 17) };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.MinePlan;
    }
})(typeof window !== "undefined" ? window : globalThis);
