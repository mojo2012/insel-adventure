/**
 * Insel Adventure - the way up a tree between its limbs.
 *
 * Whoever climbs a trunk goes around the thick limbs in the way instead of through them; twigs only brush past.
 * Around the trunk are SIDES directions, and for every STEP of height it is noted from which of them a limb
 * would stand in the body. Numbers of the body: climbing.limbs in data/climbing.js. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.climbing)) {
        require("./data/climbing.js");
    }
    const BODY = InselAdventure.GameData.climbing.limbs, turnTo = InselAdventure.MathUtils.turn;
    const SIDES = 48, STEP = 0.1, WHOLE = Math.PI * 2;

    /** @typedef {{ x: number, y: number, z: number }} WayPoint */
    /** The trunk at a world height. @typedef {(y: number) => { x: number, z: number, r: number }} Slice */

    class LimbWay {
        /** @param {WayPoint[]} limbs points on the thick limbs, close together @param {Slice} slice */
        constructor(limbs, slice) {
            /** Height, in steps -> the sides from which a limb is in the way. @type {Map<number, Uint8Array>} */
            this.rows = new Map();
            limbs.forEach((p) => {
                const s = slice(p.y), out = Math.hypot(p.x - s.x, p.z - s.z);
                /* What is between the bark and the chest is not in the way; what is behind the back is out of the way. */
                if (out < s.r + BODY.bark || out > s.r + BODY.deep + BODY.wide) {
                    return;
                }
                const side = Math.atan2(p.z - s.z, p.x - s.x), number = Math.floor(p.y / STEP);
                const row = this.rows.get(number) || new Uint8Array(SIDES);
                this.rows.set(number, row);
                for (let i = 0; i < SIDES; i++) {
                    const turn = turnTo(side, i / SIDES * WHOLE), before = Math.cos(turn) * out - s.r;
                    if (before > BODY.bark && before < BODY.deep && Math.abs(Math.sin(turn) * out) < BODY.wide) {
                        row[i] = 1;
                    }
                }
            });
        }
        /** Metres of the body in which a limb stands, for feet at y on every side of the trunk. @param {number} y */
        blocked(y) {
            const sum = new Float32Array(SIDES), last = Math.floor((y + BODY.high) / STEP);
            for (let number = Math.floor(y / STEP); number <= last; number++) {
                const row = this.rows.get(number);
                if (row) {
                    row.forEach(function (/** @type {number} */ one, /** @type {number} */ i) {
                        sum[i] = (sum[i] || 0) + one * STEP;
                    });
                }
            }
            return sum;
        }
        /** The same for one side. @param {number} y @param {number} a */
        at(y, a) {
            return this.blocked(y)[this.sideOf(a)] || 0;
        }
        /** @param {number} a */
        sideOf(a) {
            return (Math.round(a / WHOLE * SIDES) % SIDES + SIDES) % SIDES;
        }
        /** How far to turn from the side a, radians, to where the way is free, or as free as it gets. @param {number} y @param {number} a */
        turn(y, a) {
            const sum = this.blocked(y);
            if (!sum[this.sideOf(a)]) {
                return 0;
            }
            let best = 0, least = Infinity;
            sum.forEach(function (blocked, i) {
                const turn = turnTo(a, i / SIDES * WHOLE), cost = blocked + Math.abs(turn) * BODY.turning;
                if (cost < least) {
                    least = cost; best = turn;
                }
            });
            return best;
        }
        /**
         * One step up or down from the feet at y on the side a: { up, a } as far as the limbs let one.
         * @param {number} y @param {number} a @param {number} up metres @param {number} aside radians the climber wants to go around
         */
        step(y, a, up, aside) {
            if (aside && this.at(y, a + aside) > this.at(y, a)) {
                aside = 0;
            }
            a += aside;
            if (!up) {
                return { up: up, a: a };
            }
            /* Looks ahead, so that one is around when the limb is there. */
            const wanted = this.turn(y + up + Math.sign(up) * BODY.ahead, a), most = Math.abs(up) * BODY.swerve;
            const turned = Math.max(-most, Math.min(most, wanted));
            return { up: Math.abs(wanted) > BODY.waits && this.at(y + up, a) > this.at(y, a) ? 0 : up, a: a + turned };
        }
    }

    /**
     * Points on the thick limbs of a shape, no further than "close" from each other. Thin ones are left out: the
     * shortest edge at a corner tells how thick a limb is there.
     * @param {ArrayLike<number>} at three numbers for every corner, in metres @param {ArrayLike<number>} index @returns {WayPoint[]}
     */
    function limbPoints(at, index) {
        const CORNERS = 3, /** @type {Map<number, number>} */ thick = new Map(), /** @type {[number, number, number][]} */ edges = [], /** @type {WayPoint[]} */ out = [];
        function n(/** @type {ArrayLike<number>} */ list, /** @type {number} */ i) {
            return list[i] || 0;
        }
        for (let i = 0; i < index.length; i++) {
            const a = n(index, i), b = n(index, i % CORNERS === CORNERS - 1 ? i - CORNERS + 1 : i + 1);
            const long = Math.hypot(n(at, a * CORNERS) - n(at, b * CORNERS), n(at, a * CORNERS + 1) - n(at, b * CORNERS + 1), n(at, a * CORNERS + 2) - n(at, b * CORNERS + 2));
            edges.push([a, b, long]);
            [a, b].forEach(function (corner) {
                thick.set(corner, Math.min(long, thick.get(corner) ?? Infinity));
            });
        }
        edges.forEach(function ([a, b, long]) {
            if (Math.min(thick.get(a) || 0, thick.get(b) || 0) < BODY.twig) {
                return;
            }
            const parts = Math.max(1, Math.ceil(long / STEP));
            for (let k = 0; k < parts; k++) {
                const f = k / parts;
                const [x, y, z] = [0, 1, 2].map(function (c) {
                    return n(at, a * CORNERS + c) * (1 - f) + n(at, b * CORNERS + c) * f;
                });
                out.push({ x: x || 0, y: y || 0, z: z || 0 });
            }
        });
        return out;
    }

    InselAdventure.LimbWay = { LimbWay: LimbWay, limbPoints: limbPoints };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.LimbWay;
    }
})(typeof window !== "undefined" ? window : globalThis);
