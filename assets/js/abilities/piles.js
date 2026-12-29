/**
 * Insel Adventure - what the piles can do that lie about to be gathered (wilds/piles.js).
 *
 * Strewn says where a kind lies: UnderPalms, BesideTrees, InTheOpen. Pile says how one is laid
 * out of the models of its kind: FallenFruit, BerryBush, Branches, LooseStones. resource-nodes.js
 * does it, once at the start; a kind needs one of each. All piles stay plain entries of a list.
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

    /* ---------- Where they lie ---------- */
    /**
     * @typedef {{ x: number, z: number, s: number }} Tree
     * @typedef {{ x: number, z: number }} Place
     * @typedef {{ random: () => number, chance: () => number, palms: Tree[], trees: Tree[],
     *   nearest: (list: Tree[], x: number, z: number) => Tree, free: (x: number, z: number) => boolean,
     *   forest: (x: number, z: number) => number, open: (volcano: number, fits: (spot: any) => boolean) => Place | null,
     *   scaled: (height: number) => number, put: (at: Place) => void }} Island
     * random: for the places; chance: the random numbers of the whole island; free: dry and not steep;
     * open: tries one place anywhere, null when it is none; scaled: heights grow with the mountains;
     * put: lays one there, at once, as that takes random numbers of the island, too
     */
    /** Lies all over the island; every kind of pile has one such ability. */
    class Strewn extends Ability {
    /** How many on an island of the basic size. */
        static fields = { number: f.whole(0, 5000) };
        /** Where one lies that is wanted at a place. @param {Island} _island @param {number} x @param {number} z @returns {Place} */
        near(_island, x, z) {
            return { x: x, z: z };
        }
        /** Puts so many of them on the island. @param {Island} _island @param {number} _count @returns {void} */
        strew(_island, _count) {}
    }

    /** Has fallen from a palm, right under its crown. */
    class UnderPalms extends Strewn {
    /** @override */
        static fields = Object.assign({}, Strewn.fields, {
            reach: f.metres(0.1, 20), under: range(f.metres(0.1, 20))   // from the trunk under a palm of size 1; the least and most
        });
        /** Metres from the trunk it may lie. @param {number} size of the palm */
        drip(size) {
            const set = this.settings; return Math.min(set.under[1], Math.max(set.under[0], set.reach * (size || 1)));
        }
        /** @param {Island} island @param {Tree} palm @returns {Place} */
        below(island, palm) {
            const drip = this.drip(palm.s);
            for (let i = 0; i < 14; i++) {
                const a = island.random() * Math.PI * 2, d = 0.65 + island.random() * Math.max(0.3, drip - 0.65);
                const x = palm.x + Math.cos(a) * d, z = palm.z + Math.sin(a) * d;
                if (island.free(x, z)) {
                    return { x: x, z: z };
                }
            }
            return { x: palm.x + 0.8, z: palm.z };
        }
        /** @param {Island} island @param {number} x @param {number} z @override */
        near(island, x, z) {
            return this.below(island, island.nearest(island.palms, x, z));
        }
        /** @param {Island} island @param {number} count @override */
        strew(island, count) {
            for (let i = 0; i < count; i++) {
                island.put(this.below(island, /** @type {Tree} */ (island.palms[Math.floor(island.random() * island.palms.length)])));
            }
        }
    }

    /** Has fallen from another tree: on the forest floor, not in the middle of a meadow. */
    class BesideTrees extends Strewn {
    /** @override */
        static fields = Object.assign({}, Strewn.fields, {
            away: range(f.metres(0.1, 20)),   // from the tree
            meadow: f.number(0, 1),           // chance at a tree that stands alone; in a dense forest it is 1
            /* Metres to a tree anywhere, and in a wood at least so dense. */
            close: f.group({ anywhere: f.metres(0, 50), wood: f.metres(0, 50), forest: f.number(0, 1) })
        });
        /** @param {number} distance to the tree @param {number} forest how dense, 0 to 1 */
        fits(distance, forest) {
            const close = this.settings.close; return distance <= close.wood && forest >= close.forest || distance <= close.anywhere;
        }
        /** @param {Island} island @param {Tree} tree @returns {Place} */
        beside(island, tree) {
            for (let i = 0; i < 16; i++) {
                const a = island.random() * Math.PI * 2, d = between(this.settings.away, island.random());
                const x = tree.x + Math.cos(a) * d, z = tree.z + Math.sin(a) * d;
                if (island.free(x, z) && this.fits(d, island.forest(x, z))) {
                    return { x: x, z: z };
                }
            }
            return { x: tree.x + 1.4, z: tree.z };
        }
        /** @param {Island} island @param {number} x @param {number} z @override */
        near(island, x, z) {
            return this.beside(island, island.nearest(island.trees, x, z));
        }
        /** @param {Island} island @param {number} count @override */
        strew(island, count) {
            let placed = 0, guard = count * 40;
            const alone = this.settings.meadow;
            function any() {
                return /** @type {Tree} */ (island.trees[Math.floor(island.random() * island.trees.length)]);
            }
            while (placed < count && guard-- > 0) {
                const tree = any();
                if (island.random() > alone + island.forest(tree.x, tree.z) * (1 - alone)) {
                    continue;
                }
                island.put(this.beside(island, tree));
                placed++;
            }
            for (; placed < count; placed++) {
                island.put(this.beside(island, any()));
            }
        }
    }

    /** Lies or grows in the open country, away from rivers. */
    class InTheOpen extends Strewn {
    /** @override */
        static fields = Object.assign({}, Strewn.fields, {
            above: f.number(-10, 1000), below: f.optional(f.number(0, 1000)),   // metres above the sea; below moves with the mountains
            moist: f.optional(f.number(-1, 1)),        // above this, -1 dry to 1 wet
            volcano: f.optional(f.metres(0, 2000), 0),   // from its middle
            /* Above so many metres or so near the coast (1 is the shore line); elsewhere: share left in other places. */
            rocky: f.optional(f.group({ above: f.metres(0, 1000), coast: f.number(0, 2), elsewhere: f.number(0, 1) }))
        });
        /** @param {{ height: number, coast: number, moisture: number }} spot @param {Island} island @returns {boolean} */
        suits(spot, island) {
            const set = this.settings, rocky = set.rocky;
            if (spot.height <= set.above || set.below != null && spot.height >= island.scaled(set.below) || set.moist != null && spot.moisture <= set.moist) {
                return false;
            }
            return !rocky || spot.height > island.scaled(rocky.above) || spot.coast > rocky.coast || island.chance() < rocky.elsewhere;
        }
        /** @param {Island} island @param {number} count @override */
        strew(island, count) {
            const self = this;
            let guard = count * 60;
            while (count > 0 && guard-- > 0) {
                const at = island.open(this.settings.volcano, function (spot) {
                    return self.suits(spot, island);
                });
                if (at) {
                    island.put(at); count--;
                }
            }
        }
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
        Strewn: Strewn, UnderPalms: UnderPalms, BesideTrees: BesideTrees, InTheOpen: InTheOpen,
        Pile: Pile, FallenFruit: FallenFruit, BerryBush: BerryBush, Branches: Branches, LooseStones: LooseStones, Shatters: Shatters, Burns: Burns
    });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WildAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
