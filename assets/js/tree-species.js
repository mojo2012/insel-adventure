/**
 * Insel Adventure - the kinds of trees: which one grows at a place, its colour and name.
 *
 * Proportions, colours and what each kind likes say the classes in wilds/trees-leafy.js and
 * trees-conifers.js (Broadleaf and Conifer in abilities/trees.js).
 * No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }
    const Habitat = InselAdventure.Habitat || require("./habitat.js");

    const { Wilds, WildAbilities } = InselAdventure, { Broadleaf, Conifer, OnSavanna, treeCan } = WildAbilities;

    /** All forms of a group: { id of their kind, kind the same, label, weight(site), side crowns { angle, dist, rad, dy, baseFrac } and the numbers of the class }. @param {any} Group @returns {any[]} */
    function forms(Group) {
        return Wilds.able(Group).flatMap(function (one) {
            const about = one.ability.settings;
            return about.forms.map(function (/** @type {any} */ entry, /** @type {number} */ number) {
                return Object.assign({ id: one.kind, number: number, kind: one.kind, ageless: about.ageless, bare: about.bare, together: about.together }, entry);
            });
        }).map(function (/** @type {any} */ entry) {
            const form = Object.assign({}, entry, { label: Wilds.says(entry.kind, "name"), weight: Habitat.weigh(entry) });
            if (entry.sides) {
                form.sides = entry.sides.map(function (s) {
                    return { angle: s[0], dist: s[1], rad: s[2], dy: s[3], baseFrac: s[4] };
                });
            }
            return form;
        });
    }
    const LEAFY = forms(Broadleaf), PINE = forms(Conifer);

    /** Repeatable number 0..1 for a place, so a tree keeps its kind after loading. */
    function rollAt(x, z) {
        let n = Math.imul(Math.round(x * 10), 374761393) + Math.imul(Math.round(z * 10), 668265263);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }

    /** Which of its colours a tree has: groves in flower mostly share one. */
    function colourRoll(form, x, z) {
        const own = rollAt(z, x);
        return form.together && own < 0.8 ? rollAt(Math.floor(x / 110), Math.floor(z / 110)) : own * 13 % 1;
    }

    /** Name of a tree by kind and age. @param {any} form @param {string} ageClass */
    function labelFor(form, ageClass) {
        const name = form.label;
        if (form.ageless) {
            return name;
        }
        /* German needs to know the gender: der Ahorn, die Eiche. */
        const masc = /(baum|ahorn)$/i.test(name) ? "Masc" : "";
        return ["sapling", "huge", "ancient"].indexOf(ageClass) >= 0 ? phrase("treeSpecies." + ageClass + masc, { name: name }) : name;
    }

    /** Parts that join a tree to the ground; they stay when it falls. */
    const FOOT_PARTS = { treeSoil: 1, treeRoots: 1 };

    InselAdventure.TreeSpecies = {
    /** Dead and without leaves. */
        BARE: LEAFY.find(function (form) {
            return form.bare;
        }),
        /** The flat tree of the dry savanna. */
        SAVANNA: LEAFY.find(function (form) {
            return treeCan(form, OnSavanna);
        }),
        FOOT_PARTS: FOOT_PARTS,
        LEAFY: LEAFY, PINE: PINE, rollAt: rollAt, colourRoll: colourRoll, labelFor: labelFor,
        leafy: function (roll, site) {
            return Habitat.choose(LEAFY, roll, site);
        },
        pine: function (roll, site) {
            return Habitat.choose(PINE, roll, site);
        }
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TreeSpecies;
    }
})(typeof window !== "undefined" ? window : globalThis);
