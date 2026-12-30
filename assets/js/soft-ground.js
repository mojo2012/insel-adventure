/**
 * Insel Adventure - gravel, mud, morass and bog.
 *
 * - SoftGround keeps how much of each ground there is per point of the terrain grid,
 *   so what one sees, what grows there and what one sinks into agree. It comes from the
 *   pictures wet.png and soil.png in assets/islands/home/ (island-maps.js).
 * - Footing is how deep the feet are in. Whoever stands still sinks further,
 *   but never beyond the hips: this is ground, not water, nobody swims in it.
 *   Jumping follows the same hold as walking: the slower the ground lets
 *   one walk, the weaker the jump, and deep in the bog the feet are stuck
 *   and do not leave the ground at all.
 * What grows on the wet kinds is in data/meadow.js.
 *
 * No DOM, no Three.js, no random numbers: nothing else on the island moves.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.softGround)) {
        require("./data/soft-ground.js");
    }
    const RULES = InselAdventure.GameData.softGround;
    if (typeof require === "function" && !InselAdventure.MathUtils) {
        require("./core.js");
    }
    const MathUtils = InselAdventure.MathUtils, smooth = MathUtils.smooth, clamp = MathUtils.clamp, lerp = MathUtils.lerp;

    /** @typedef {{ id: string, name: string, sink: number, pace: number, effort: number, rain: number }} Kind */
    /** In the order of the channels. @type {Kind[]} */
    const KINDS = RULES.kinds.map((/** @type {Kind} */ kind) => ({ ...kind, name: phrase(kind.name) }));

    class SoftGround {
    /** grid: { size, segments } of the terrain mesh. */
        constructor(grid) {
            this.size = grid.size; this.segments = grid.segments; this.row = grid.segments + 1;
            /* Bytes per grid point: mud, mire, bog, and 255 minus gravel. */
            this.data = new Uint8Array(this.row * this.row * 4);
            for (let i = 3; i < this.data.length; i += 4) {
                this.data[i] = 255;
            }
        }

        /**
         * The soft ground of an island, from its pictures. free(x, z): is there nothing else that keeps
         * it firm? Only asked where something would lie. Neither in deep water nor on places is any.
         * @param {any} terrain @param {(x: number, z: number) => boolean} [free]
         */
        static onIsland(terrain, free) {
            const maps = terrain.painted && InselAdventure.GameData.maps || {};
            const ground = new SoftGround({ size: terrain.terrainSize, segments: terrain.terrainSegments }).paint([maps.mud, maps.mire, maps.bog, maps.gravel]);
            const { data, row, size } = ground, step = size / ground.segments;
            for (let i = 0; i < row * row; i++) {
                if (data[i * 4] || data[i * 4 + 1] || data[i * 4 + 2] || data[i * 4 + 3] !== 255) {
                    const x = -size / 2 + i % row * step, z = -size / 2 + Math.floor(i / row) * step;
                    if (terrain.waterDepthAt(x, z) > 0.5 || terrain.places && terrain.places.reserved(x, z, 4) || free && !free(x, z)) {
                        ground.set(i, [0, 0, 0, 0]);
                    }
                }
            }
            return ground;
        }
        /** Takes the shares from pictures, in the order of the channels; where there is none the ground is firm. @param {any[]} maps */
        paint(maps) {
            maps.forEach((map, k) => {
                if (!map) {
                    return;
                }
                /** @type {Uint16Array} */ (InselAdventure.IslandMaps.unpack(map).greys).forEach((grey, i) => {
                    this.data[i * 4 + k] = k === 3 ? 255 - grey : grey;
                });
            });
            return this;
        }
        set(i, amounts) {
            for (let k = 0; k < 4; k++) {
                const value = Math.round(clamp(amounts[k], 0, 1) * 255);
                this.data[i * 4 + k] = k === 3 ? 255 - value : value;
            }
        }
        /** { mud, mire, bog, gravel } at a spot, between the grid points. */
        at(x, z, out) {
            out = out || {};
            const last = this.segments - 0.001, step = this.size / this.segments, d = this.data;
            const gx = clamp((x + this.size / 2) / step, 0, last), gz = clamp((z + this.size / 2) / step, 0, last);
            const ix = Math.floor(gx), iz = Math.floor(gz), a = (iz * this.row + ix) * 4, b = a + this.row * 4;
            for (let k = 0; k < 4; k++) {
                const value = lerp(lerp(d[a + k], d[a + 4 + k], gx - ix), lerp(d[b + k], d[b + 4 + k], gx - ix), gz - iz) / 255;
                out[KINDS[k].id] = k === 3 ? 1 - value : value;
            }
            return out;
        }
        /** The kind that covers most of a spot, or null on firm ground. */
        static kind(amounts) {
            let best = null, most = RULES.counts;
            KINDS.forEach(function (kind) {
                if (amounts[kind.id] > most) {
                    most = amounts[kind.id]; best = kind;
                }
            });
            return best;
        }
    }
    SoftGround.KINDS = KINDS;

    /** How the feet get on: sink in metres, pace, effort. */
    class Footing {
        constructor() {
            /** @type {number} */ this.sink;
            /** @type {number} */ this.pace;
            this.reset();
        }
        reset() {
            this.sink = 0; this.pace = 1; this.effort = 0; this.kind = null;
        }
        /**
         * amounts: SoftGround.at() or null on firm ground (floors, stones, water);
         * o: { moving, low (stance 0..2), rain (wet ground 0..1) }
         */
        step(dt, amounts, o) {
            let deep = 0, slow = 0, effort = 0;
            this.kind = amounts ? SoftGround.kind(amounts) : null;
            if (amounts) {
                KINDS.forEach(function (kind) {
                    /* The border zone carries almost like firm ground. */
                    const share = smooth(RULES.border[0], RULES.border[1], amounts[kind.id]);
                    deep += share * kind.sink * (1 + kind.rain * (o.rain || 0));
                    slow += share * (1 - kind.pace); effort += share * kind.effort;
                });
            }
            /* Lying down spreads the weight; whoever keeps going sinks less. */
            const goal = deep * (o.moving ? RULES.sinks.walking : 1) * (1 - RULES.sinks.crouched * Math.min(2, o.low || 0));
            const rate = goal > this.sink ? RULES.rate.down + RULES.rate.more * Math.max(0, goal - this.sink) : RULES.rate.up;
            this.sink += clamp(goal - this.sink, -rate * dt, rate * dt);
            /* Being deep in holds back as well, until the legs are out again. */
            this.pace = Math.max(Footing.SLOWEST, (1 - slow) * (1 - RULES.held * Math.min(1, this.sink / Footing.DEEPEST)));
            this.effort = effort;
        }
        /** Running and full jumps need firm ground. */
        get canSprint() {
            return this.pace > RULES.sprints;
        }
        /**
         * Take-off speed left, as a share of a jump on firm ground. It is the
         * walking pace the ground still allows: pace already counts how deep
         * the feet are in, so mud keeps a low hop, morass a weaker one, and
         * the bog, which holds the pace under STUCK_PACE once the feet have
         * sunk in, none at all. The border zone, where the pace is still
         * higher, keeps its small hop. jump is 0 exactly when canJump is
         * false, so a stuck jump never leaves the ground and cannot grab a
         * ledge or pull up onto a stone either.
         */
        get canJump() {
            return this.pace > Footing.STUCK_PACE;
        }
        get jump() {
            return this.canJump ? this.pace : 0;
        }
    }
    Footing.DEEPEST = RULES.deepest;
    Footing.SLOWEST = RULES.slowest;
    Footing.STUCK_PACE = RULES.stuck;

    InselAdventure.SoftGround = SoftGround;
    InselAdventure.Footing = Footing;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { SoftGround: SoftGround, Footing: Footing };
    }
})(typeof window !== "undefined" ? window : globalThis);
