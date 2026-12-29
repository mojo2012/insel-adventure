/**
 * Insel Adventure - a rock face as it is felt with hands and feet.
 *
 * Crags are blocks with walls, ledges and overhangs, which no map of heights can
 * tell. A RockFace feels for the rock in front of the climber at several heights
 * between feet and head. Its height only changes by what was climbed; where a
 * block juts out the body first moves out around it, where the rock steps back it
 * follows. So the climber neither jumps from edge to edge nor hangs in the air.
 *
 * world: column(x, z) -> [ground, bottom, top, bottom, top, ...] of the rock there,
 *        rocky(x, z)  -> blocks rather than bare slope?
 *        grip(x, z)   -> optional, better or worse holds,
 *        fits(place)  -> optional, can the body stand at { x, y, z }?
 * Same interface as the other surfaces in climbing.js. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Climbing) {
        if (!InselAdventure.MathUtils) {
            require("./core.js");
        } require("./climbing.js");
    }
    var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;

    var BODY = [0.1, 0.5, 0.9, 1.3, 1.7], NEAR = -1.4, FAR = 1.5, STEP = 0.15;
    var AHEAD = 1.5;      // metres towards or away from the rock per metre climbed
    var LEAN = 1.25;      // most the body leans on the rock, as a tangent
    var GRAB = 1.5;       // an edge this far above the feet is within reach of the hands
    var CLEAR = 2.5;      // metres that must be free to climb before anybody starts
    var PULL = 1.25;      // an edge this far above the feet can be pulled over

    function solid(column, y) {
        if (y < column[0]) {
            return true;
        }
        for (var i = 1; i < column.length; i += 2) {
            if (y > column[i] && y < column[i + 1]) {
                return true;
            }
        }
        return false;
    }
    /** Highest thing to stand on here, not above cap. */
    function floorOf(column, cap) {
        var best = column[0];
        for (var i = 2; i < column.length; i += 2) {
            if (column[i] <= cap && column[i] > best) {
                best = column[i];
            }
        }
        return best;
    }
    /** Is there room to stand at height y? */
    function room(column, y) {
        return !solid(column, y + 0.35) && !solid(column, y + 0.9) && !solid(column, y + 1.3) && !solid(column, y + 1.7);
    }

    class RockFace {
    /** (x, y, z): where the feet touch the rock; (ux, uz): into it. */
        constructor(world, x, y, z, ux, uz) {
            this.world = world; this.x = x; this.y = y; this.z = z; this.ux = ux; this.uz = uz;
            this.foot = y; this.tan = 0; this.blocked = false;
        }
        /** Distance to the rock at the given heights, along (ux, uz) from (x, z); null where there is none, -Infinity where it is still rock at the near end. */
        feel(x, z, heights, near, far) {
            var self = this, hits = [], left = heights.length, before = near;
            function at(d) {
                return self.world.column(x + self.ux * d, z + self.uz * d);
            }
            for (var d = near; left && d <= far + 1e-6; before = d, d += STEP) {
                var column = at(d);
                for (var i = 0; i < heights.length; i++) {
                    if (hits[i] !== undefined || !solid(column, heights[i])) {
                        continue;
                    }
                    left--;
                    if (d === near) {
                        hits[i] = -Infinity; continue;
                    }
                    var a = before, b = d;
                    for (var k = 0; k < 4; k++) {
                        var half = (a + b) / 2; if (solid(at(half), heights[i])) {
                            b = half;
                        } else {
                            a = half;
                        }
                    }
                    hits[i] = b;
                }
            }
            for (i = 0; i < heights.length; i++) {
                if (hits[i] === undefined) {
                    hits[i] = null;
                }
            }
            return hits;
        }
        /** How the body fits to the rock at height y: { d (towards it), tan (its slope) }, or null without rock. */
        fit(x, y, z) {
            var hits = this.feel(x, z, BODY.map(function (h) {
                    return y + h;
                }), NEAR, FAR), low = -1, high = -1, d = Infinity, i;
            for (i = 0; i < hits.length; i++) {
                if (hits[i] !== null) {
                    if (low < 0) {
                        low = i;
                    } high = i;
                }
            }
            if (low < 0) {
                return null;
            }
            var tan = high > low && hits[low] > -9 && hits[high] > -9 ? clamp((hits[high] - hits[low]) / (BODY[high] - BODY[low]), 0, LEAN) : 0;
            for (i = 0; i < hits.length; i++) {
                if (hits[i] !== null) {
                    d = Math.min(d, hits[i] - BODY[i] * this.tan);
                }
            }
            return { d: d, tan: tan };
        }
        /** Turns square to the rock, at most by an angle. */
        square(most) {
            var rx = -this.uz, rz = this.ux, W = 0.35, heights = [this.y + 0.9, this.y + 1.3];
            function least(hits) {
                var m = Math.min(hits[0] === null ? 9 : hits[0], hits[1] === null ? 9 : hits[1]); return m > 8 || m < -9 ? null : m;
            }
            var left = least(this.feel(this.x - rx * W, this.z - rz * W, heights, -0.9, FAR)), right = least(this.feel(this.x + rx * W, this.z + rz * W, heights, -0.9, FAR));
            if (left === null || right === null || Math.abs(right - left) > 0.8) {
                return;
            }
            var turn = clamp(Math.atan2(right - left, 2 * W), -most, most), c = Math.cos(turn), s = Math.sin(turn), ux = this.ux * c - rx * s, uz = this.uz * c - rz * s;
            this.ux = ux; this.uz = uz;
        }
        at() {
            return { x: this.x, y: this.y, z: this.z, nx: -this.ux, nz: -this.uz, lean: Math.atan(this.tan), safe: false, grip: this.grip() };
        }
        grip() {
            return InselAdventure.Climbing.gripAt(this.world, this.x, this.y, this.z, 1 / Math.max(this.tan, 0.2));
        }
        /** Off blocks one falls free, down a bare slope one tumbles. */
        get drops() {
            return this.world.rocky(this.x, this.z);
        }
        floor() {
            return this.foot;
        }
        move(up, side) {
            var way = Math.hypot(up, side), x = this.x, z = this.z, y = this.y, rest = AHEAD * way, f;
            this.blocked = false;
            if (!way) {
                return null;
            }
            if (side) {
                /* Not around a corner where there is nothing to hold on to. */
                var sx = x - this.uz * side, sz = z + this.ux * side;
                f = this.fit(sx, y, sz);
                if (f && f.d > -9) {
                    x = sx; z = sz;
                } else {
                    this.blocked = true;
                }
            }
            f = this.fit(x, y + up, z);
            if (up < 0) {
                var below = floorOf(this.world.column(x - this.ux * 0.45, z - this.uz * 0.45), y + 0.6);
                if (y + up <= below + 0.05 || y < -0.4) {
                    return "bottom";
                }
            }
            if (up > 0 && this.over()) {
                return "top";
            }
            if (!f || f.d < -9) {
                /* Under a wide roof, or no rock left to hold on to. */
                this.blocked = true;
                f = this.fit(x, y, z);
                if (!f || f.d < -9) {
                    return null;
                }
            } else {
                /* First out around what juts out, or in to where the rock steps back. */
                y += up * clamp(1 - (Math.abs(f.d) - 0.08) / 0.2, 0, 1);
            }
            var shift = clamp(f.d, -rest, rest);
            this.x = x + this.ux * shift; this.z = z + this.uz * shift; this.y = y;
            this.tan += clamp(f.tan - this.tan, -1.2 * way, 1.2 * way);
            this.square(1.5 * way);
            return null;
        }
        /**
         * The edge the hands can take hold of, for LedgePull.Pull: { x, y, z (the
         * edge), nx, nz (into the rock), to: { x, y, z } } or null. Of several the highest.
         */
        edge() {
            var self = this, best = null, before = -Infinity;
            function column(d) {
                return self.world.column(self.x + self.ux * d, self.z + self.uz * d);
            }
            function high(d) {
                return floorOf(column(d), self.y + GRAB);
            }
            for (var d = -0.3; d < 1.4; d += 0.05) {
                var here = column(d), y = floorOf(here, this.y + GRAB), rise = y - this.y, step = y - before;
                before = y;
                /* A step, or a leaning wall that bends into level ground. */
                var bend = step >= 0.04 && step < 0.15 && rise > 0.8 && y - high(d - 0.3) >= 0.3 && high(d + 0.3) - y <= 0.15;
                if (step < 0.15 && !bend || rise < 0.45 || d > 0.4 + this.tan * rise || best && y <= best.y) {
                    continue;
                }
                /* The upper body needs room before the edge. */
                var front = column(d - 0.3);
                if (solid(front, y + 0.2) || solid(front, y + 0.7) || solid(front, y + 1.2)) {
                    continue;
                }
                var to = this.stand(d, y);
                if (to) {
                    best = { x: this.x + this.ux * d, y: y, z: this.z + this.uz * d, nx: this.ux, nz: this.uz, to: to };
                }
            }
            return best;
        }
        /** Where to stand behind an edge d metres ahead at height y, or null. */
        stand(d, y) {
            var self = this, places = [0.5, 0.65, 0.38];
            function column(d) {
                return self.world.column(self.x + self.ux * d, self.z + self.uz * d);
            }
            for (var i = 0; i < places.length; i++) {
                var p = d + places[i], here = column(p), top = floorOf(here, y + 0.35);
                if (Math.abs(top - y) > 0.36 || !room(here, top) || !room(column(p - 0.25), Math.max(top, y)) || !room(column(p + 0.3), top)) {
                    continue;
                }
                if (Math.abs(floorOf(column(p + 0.4), top + 0.6) - top) > 0.6) {
                    continue;
                }
                var place = { x: this.x + this.ux * p, y: top, z: this.z + this.uz * p };
                if (this.fits(place)) {
                    return place;
                }
            }
            return null;
        }
        /** The place on top once the edge is within reach: { x, y, z } or null. */
        over() {
            var self = this;
            function column(d) {
                return self.world.column(self.x + self.ux * d, self.z + self.uz * d);
            }
            for (var d = 0.6; d < 1.6; d += 0.3) {
                var here = column(d), y = floorOf(here, this.y + PULL);
                if (y - this.y > Math.min(PULL, d) || y < this.y - 0.3 || !room(here, y) || !room(column(d - 0.25), y) || !room(column(d + 0.3), y)) {
                    continue;
                }
                if (Math.abs(floorOf(column(d + 0.4), y + 0.6) - y) > 0.6) {
                    continue;
                }
                var place = { x: this.x + this.ux * d, y: y, z: this.z + this.uz * d };
                if (this.fits(place)) {
                    return place;
                }
            }
            return null;
        }
        fits(/** @type {{ x: number, y: number, z: number }} */ place) {
            return !this.world.fits || this.world.fits(place);
        }
        exit(end) {
            var top = end === "top" && this.over();
            if (top) {
                return top;
            }
            var x = this.x, z = this.z, y = this.y;
            for (var d = 0.8; d > 0.4; d -= 0.15) {
                x = this.x - this.ux * d; z = this.z - this.uz * d; y = floorOf(this.world.column(x, z), this.y + 0.6);
                if (y > this.y - 1.2) {
                    break;
                }
            }
            return { x: x, y: y, z: z };
        }
        /** Metres of steep rock above the feet, as far as the eye checks. */
        wallRise() {
            var heights = [], h;
            for (h = 0.4; h < 4.1; h += 0.4) {
                heights.push(this.y + h);
            }
            var hits = this.feel(this.x, this.z, heights, NEAR, 3.2);
            for (var i = 0; i < hits.length && hits[i] !== null && hits[i] < 0.35 + (heights[i] - this.y) / 1.5; i++) {
                ;
            }
            return i * 0.4;
        }
        /** Tries the climb: does it lead anywhere, or does rock overhead stop it right away? */
        leadsUp() {
            var trial = new RockFace(this.world, this.x, this.y, this.z, this.ux, this.uz), last = -1;
            trial.tan = this.tan;
            for (var i = 0; i < 80; i++) {
                if (i % 8 === 0) {
                    /* Around a small overhang the body gains no height for a while. */
                    if (i % 16 === 0) {
                        if (trial.y - last < 0.02) {
                            return false;
                        } last = trial.y;
                    }
                    if (trial.y - this.y >= CLEAR) {
                        return true;
                    }
                }
                if (i % 4 === 0 && trial.edge() || trial.move(0.08, 0) === "top") {
                    return true;
                }
            }
            return trial.y - this.y >= CLEAR;
        }
        /** A wall in front of feet at (x, y, z) that look along (fx, fz), at most reach away, or null. */
        static find(world, x, y, z, fx, fz, reach) {
            var face = new RockFace(world, x, y, z, fx, fz);
            var hits = face.feel(x, z, [y + 0.5, y + 0.9, y + 1.3], -0.15, reach).filter(function (d) {
                    return d !== null;
                }), d = Math.min.apply(null, hits);
            if (!hits.length) {
                return null;
            }
            d = Math.max(d, -0.15);
            face.x += fx * d; face.z += fz * d;
            for (var i = 0; i < 3; i++) {
                face.square(0.6);
                var f = face.fit(face.x, y, face.z);
                if (!f || f.d < -9) {
                    return null;
                }
                face.x += face.ux * f.d; face.z += face.uz * f.d; face.tan = f.tan;
            }
            f = face.fit(face.x, y, face.z);
            if (f && f.d > -9) {
                face.x += face.ux * f.d; face.z += face.uz * f.d;
            }
            if (face.ux * fx + face.uz * fz < 0.35 || Math.hypot(face.x - x, face.z - z) > reach + 0.8) {
                return null;
            }
            return face.wallRise() >= 1.9 && !face.over() && face.leadsUp() ? face : null;
        }
    }

    InselAdventure.RockFace = RockFace;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = RockFace;
    }
})(typeof window !== "undefined" ? window : globalThis);
