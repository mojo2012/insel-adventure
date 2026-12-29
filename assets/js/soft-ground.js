/**
 * Insel Adventure - gravel, mud, morass and bog.
 *
 * - SoftGround.amounts says how much of each ground belongs to a spot, from
 *   plain facts about it; SoftGround keeps that per point of the terrain grid,
 *   so what one sees, what grows there and what one sinks into agree.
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
    if (typeof require === "function" && !InselAdventure.MathUtils) {
        require("./core.js");
    }
    const MathUtils = InselAdventure.MathUtils, smooth = MathUtils.smooth, clamp = MathUtils.clamp, lerp = MathUtils.lerp;

    /** In the order of the channels. sink: metres after standing for a while;
        pace: walking speed left; effort: extra stamina per second while walking. */
    const KINDS = [
        { id: "mud", name: phrase("softGround.mud"), sink: 0.16, pace: 0.70, effort: 0.3 },
        { id: "mire", name: phrase("softGround.mire"), sink: 0.45, pace: 0.45, effort: 0.8 },
        { id: "bog", name: phrase("softGround.bog"), sink: 0.65, pace: 0.34, effort: 1.0 },
        { id: "gravel", name: phrase("softGround.gravel"), sink: 0, pace: 1, effort: 0 }
    ];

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
         * Shares of [mud, mire, bog, gravel], together at most 1. facts:
         *   h          metres above the sea         lift    height scale of the island
         *   slope      rise per metre               hollow  metres below the surroundings
         *   moist      -1 dry .. 1 wet              forest  0..1
         *   shore      metres from the sea
         *   river      null or { edge, over }: metres from the bank and above the water
         *   lake       null or { edge, over }
         *   patch      three noise values -1..1: wide, middle, small
         *   free       0 where nothing soft may lie (trails, start, buildings) .. 1
         */
        static amounts(f) {
            if (f.h < 0.4) {
                return [0, 0, 0, 0];
            }
            const flat = smooth(0.24, 0.10, f.slope), inland = smooth(2.6, 4, f.h), low = smooth(62 * f.lift, 40 * f.lift, f.h);
            let bank = 0, near = 0, stones = 0;
            [f.river, f.lake].forEach(function (water) {
                if (!water) {
                    return;
                }
                /* Floodplain: close to the water and hardly above it. */
                bank = Math.max(bank, smooth(34, 6, water.edge) * smooth(3.2, 1.2, water.over));
                near = Math.max(near, smooth(26, 4, water.edge));
                stones = Math.max(stones, smooth(16, 5, water.edge) * smooth(2.4, 1.2, water.over));
            });
            const wide = f.patch[0], middle = f.patch[1], small = f.patch[2];
            const damp = f.moist * 0.55 + clamp(f.hollow, -1, 1.5) * 0.28;

            /* Bog: wide, open, level and wet land away from running water. */
            const bog = flat * inland * smooth(120 * f.lift, 95 * f.lift, f.h) * smooth(9 * f.lift, 13 * f.lift, f.h) *
        smooth(0.42, 0.62, damp + wide * 0.75 + small * 0.10) * (1 - near) * smooth(0.75, 0.45, f.forest);
            /* Morass: the still banks of rivers and lakes, and hollows in wet woods. */
            const mire = flat * inland * low * Math.max(
                bank * smooth(0.10, 0.34, damp * 0.5 + middle * 0.8 + small * 0.12),
                smooth(0.52, 0.74, damp + middle * 0.62 + small * 0.10) * smooth(0.2, 0.5, f.forest));
            /* Mud: around both, along banks and in damp hollows. */
            const mud = smooth(0.32, 0.14, f.slope) * inland * low * Math.max(
                bank * smooth(-0.12, 0.16, damp * 0.5 + middle * 0.8 + small * 0.2),
                smooth(0.40, 0.60, damp + middle * 0.45 + small * 0.30));
            /* Gravel: the other banks, and stretches of the beach. */
            const gravel = Math.max(
                stones * smooth(0.02, -0.22, damp * 0.4 + middle * 0.8 + small * 0.15) * smooth(0.5, 0.3, f.slope),
                smooth(0.45, 0.9, f.h) * smooth(3.4, 2.4, f.h) * smooth(70, 45, f.shore) * smooth(0.18, 0.42, wide + small * 0.18));

            const list = [mud, mire, bog, gravel];
            let left = 1;
            [2, 1, 0, 3].forEach(function (k) {
                /* Gravel hinders nobody, so it may lie anywhere but under buildings. */
                list[k] = Math.min(left, list[k] * f.free);
                left -= list[k];
            });
            return list;
        }

        /** Works out all grid points; facts(x, z, i) as above, or null for none. */
        fill(facts) {
            const step = this.size / this.segments;
            for (let i = 0; i < this.row * this.row; i++) {
                const f = facts(-this.size / 2 + i % this.row * step, -this.size / 2 + Math.floor(i / this.row) * step, i);
                if (f) {
                    this.set(i, SoftGround.amounts(f));
                }
            }
            return this;
        }
        /**
         * The soft ground of an island, from its pictures or by the rules. free(x, z): is there nothing else that keeps
         * it firm? Only asked where something would lie. Neither in deep water nor on places is any.
         * @param {any} terrain @param {(x: number, z: number) => boolean} [free]
         */
        static onIsland(terrain, free) {
            const { maps } = InselAdventure.GameData, ground = terrain.painted && maps && maps.mud && maps.mire && maps.bog && maps.gravel
                ? new SoftGround({ size: terrain.terrainSize, segments: terrain.terrainSegments }).paint([maps.mud, maps.mire, maps.bog, maps.gravel])
                : SoftGround.byRule(terrain);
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
        /** Takes the shares from pictures, in the order of the channels. @param {any[]} maps */
        paint(maps) {
            maps.forEach((map, k) => {
                /** @type {Uint16Array} */ (InselAdventure.IslandMaps.unpack(map).greys).forEach((grey, i) => {
                    this.data[i * 4 + k] = k === 3 ? 255 - grey : grey;
                });
            });
            return this;
        }
        /** What the shape of the land, its water and its woods make of the ground. @param {any} terrain */
        static byRule(terrain) {
            const ground = new SoftGround({ size: terrain.terrainSize, segments: terrain.terrainSegments });
            const row = ground.row, last = ground.segments, heights = terrain.heights, scale = terrain.config.scale, step = ground.size / last;
            const reach = Math.max(2, Math.round(40 / step)), f = { patch: [0, 0, 0], lift: terrain.config.heightScale };
            function noise(x, z, size, shift) {
                return terrain.noise.value(x / size + shift, z / size + shift * 1.7);
            }
            return ground.fill(function (x, z, i) {
                const h = heights[i], gx = i % row, gz = Math.floor(i / row);
                if (h < 0.4 || h > 125 * f.lift || gx < reach || gz < reach || gx > last - reach || gz > last - reach) {
                    return null;
                }
                f.slope = Math.hypot(heights[i + 1] - heights[i - 1], heights[i + row] - heights[i - row]) / (2 * step);
                if (f.slope > 0.5) {
                    return null;
                }
                f.h = h; f.moist = terrain.moistureAt(x, z);
                f.hollow = (heights[i - reach] + heights[i + reach] + heights[i - reach * row] + heights[i + reach * row]) / 4 - h;
                f.patch[0] = noise(x, z, 210 * Math.sqrt(scale), 14.3); f.patch[1] = noise(x, z, 62, 37.9); f.patch[2] = noise(x, z, 17, 71.1);
                f.shore = h < 3.4 ? terrain.shoreDistance(x, z) : 999;
                f.river = f.lake = null;
                const river = terrain.riverInfo(x, z);
                if (river && !river.dry) {
                    f.river = { edge: river.dist - terrain.riverChannelHalfWidth(river), over: h - river.bed - 0.85 };
                }
                terrain.lakes.forEach(function (lake) {
                    const edge = Math.hypot(x - lake.x, z - lake.z) - lake.r * 0.9;
                    if (edge < 60) {
                        f.lake = { edge: Math.max(0, edge), over: h - lake.level };
                    }
                });
                f.forest = terrain.forestMaskAt(x, z);
                f.free = smooth(3, 9, terrain.trailDistanceAt(x, z)) * smooth(45, 90, Math.hypot(x - terrain.spawn.x, z - terrain.spawn.z)) *
          smooth(1.02, 1.2, Math.hypot(x - terrain.volcano.x, z - terrain.volcano.z) / terrain.volcano.r);
                terrain.landmarks.forEach(function (mark) {
                    f.free *= smooth(32, 62, Math.hypot(x - mark.x, z - mark.z));
                });
                return f.free > 0 ? f : null;
            });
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
            let best = null, most = 0.35;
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
                    const share = smooth(0.15, 0.65, amounts[kind.id]);
                    deep += share * kind.sink * (kind.id === "mud" ? 1 + 0.6 * (o.rain || 0) : 1);
                    slow += share * (1 - kind.pace); effort += share * kind.effort;
                });
            }
            /* Lying down spreads the weight; whoever keeps going sinks less. */
            const goal = deep * (o.moving ? 0.62 : 1) * (1 - 0.35 * Math.min(2, o.low || 0));
            const rate = goal > this.sink ? 0.10 + 0.9 * Math.max(0, goal - this.sink) : 0.9;
            this.sink += clamp(goal - this.sink, -rate * dt, rate * dt);
            /* Being deep in holds back as well, until the legs are out again. */
            this.pace = Math.max(Footing.SLOWEST, (1 - slow) * (1 - 0.25 * Math.min(1, this.sink / Footing.DEEPEST)));
            this.effort = effort;
        }
        /** Running and full jumps need firm ground. */
        get canSprint() {
            return this.pace > 0.85;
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
    Footing.DEEPEST = 0.65;
    Footing.SLOWEST = 0.25;
    /* At or under this share of walking pace the feet are stuck fast. Pure
       bog walks at about 0.29 (0.26 standing still), pure morass at 0.40. */
    Footing.STUCK_PACE = 0.30;

    InselAdventure.SoftGround = SoftGround;
    InselAdventure.Footing = Footing;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { SoftGround: SoftGround, Footing: Footing };
    }
})(typeof window !== "undefined" ? window : globalThis);
