/**
 * Insel Adventure - pulling oneself up a ledge.
 *
 * Whoever jumps in front of a ledge grabs its edge, pulls the body up, gets a
 * foot onto it and stands on top. find() looks for such an edge, Pull is the
 * way over it. Free of DOM and Three.js; the pose is made in player-animation.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Capsule) {
        require("./capsule.js");
    }
    var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    var LOW = 0.6, HIGH = 1.9;      // metres of the edge above the feet: what is lower is stepped onto
    var REACH = 1.15;               // how far off the edge may be
    var STAND = 0.44;               // body to edge while hanging
    var SUPPORT = 0.95;             // height of the edge when the arms are stretched downwards
    var STAMINA = 5;

    /**
     * The edge in front of somebody. at: { x, y, z } of the feet, dir: { x, z }.
     * world: floorAt(x, z, cap): highest top of a solid thing not above cap, or null;
     * fits(x, y, z): is there room for a standing body?
     * Returns { x, y, z (the edge), nx, nz (into the ledge), tan (lean of the face), to: { x, y, z } } or null.
     */
    function find(world, at, dir) {
        var l = Math.hypot(dir.x, dir.z);
        if (l < 1e-6) {
            return null;
        }
        dir = { x: dir.x / l, z: dir.z / l };
        var cap = at.y + HIGH;
        /* Of several ledges above each other the upper ones come first. */
        for (var round = 0; round < 3; round++) {
            var edge = edgeAlong(world, at, dir, 0, cap);
            if (!edge) {
                return null;
            }
            var hold = over(world, at, dir, edge, cap);
            if (hold) {
                return hold;
            }
            cap = edge.y - 0.3;
            if (cap < at.y + LOW) {
                return null;
            }
        }
        return null;
    }
    /**
     * Distance and height of the first edge ahead, side metres to the left; tan:
     * how far the face below it leans back. A leaning face is no edge yet: the
     * hands go on along it to where one could stand.
     */
    function edgeAlong(world, at, dir, side, cap) {
        var x = at.x + dir.z * side, z = at.z - dir.x * side;
        function top(s) {
            var h = world.floorAt(x + dir.x * s, z + dir.z * s, cap);
            return h !== null && h >= at.y + LOW && h <= cap ? h : null;
        }
        if (top(0) !== null) {
            return null;
        }   // it is overhead already
        for (var s = 0.1; s <= REACH + 0.001; s += 0.1) {
            if (top(s) === null) {
                continue;
            }
            var from = s - 0.1, to = s;
            for (var i = 0; i < 4; i++) {
                var half = (from + to) / 2; if (top(half) === null) {
                    from = half;
                } else {
                    to = half;
                }
            }
            var foot = { s: to, y: Number(top(to)) }, y = foot.y;
            for (var next = top(to + 0.05); next === null || next - y > 0.05; next = top(to + 0.05)) {
                if (next === null || to >= REACH) {
                    return null;
                }
                to += 0.05; y = next;
            }
            return { s: to, y: y, tan: y - foot.y > 0.15 ? (to - foot.s) / (y - foot.y) : 0 };
        }
        return null;
    }
    /** How far off the edge a body hangs with its feet h below it, on a face that leans by tan. */
    function hanging(/** @type {number} */ h, /** @type {number} */ tan) {
        return tan ? Math.max(STAND, 0.30 + tan * h) : STAND;
    }
    function over(world, at, dir, edge, cap) {
    /* Turn square to the edge. */
        var left = edgeAlong(world, at, dir, 0.22, cap), right = edgeAlong(world, at, dir, -0.22, cap);
        if (left && right && Math.abs(left.y - right.y) < 0.4) {
            var skew = clamp((left.s - right.s) / 0.44, -0.9, 0.9), x = dir.x - dir.z * skew, z = dir.z + dir.x * skew, l = Math.hypot(x, z);
            var square = { x: x / l, z: z / l }, straight = edgeAlong(world, at, square, 0, cap);
            if (straight) {
                dir = square; edge = straight;
            }
        }
        var ex = at.x + dir.x * edge.s, ez = at.z + dir.z * edge.s;
        /* Free all the way up, in front of the edge; farther off below, where the
           face leans or is uneven. */
        var tan = [0, 0.15, 0.3].map(function (more) {
            return edge.tan + more;
        }).find(function (lean) {
            return [0, 0.5, 1].every(function (part) {
                var y = mix(at.y + 0.05, edge.y - 0.65, part), off = hanging(edge.y - y, lean);
                return world.fits(ex - dir.x * off, y, ez - dir.z * off);
            });
        });
        if (tan === undefined) {
            return null;
        }
        /* A place to stand on top. */
        var places = [0.5, 0.65, 0.38];
        for (var i = 0; i < places.length; i++) {
            var tx = ex + dir.x * places[i], tz = ez + dir.z * places[i], ty = world.floorAt(tx, tz, edge.y + 0.35);
            if (ty !== null && Math.abs(ty - edge.y) < 0.36 && world.fits(tx, ty, tz)) {
                return { x: ex, y: edge.y, z: ez, nx: dir.x, nz: dir.z, tan: tan, to: { x: tx, y: ty, z: tz } };
            }
        }
        return null;
    }

    /**
     * The way of the body from the grip to standing on top. tan: how far the wall
     * below the edge leans back, for climbers who come up it; they lean with it.
     */
    class Pull {
        constructor(ledge, from, tan) {
            this.ledge = ledge; this.tan = tan || 0; this.lean = Math.atan(this.tan);
            this.from = { x: from.x, y: from.y, z: from.z };
            this.t = 0;
            this.rise = ledge.y - from.y;
            this.grab = 0.20;
            this.lift = this.rise > SUPPORT ? 0.30 + 0.38 * (this.rise - SUPPORT) : 0;
            this.over = 0.42 * Math.min(1, this.rise / SUPPORT);
            this.stand = 0.42;
            this.time = this.grab + this.lift + this.over + this.stand;
        }
        get done() {
            return this.t >= this.time;
        }
        /** Advances; returns the place of the feet. Afterwards h is the height of the edge above them, d its distance, both as the leaning body sees them. */
        step(dt) {
            this.t = Math.min(this.time, this.t + dt);
            var l = this.ledge, t = this.t, top = Math.min(this.rise, SUPPORT), knee = Math.min(0.42, top * 0.6);
            var a = clamp(t / this.grab, 0, 1), b = this.lift ? smooth(0, 1, (t - this.grab) / this.lift) : 1;
            var c = smooth(0, 1, (t - this.grab - this.lift) / this.over), e = smooth(0, 1, (t - this.grab - this.lift - this.over) / this.stand);
            /* The arms take up the weight: a little sag at first. */
            var h = mix(mix(this.rise, top, b), knee, c) * (1 - e) + (l.y - l.to.y) * e + 0.05 * Math.sin(Math.PI * a) * (this.lift ? 1 : 0);
            var end = Math.hypot(l.to.x - l.x, l.to.z - l.z), near = mix(STAND, 0.16, c), k = smooth(0, 1, a);
            if (this.tan) {
                near = Math.max(near, mix(0.30, 0.16, c) + this.tan * Math.max(0, h));
            }
            var d = mix(near, -end, e), at = { x: mix(this.from.x, l.x - l.nx * d, k), y: l.y - h, z: mix(this.from.z, l.z - l.nz * d, k) };
            if (this.tan) {
                d = (l.x - at.x) * l.nx + (l.z - at.z) * l.nz;
            }
            this.lean = Math.atan(this.tan) * (1 - smooth(0, 1, 0.5 * (b + c)));
            var cos = Math.cos(this.lean), sin = Math.sin(this.lean);
            this.h = h * cos + d * sin; this.d = d * cos - h * sin;
            return at;
        }
    }

    /** Where hands and feet want to be: metres to the left of the middle and behind the edge. */
    var HANDS = [[0.23, 0], [0.16, 0], [0.10, 0]], FEET = { left: [0.13, 0.28], right: [-0.13, 0.44] };
    /**
     * Where the hands lie on the edge as it really runs, each for itself, and the
     * heights the feet are set down at. top(x, z): highest surface there, not
     * much above the edge. Where a hand finds no edge it takes the straight one.
     * @param {{ x: number, y: number, z: number, nx: number, nz: number }} ledge @param {(x: number, z: number) => number} top
     */
    function grips(ledge, top) {
        function on(/** @type {number} */ side, /** @type {number} */ deep) {
            var x = ledge.x + ledge.nz * side + ledge.nx * deep, z = ledge.z - ledge.nx * side + ledge.nz * deep;
            return { x: x, y: top(x, z), z: z };
        }
        function holds(/** @type {{ y: number }} */ p) {
            return Math.abs(p.y - ledge.y) < 0.3;
        }
        function hand(/** @type {number} */ side) {
            for (var i = 0; i < HANDS.length; i++) {
                var x = side * Number((HANDS[i] || [])[0]);
                for (var deep = -0.25; deep < 0.36; deep += 0.03) {
                    var here = on(x, deep), behind = on(x, deep + 0.07);
                    /* The fingers need something level to lie on. */
                    if (holds(here) && holds(behind) && Math.abs(behind.y - here.y) < 0.09) {
                        return here;
                    }
                }
            }
            var straight = on(side * 0.23, 0);
            straight.y = ledge.y;
            return straight;
        }
        function foot(/** @type {number[]} */ place) {
            var p = on(Number(place[0]), Number(place[1]));
            if (Math.abs(p.y - ledge.y) > 0.4) {
                p.y = ledge.y;
            }
            return p;
        }
        return { handL: hand(1), handR: hand(-1), footL: foot(FEET.left), footR: foot(FEET.right) };
    }

    /** On the way over the edge the chest lies on it; the middle of the body stays this far out of the stone, metres. */
    var CORE = 0.1;
    /**
     * Does the way over this ledge lead through no stone? depth(at): how deep a standing body would be in it.
     * @param {any} ledge @param {{ x: number, y: number, z: number }} from @param {number} tan @param {(at: { x: number, y: number, z: number }) => number} depth
     */
    function passes(ledge, from, tan, depth) {
        for (var pull = new Pull(ledge, from, tan); !pull.done;) {
            if (depth(pull.step(0.05)) > InselAdventure.Capsule.RADIUS - CORE) {
                return false;
            }
        }
        return true;
    }

    InselAdventure.LedgePull = { LOW: LOW, HIGH: HIGH, STAMINA: STAMINA, find: find, grips: grips, passes: passes, Pull: Pull };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.LedgePull;
    }
})(typeof window !== "undefined" ? window : globalThis);
