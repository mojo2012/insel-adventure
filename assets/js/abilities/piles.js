/**
 * Insel Adventure - what the piles can do that lie about to be gathered (wilds/piles.js).
 *
 * Pile says how one is laid out of the models of its kind: FallenFruit, BerryBush, Branches, LooseStones; a kind
 * needs one of them. resource-nodes.js does it, once at the start, where the list of the island says
 * (assets/islands/home/planting.js). All piles stay plain entries of a list.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    const { Ability, fields: f } = InselAdventure, { between } = InselAdventure.WildAbilities;

    /** @param {any} one */
    function range(one) {
        return f.each(one, 2);
    }

    /* ---------- How they are laid ---------- */
    /**
     * @typedef {{ random: () => number, height: (x: number, z: number) => number, base: (x: number, z: number, r: number) => number,
     *   leaf: () => number, rock: () => number,
     *   add: (model: string, at: number[], turned: number[], size: number[], colour: number | null, gone?: boolean) => any }} Ground
     * base: the lowest ground so far around; leaf, rock: a random colour; add: one piece, back comes its entry { x, y, z, sx, sy, sz };
     * gone: false for what stays there when the pile has been gathered
     */
    /** How one is laid; numbers and shape of a pile. Every kind of pile has one such ability. */
    class Pile extends Ability {
        static fields = { hand: f.metres(0, 3), marker: f.metres(0.2, 4) };   // height at which one picks it; size of the ring around it
        /** @param {Ground} _ground @param {number} _x @param {number} _z @param {string[]} _models of its kind */
        lay(_ground, _x, _z, _models) {}
    }
    /** Of so many pieces, all within so many metres. */
    const LOOSE = Object.assign({}, Pile.fields, { pieces: f.whole(1, 30), spread: f.metres(0, 4) });
    /** A random step to the side. @param {Ground} ground @param {number} spread */
    function step(ground, spread) {
        return (ground.random() - 0.5) * spread;
    }

    /** Round fruit on the ground; the first is still green. */
    class FallenFruit extends Pile {
    /** @override */
        static fields = Object.assign({}, LOOSE, { size: f.number(0.05, 10), lift: f.metres(0, 2), green: f.whole(0, 0xffffff), ripe: f.whole(0, 0xffffff) });
        /** @param {Ground} ground @param {number} x @param {number} z @param {string[]} models @override */
        lay(ground, x, z, models) {
            const set = this.settings;
            for (let k = 0; k < set.pieces; k++) {
                const px = x + step(ground, this.settings.spread), pz = z + step(ground, this.settings.spread);
                ground.add(/** @type {string} */ (models[0]), [px, ground.height(px, pz) + set.lift, pz], [1.35, ground.random() * 6.283, 0.3 * k], [set.size, set.size, set.size], k ? set.ripe : set.green);
            }
        }
    }

    /** Bushes with berries on them; models: bush, berry. The bushes stay when it has been gathered. */
    class BerryBush extends Pile {
    /** @override */
        static fields = Object.assign({}, LOOSE, { berries: f.whole(1, 100), size: f.number(0.05, 10), bush: range(f.metres(0.1, 5)) });   // size: of a berry
        /** @param {Ground} ground @param {number} x @param {number} z @param {string[]} models @override */
        lay(ground, x, z, models) {
            const set = this.settings, bushes = [];
            let k;
            for (k = 0; k < set.pieces; k++) {
                const r = between(set.bush, ground.random()), bx = x + step(ground, this.settings.spread), bz = z + step(ground, this.settings.spread);
                bushes.push(ground.add(/** @type {string} */ (models[0]), [bx, ground.height(bx, bz) + r * 0.62, bz],
                    [ground.random() * 0.2 - 0.1, ground.random() * 3, ground.random() * 0.2 - 0.1], [r, r * 0.85, r], ground.leaf(), false));
            }
            for (k = 0; k < set.berries; k++) {
                const a = ground.random() * Math.PI * 2, out = 0.55 + ground.random() * 0.5;
                /* On the outside of the foliage, in the upper half. */
                const bush = bushes[k % bushes.length], high = ground.random() * 0.75, flat = Math.sqrt(1 - high * high) * bush.sx * (0.86 + (out - 0.55) * 0.24);
                ground.add(/** @type {string} */ (models[1]), [bush.x + Math.cos(a) * flat, bush.y + high * bush.sy * 0.95, bush.z + Math.sin(a) * flat], [0, a, 0], [set.size, set.size, set.size], null);
            }
        }
    }

    /** A small stack of branches side by side, two and three high. */
    class Branches extends Pile {
    /** @override */
        static fields = Object.assign({}, Pile.fields, {
            /* Each branch: metres along, across and up, turned (radians), size, and the other way round. */
            branches: f.list({ along: f.number(-3, 3), across: f.number(-3, 3), up: f.metres(0, 3), turn: f.number(-4, 4), size: f.number(0.05, 10), back: f.optional(f.flag()) }) });
        /** @param {Ground} ground @param {number} x @param {number} z @param {string[]} models @override */
        lay(ground, x, z, models) {
            const turn = ground.random() * Math.PI * 2, ca = Math.cos(turn), sa = Math.sin(turn);
            this.settings.branches.forEach(function (/** @type {any} */ b) {
                const px = x + b.along * ca - b.across * sa, pz = z + b.along * sa + b.across * ca;
                ground.add(/** @type {string} */ (models[0]), [px, ground.height(px, pz) + b.up, pz], [b.turn * 1.2 + (b.back ? Math.PI : 0), -turn - b.turn, 0], [b.size, b.size, b.size], null);
            });
        }
    }

    /** Some stones, half in the ground. */
    class LooseStones extends Pile {
    /** @override */
        static fields = Object.assign({}, LOOSE, { size: range(f.metres(0.02, 3)) });
        /** @param {Ground} ground @param {number} x @param {number} z @param {string[]} models @override */
        lay(ground, x, z, models) {
            for (let k = 0; k < this.settings.pieces; k++) {
                const s = between(this.settings.size, ground.random()), px = x + step(ground, this.settings.spread), pz = z + step(ground, this.settings.spread);
                ground.add(/** @type {string} */ (models[0]), [px, ground.base(px, pz, s * 0.6) + s * 0.34, pz],
                    [ground.random() * 3, ground.random() * 3, ground.random() * 3], [s, s * 0.8, s], ground.rock());
            }
        }
    }

    /* ---------- What can happen to them ---------- */
    /** Whoever holds a tool that breaks rock can smash it instead of picking it up. */
    class Shatters extends Ability {
        static fields = { needs: f.number(0, 100), stamina: f.number(0, 100), more: f.number(0, 1) };   // needs: stamina one must have left; more: chance of one piece more
    }
    /** Is gone where the lava of the volcano was; dry: already where it only scorched the ground. */
    class Burns extends Ability {
        static fields = { dry: f.optional(f.flag(), false) };
    }

    Object.assign(InselAdventure.WildAbilities, {
        Pile: Pile, FallenFruit: FallenFruit, BerryBush: BerryBush, Branches: Branches, LooseStones: LooseStones, Shatters: Shatters, Burns: Burns
    });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WildAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
