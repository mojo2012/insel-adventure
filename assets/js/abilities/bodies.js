/**
 * Insel Adventure - the solid bodies of animals.
 *
 * An animal with a body goes through nothing: no tree, stone or wall, no other animal and not the
 * player. It asks its body before each step and each turn whether there is room (Roams, Swims), and
 * the player bumps into the same shapes (wildlife.js, bodies). Every part has a height, so one walks
 * under the belly of a giant and bumps into its legs.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Animals) {
        require("../animal.js");
    }
    const { Nature, range } = InselAdventure.AnimalAbilities, f = InselAdventure.fields;

    /** Least and most of the numbers of a part, metres; the largest animal is 25 m long. */
    const ENDS = [-20, 20], WIDE = [0.02, 5];
    /** Seconds after which it looks again at what stands around it. */
    const LOOK = 0.5;
    /** Metres around it in which it knows what stands there, besides its own length. */
    const REACH = 3;
    /** So much nearer than before counts as further into something, metres. */
    const HAIR = 1e-6;

    /**
     * A part of a body in the world: a line on the ground plane with a radius, from a height to another.
     * @typedef {{ x: number, z: number, ax: number, az: number, bx: number, bz: number, r: number, low: number, high: number }} BodyPart
     */

    class SolidBody extends Nature {
        static fields = {
            /* Metres of one of size 1, as in its model: z from back to front, x to the side (both sides),
               r half its width, up from where to where above its feet; swimmers from their middle. */
            parts: f.list({ z: range(f.number(ENDS[0], ENDS[1])), x: f.optional(f.metres(0, WIDE[1]), 0), r: f.metres(WIDE[0], WIDE[1]), up: range(f.number(ENDS[0], ENDS[1])) })
        };
        /** What stands around it. @type {any[]} */
        around = [];
        /** Where and how long ago it looked there. */
        looked = { x: Infinity, z: Infinity, ago: 0 };
        /** From its middle to its furthest end, metres. */
        get length() {
            return this.entity.size * Math.max(...this.settings.parts.map(function (/** @type {any} */ part) {
                return Math.max(Math.abs(part.z[0]), Math.abs(part.z[1])) + part.r;
            }));
        }
        /** @param {number} dt @param {number} _t */
        act(dt, _t) {
            this.looked.ago += dt;
        }
        /** Its parts when it stands at x, z and looks to heading. @param {number} x @param {number} z @param {number} heading @returns {BodyPart[]} */
        at(x, z, heading) {
            const animal = this.entity, size = animal.size, sin = Math.sin(heading), cos = Math.cos(heading), /** @type {BodyPart[]} */ made = [];
            for (const part of this.settings.parts) {
                for (const side of part.x ? [1, -1] : [0]) {
                    const across = side * part.x * size, back = part.z[0] * size, front = part.z[1] * size;
                    const ax = x + sin * back + cos * across, az = z + cos * back - sin * across, bx = x + sin * front + cos * across, bz = z + cos * front - sin * across;
                    made.push({ x: (ax + bx) / 2, z: (az + bz) / 2, ax: ax, az: az, bx: bx, bz: bz, r: part.r * size, low: animal.y + part.up[0] * size, high: animal.y + part.up[1] * size });
                }
            }
            return made;
        }
        /** Its parts as it stands now. @returns {BodyPart[]} */
        get now() {
            return this.at(this.entity.x, this.entity.z, this.entity.heading);
        }
        /** Everything solid near a place. @param {number} x @param {number} z @returns {any[]} */
        solids(x, z) {
            const looked = this.looked, reach = this.length + REACH;
            if (looked.ago > LOOK || Math.hypot(x - looked.x, z - looked.z) > REACH / 2) {
                this.around = this.game.solids ? this.game.solids(x, z, reach) : [];
                Object.assign(looked, { x: x, z: z, ago: 0 });
            }
            const player = this.game.player, own = InselAdventure.GameData.movement.body, all = this.around.slice();
            if (Math.hypot(player.x - x, player.z - z) < reach && player.y != null) {
                all.push({ x: player.x, z: player.z, r: own.radius, low: player.y, high: player.y + InselAdventure.CollisionGrid.TALL });
            }
            if (this.game.bodies) {
                this.game.bodies(x, z, function (/** @type {BodyPart} */ part) {
                    all.push(part);
                }, this.entity, reach);
            }
            return all;
        }
        /**
         * Is there room for it at x, z, looking to heading? Something is only in the way when it leads further
         * into it than it is now, so that nobody is ever caught; anew: it comes from nowhere, all counts.
         * @param {number} x @param {number} z @param {number} heading @param {boolean} [anew]
         */
        room(x, z, heading, anew) {
            const solids = this.solids(x, z), to = this.at(x, z, heading), from = anew ? null : this.now;
            return to.every(function (part, i) {
                return solids.every(function (solid) {
                    if (apart(part, solid)) {
                        return true;
                    }
                    const gap = between(part, solid);
                    return gap >= 0 || !!from && gap >= between(/** @type {BodyPart} */ (from[i]), solid) - HAIR;
                });
            });
        }
        /**
         * Pushes a round thing of its body, a joint of its tail for example, out of everything solid.
         * @param {any[]} solids @param {number} x @param {number} z @param {number} r @param {number} y its height @returns {{ x: number, z: number, deep: number }} deep: metres it was in
         */
        static push(solids, x, z, r, y) {
            let deep = 0;
            for (const solid of solids) {
                if (solid.low != null && (y < solid.low || y > solid.high)) {
                    continue;
                }
                const p = InselAdventure.CollisionGrid.axisPoint(solid, x, z), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, into = solid.r + r - d;
                if (into > 0) {
                    x += dx / d * into; z += dz / d * into; deep = Math.max(deep, into);
                }
            }
            return { x: x, z: z, deep: deep };
        }
    }

    /** One is above the other. @param {any} a @param {any} b */
    function apart(a, b) {
        return b.low != null && (a.low > b.high || a.high < b.low);
    }
    /** Metres between two shapes, negative inside. @param {any} a a part of a body @param {any} b */
    function between(a, b) {
        const distance = InselAdventure.CollisionGrid.distance;
        if (crossing(a, b)) {
            return -a.r - b.r;
        }
        if (b.ax == null) {
            return distance(a, b.x, b.z) - b.r;
        }
        return Math.min(distance(a, b.ax, b.az) - b.r, distance(a, b.bx, b.bz) - b.r, distance(b, a.ax, a.az) - a.r, distance(b, a.bx, a.bz) - a.r);
    }
    /** Do the middle lines of two shapes cross? @param {any} a @param {any} b */
    function crossing(a, b) {
        if (b.ax == null) {
            return false;
        }
        /** On which side of the line p to q is a point? @param {number} px @param {number} pz @param {number} qx @param {number} qz @param {number} x @param {number} z */
        function side(px, pz, qx, qz, x, z) {
            return (qx - px) * (z - pz) - (qz - pz) * (x - px);
        }
        return side(a.ax, a.az, a.bx, a.bz, b.ax, b.az) * side(a.ax, a.az, a.bx, a.bz, b.bx, b.bz) < 0 &&
            side(b.ax, b.az, b.bx, b.bz, a.ax, a.az) * side(b.ax, b.az, b.bx, b.bz, a.bx, a.bz) < 0;
    }

    InselAdventure.AnimalAbilities.SolidBody = SolidBody;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = SolidBody;
    }
})(typeof window !== "undefined" ? window : globalThis);
