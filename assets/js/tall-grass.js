/**
 * Insel Adventure - one grass, one height, everywhere it grows.
 *
 * Grass remembers where grass was cut and how far it has grown back.
 * Times are absolute game hours. No DOM, no Three.js; the blades themselves
 * are drawn by GroundCover.Grass.
 *
 * A tool cuts with cut(x, z, radius, now) and gets the square metres back.
 * How high it gets, how fast it grows back and how it slows says its kind (CoversMeadows in
 * abilities/stands.js). Which tools can do it, and how wide, say their ability CutsGrass (tool.js).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const CELL = 4;
    if (typeof require === "function" && !(InselAdventure.WildAbilities && InselAdventure.WildAbilities.CoversMeadows)) {
        require("./wilds/stands.js");
    }
    const RULES = InselAdventure.WildAbilities.CoversMeadows.here, SLOWS = RULES.slows;

    class TallGrass {
    /** field(x, z): how much grass belongs there, 0..1. */
        constructor(field) {
            /** @type {any[]} */ this.cuts;
            /** @type {Map<any, any>} */ this.grid;
            this.field = field; this.reset();
        }
        reset() {
            this.cuts = []; this.grid = new Map();
        }
        static key(x, z) {
            return Math.floor(x / CELL) + "," + Math.floor(z / CELL);
        }
        add(cut) {
            this.cuts.push(cut);
            for (let i = Math.floor((cut.x - cut.r) / CELL); i <= Math.floor((cut.x + cut.r) / CELL); i++) {
                for (let j = Math.floor((cut.z - cut.r) / CELL); j <= Math.floor((cut.z + cut.r) / CELL); j++) {
                    const key = i + "," + j;
                    if (!this.grid.has(key)) {
                        this.grid.set(key, []);
                    }
                    this.grid.get(key).push(cut);
                }
            }
        }
        /** Height of the grass at a spot, 0 (just cut) to 1 (full grown). */
        grown(x, z, now) {
            const list = this.grid.get(TallGrass.key(x, z));
            let age = RULES.backHours;
            for (let i = 0; list && i < list.length; i++) {
                if (Math.hypot(list[i].x - x, list[i].z - z) <= list[i].r + 1e-6) {
                    age = Math.min(age, now - list[i].at);
                }
            }
            return Math.max(0, age / RULES.backHours);
        }
        /** One grass, one height in metres: the field says how high it
            stands there, grown says how far it is back after
            cutting. Drawing and walking both read this height. */
        heightAt(/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ now) {
            return Math.sqrt(Math.max(0, this.field(x, z))) * RULES.height * this.grown(x, z, now);
        }
        /** How much the grass holds back whoever walks there, 0..1: nothing
            below slows.from, full at slows.full. */
        resistance(x, z, now) {
            const height = this.heightAt(x, z, now);
            return Math.max(0, Math.min(1, (height - SLOWS.from) / (SLOWS.full - SLOWS.from)));
        }
        /** Walking speed left at a resistance. */
        static pace(resistance) {
            return 1 - (1 - SLOWS.pace) * resistance;
        }
        static canSprint(resistance) {
            return resistance < SLOWS.sprint;
        }
        /** Is there grass to cut? */
        stands(x, z, now) {
            return this.heightAt(x, z, now) > RULES.cutFrom;
        }
        /** Cuts everything within the radius; returns the square metres of grass it gave. */
        cut(x, z, radius, now) {
            let hit = 0, all = 0;
            const step = radius / 3;
            for (let i = -3; i <= 3; i++) {
                for (let j = -3; j <= 3; j++) {
                    if (i * i + j * j > 9) {
                        continue;
                    }
                    all++;
                    if (this.stands(x + i * step, z + j * step, now)) {
                        hit++;
                    }
                }
            }
            if (!hit) {
                return 0;
            }
            if (this.cuts.length >= TallGrass.MOST) {
                this.rebuild(this.cuts.slice(-TallGrass.MOST + 1));
            }
            this.add({ x: x, z: z, r: radius, at: now });
            return hit / all * Math.PI * radius * radius;
        }
        rebuild(cuts) {
            this.reset(); cuts.forEach(this.add, this);
        }
        /** Forgets what is full grown again. */
        prune(now) {
            const left = this.cuts.filter(function (c) {
                return now - c.at < RULES.backHours;
            });
            if (left.length < this.cuts.length) {
                this.rebuild(left);
            }
        }
        /** [[x, z, radius, hour], ...] */
        serialize() {
            return this.cuts.map(function (c) {
                return [c.x, c.z, c.r, c.at].map(function (v) {
                    return Math.round(v * 10) / 10;
                });
            });
        }
        restore(list, now) {
            this.rebuild((Array.isArray(list) ? list : []).filter(function (e) {
                return Array.isArray(e) && e.length === 4 && e.every(Number.isFinite) && e[2] > 0 && e[2] <= 5 &&
          e[3] <= now + 1 && now - e[3] < RULES.backHours;
            }).slice(-TallGrass.MOST).map(function (e) {
                return { x: e[0], z: e[1], r: e[2], at: e[3] };
            }));
        }
    }
    /** Cuts that are remembered; the oldest go first. */
    TallGrass.MOST = 1500;

    InselAdventure.TallGrass = TallGrass;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { TallGrass: TallGrass };
    }
})(typeof window !== "undefined" ? window : globalThis);
