/**
 * Insel Adventure - fruit and nut trees: which one grows at a place, and where on a
 * crown the fruit hangs.
 *
 * What the kinds look like and where they grow say the classes in wilds/trees-fruit.js, the fruit itself is in
 * assets/models/food, food values in items/ and growing times in core.js (PitRules).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }
    const Habitat = InselAdventure.Habitat || require("./habitat.js");

    const { Wilds, WildAbilities: { OrchardShape, BearsFruit, HangsFruit } } = InselAdventure;

    /* By their fruit, as it is planted: the numbers of the class, its id as kind, and weight(site). */
    const KINDS = {};
    Wilds.able(OrchardShape).forEach(function (one) {
        const shape = one.ability.settings;
        KINDS[Wilds.settings(one.kind, BearsFruit).item] = Object.assign({ kind: one.kind }, shape, Wilds.settings(one.kind, HangsFruit), { weight: Habitat.weigh(shape) });
    });
    const NAMES = Object.keys(KINDS);

    function choose(roll, site) {
        return NAMES[Habitat.choose(NAMES.map(function (name, i) {
            return { weight: KINDS[name].weight, i: i };
        }), roll, site).i];
    }

    /**
     * The kind at a place, always the same for one place. roll(x, z) is a
     * repeatable number 0..1. Trees of a grove are mostly of one kind.
     */
    function kindAt(x, z, site, roll) {
        const own = roll(x, z);
        return choose(own < 0.75 ? roll(Math.floor(x / 90), Math.floor(z / 90)) : own * 4 - 3, site);
    }

    /**
     * Places where fruit hangs: on leaf sprays of the crown, evenly at random
     * over all leaf balls by their surface, but not deep inside a neighbour
     * where nobody would see it.
     * balls: { rad, count, at(i), inside(x, y, z) } with [x, y, z] of its spray
     *   number i, and how far out a point is: 0 in the middle, 1 at the surface.
     * Returns [x, y, z] of the twigs.
     */
    function hang(balls, count, rnd) {
        let total = 0;
        const taken = {}, out = [];
        balls.forEach(function (ball) {
            total += ball.rad * ball.rad;
        });
        for (let tries = count * 6; tries > 0 && out.length < count; tries--) {
            let left = rnd() * total, b = 0;
            while (b < balls.length - 1 && (left -= balls[b].rad * balls[b].rad) > 0) {
                b++;
            }
            const i = Math.floor(rnd() * balls[b].count), key = b + ":" + i;
            if (taken[key]) {
                continue;
            }
            taken[key] = true;
            const p = balls[b].at(i);
            let hidden = false;
            for (let o = 0; o < balls.length && !hidden; o++) {
                hidden = o !== b && balls[o].inside(p[0], p[1], p[2]) < 0.72;
            }
            if (!hidden) {
                out.push(p);
            }
        }
        return out;
    }

    InselAdventure.FruitTrees = { KINDS: KINDS, NAMES: NAMES, choose: choose, kindAt: kindAt, hang: hang };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.FruitTrees;
    }
})(typeof window !== "undefined" ? window : globalThis);
