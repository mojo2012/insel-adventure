/**
 * Insel Adventure - the kinds of trees: which one grows at a place, its colour and name.
 *
 * Proportions, colours and what each kind likes are in data/trees.js.
 * No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.trees)) {
        require("./data/trees.js");
    }
    var Habitat = InselAdventure.Habitat || require("./habitat.js");

    /** The forms of the data with their name, weight(site) and side crowns { angle, dist, rad, dy, baseFrac }. */
    function forms(list) {
        return list.map(function (entry) {
            var form = Object.assign({}, entry, { label: phrase("treeSpecies." + (entry.name || entry.id)), weight: Habitat.weigh(entry) });
            if (entry.sides) {
                form.sides = entry.sides.map(function (s) {
                    return { angle: s[0], dist: s[1], rad: s[2], dy: s[3], baseFrac: s[4] };
                });
            }
            return form;
        });
    }
    var LEAFY = forms(InselAdventure.GameData.trees.leafy), PINE = forms(InselAdventure.GameData.trees.pine);

    /** Repeatable number 0..1 for a place, so a tree keeps its kind after loading. */
    function rollAt(x, z) {
        var n = Math.imul(Math.round(x * 10), 374761393) + Math.imul(Math.round(z * 10), 668265263);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }

    /** Which of its colours a tree has: groves in flower mostly share one. */
    function colourRoll(form, x, z) {
        var own = rollAt(z, x);
        return form.id === "blossom" && own < 0.8 ? rollAt(Math.floor(x / 110), Math.floor(z / 110)) : own * 13 % 1;
    }

    /** Name of a tree by kind and age. */
    function labelFor(form, pine, ageClass) {
        var name = form.label || (pine ? phrase("treeSpecies.pine") : phrase("treeSpecies.tree"));
        if (form.ageless) {
            return name;
        }
        /* German needs to know the gender: der Ahorn, die Eiche. */
        var masc = /(baum|ahorn)$/i.test(name) ? "Masc" : "";
        return ["sapling", "huge", "ancient"].indexOf(ageClass) >= 0 ? phrase("treeSpecies." + ageClass + masc, { name: name }) : name;
    }

    /** Parts that join a tree to the ground; they stay when it falls. */
    var FOOT_PARTS = { treeSoil: 1, treeRoots: 1 };

    InselAdventure.TreeSpecies = {
    /** Dead and without leaves. */
        BARE: LEAFY.find(function (form) {
            return form.id === "bare";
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
