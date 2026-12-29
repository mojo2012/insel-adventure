/**
 * Insel Adventure - what grows at a place, chosen by what each kind likes.
 *
 * likes, shuns and onDry are explained in abilities/trees.js. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** All a place can have, 0 to 1. */
    const TRAITS = ["dry", "wet", "high", "upland", "steep", "warm", "bloom", "grove", "fresh", "bank"];

    function share(site, trait) {
        return site[trait] || 0;
    }

    /** How often a kind is chosen at a site, as a function: read once, asked for every tree. */
    function weigh(kind) {
        const always = kind.likes.always || 0, shuns = Object.entries(kind.shuns || {});
        const likes = Object.entries(kind.likes).filter(function (like) {
            return like[0] !== "always";
        })
            .map(function (like) {
                return { traits: like[0].split(" "), much: like[1] };
            });
        return function (site) {
            if (kind.onDry != null && site.dry) {
                return kind.onDry;
            }
            let weight = always;
            for (let i = 0; i < likes.length; i++) {
                let much = likes[i].much;
                const traits = likes[i].traits;
                for (let k = 0; k < traits.length; k++) {
                    much *= share(site, traits[k]);
                }
                weight += much;
            }
            for (let i = 0; i < shuns.length; i++) {
                weight *= 1 - shuns[i][1] * share(site, shuns[i][0]);
            }
            return Math.max(0, weight);
        };
    }

    /** The kind out of a list, each with weight(site), for a roll 0..1. */
    function choose(kinds, roll, site) {
        let total = 0, i;
        const weights = kinds.map(function (kind) {
            const w = kind.weight(site); total += w; return w;
        });
        let left = Math.min(1, Math.max(0, roll)) * total;
        for (i = 0; i < kinds.length - 1; i++) {
            left -= weights[i]; if (left < 0) {
                break;
            }
        }
        return kinds[i];
    }

    InselAdventure.Habitat = { TRAITS: TRAITS, weigh: weigh, choose: choose };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Habitat;
    }
})(typeof window !== "undefined" ? window : globalThis);
