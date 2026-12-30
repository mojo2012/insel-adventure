/**
 * Insel Adventure - data: the island.
 *
 * What there is on it, as plain JSON. How the land looks is painted in the pictures in assets/islands/home/, and
 * where things lie is in the lists beside them: coast, springs, trails and sights in island.js, places in spots.js, what
 * grows and lies about in planting.js.
 *
 * Metres; x runs east, z south, the middle of the island is [0, 0]. Directions are radians, counted from east over south.
 *
 * ground: metres of the darkest (black) and the brightest (white) grey of ground.png.
 * sights: what counts as discovered; r: how near. sign: in paper-map.js, or null; tip: which explanation of
 *   ui.sights.tips in lang/ fits; known: its sign is on the map from the beginning; built: what landmarks.js puts there.
 * numbered: the tall rocks and arches that count as sights as well: rock1, rock2 ...; first: only so many of the list.
 * cliff: the great cliff at the sea with a ledge to walk on, which stays free; direction: its middle, half: half its
 *   length, up and down: how far the ways up to the land and down to the beach go on from its ends.
 * arches: natural rock arches one can walk through. x, z: the exact spot on the finished
 *   island, on the ground in the middle of the way through; turn: direction of the span. Others
 *   go to the end, their number is in saved games.
 * crags: shapes of the rock that breaks through the mountain sides (crags.js); wide: metres
 *   along the slope; crest: stands free on ridges, without an overhang. The list of the island
 *   (assets/islands/home/planting.js) knows them by their number.
 * rocks: tall rocks overgrown with vines (vine-rocks.js), in the same way; r: metres from
 *   the middle to the wall, there the ground is measured; room: metres kept free around the
 *   middle; vine: direction in which the vines hang. The first of them count as discoveries (numbered).
 * horizon: the islands far out at sea, in the same way.
 * places: what stands on the island. Each needs its spot in spots.js, under its kind, from the second one on with a
 *   number (cave, cave1, cave2), and ground.png has to be painted as it needs the ground. kind: a class in sites/,
 *   which says what it can do and how much room it needs. room: a cave of its own, see caves.js; form: which one of a
 *   few; spots: only these stay free, [x, z, radius] around it; sign, tip: another mark on the map than the others of
 *   its kind; onMap: false for those without one; late: came to the island after games had been
 *   saved, see terrain-places.js. New places go to the end.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.world = {
        "ground": { "black": -100, "white": 555.35 },
        "sights": [
            { "id": "lake", "r": 300, "sign": null, "tip": "lake" },
            { "id": "peak", "r": 210, "sign": "peak", "tip": "rock" },
            { "id": "circle", "r": 110, "sign": "stones", "tip": "circle", "built": "stoneCircle" },
            { "id": "lighthouse", "r": 150, "sign": "light", "tip": "lighthouse" },
            { "id": "giantTree", "r": 130, "sign": "tree", "tip": "giantTree", "built": "giantTree" },
            { "id": "sunTemple", "r": 120, "sign": "temple", "tip": "temple" },
            { "id": "secondWreck", "r": 130, "sign": "wreck", "tip": "wreck" },
            { "id": "volcano", "r": 300, "sign": "volcano", "tip": "volcano", "known": true }
        ],
        "numbered": {
            "rocks": { "id": "rock", "first": 3, "sign": "peak", "tip": "rock" },
            "arches": { "id": "arch", "sign": "arch", "tip": "arch" }
        },
        "cliff": { "direction": -2.80, "half": 130, "up": 95, "down": 85 },
        "arches": [
            { "model": "nature/arch-1", "x": -920.74, "z": 1135.93, "turn": 0.1763 },
            { "model": "nature/arch-2", "x": -943.02, "z": -826.67, "turn": -3.0767 },
            { "model": "nature/arch-3", "x": 1047.45, "z": 350.47, "turn": -1.7541 },
            { "model": "nature/arch-4", "x": 393.01, "z": 884.23, "turn": 2.8972 },
            { "model": "nature/arch-5", "x": -1430.57, "z": -815.35, "turn": 1.6176 },
            { "model": "nature/arch-6", "x": -933.10, "z": 351.85, "turn": 0.8783 }
        ],
        "crags": [
            { "model": "nature/crag-low", "wide": 26 },
            { "model": "nature/crag-roof", "wide": 21 },
            { "model": "nature/crag-face", "wide": 28 },
            { "model": "nature/crag-face2", "wide": 20 },
            { "model": "nature/crag-wall", "wide": 27 },
            { "model": "nature/crag-pillars", "wide": 11, "crest": true },
            { "model": "nature/crag-slabs", "wide": 9, "crest": true }
        ],
        "rocks": [
            { "model": "nature/vine-rock-1", "x": 123.28, "z": 1526.47, "r": 6.01, "room": 6.39, "vine": 3.03 },
            { "model": "nature/vine-rock-2", "x": -5.41, "z": -1159.68, "r": 6.70, "room": 7.03, "vine": 1.18 },
            { "model": "nature/vine-rock-3", "x": -204.18, "z": 737.50, "r": 5.25, "room": 5.31, "vine": 1.53 },
            { "model": "nature/vine-rock-4", "x": -1555.41, "z": 1407.26, "r": 5.97, "room": 6.14, "vine": 0.31 },
            { "model": "nature/vine-rock-5", "x": -1315.42, "z": 669.33, "r": 4.97, "room": 5.29, "vine": 0.24 },
            { "model": "nature/vine-rock-6", "x": 1612.22, "z": -816.40, "r": 5.34, "room": 5.99, "vine": 2.33 },
            { "model": "nature/vine-rock-7", "x": 1533.82, "z": -1355.04, "r": 4.22, "room": 4.52, "vine": 1.69 },
            { "model": "nature/vine-rock-8", "x": 1540.88, "z": 243.45, "r": 6.52, "room": 6.77, "vine": 2.45 },
            { "model": "nature/vine-rock-9", "x": -831.02, "z": -146.35, "r": 5.15, "room": 5.63, "vine": 1.39 },
            { "model": "nature/vine-rock-10", "x": -929.27, "z": -928.65, "r": 5.94, "room": 7.13, "vine": 0.84 },
            { "model": "nature/vine-rock-11", "x": 787.24, "z": -352.40, "r": 5.82, "room": 6.02, "vine": 1.75 },
            { "model": "nature/vine-rock-12", "x": 135.61, "z": 1170.73, "r": 4.77, "room": 5.24, "vine": 1.52 },
            { "model": "nature/vine-rock-13", "x": -1360.77, "z": -1067.36, "r": 4.25, "room": 4.55, "vine": 1.08 },
            { "model": "nature/vine-rock-14", "x": 1073.02, "z": 456.55, "r": 6.73, "room": 6.71, "vine": 2.01 }
        ],
        "horizon": [
            { "model": "horizon/cliffs", "x": -3050, "z": -2450 },
            { "model": "horizon/ridge", "x": 3300, "z": -1500 },
            { "model": "horizon/twins", "x": 2450, "z": 2850 },
            { "model": "horizon/meadow", "x": -3450, "z": 1050 },
            { "model": "horizon/volcano", "x": 600, "z": -3550 },
            { "model": "horizon/islet-1", "x": 3050, "z": 3250 },
            { "model": "horizon/islet-2", "x": -3600, "z": -2050 },
            { "model": "horizon/islet-3", "x": 1120, "z": -3320 }
        ],
        "places": [
            { "kind": "cliffCave", "room": "small", "onMap": false },
            { "kind": "cliffCave", "room": "home", "onMap": false },
            { "kind": "cliffCave", "room": "hall" },
            { "kind": "cliffCave", "room": "small", "onMap": false },
            { "kind": "cliffCave", "room": "store", "onMap": false },
            { "kind": "village",
                "spots": [[-11, -4, 6.2], [10, -3, 6.5], [-22, 6, 6], [23, -1, 6.1], [1, -16, 7.2], [-31, -7, 5.9], [33, 11, 6.1], [13.2, 52.5, 6.3],
                    [0, 0, 7.5], [0, 14, 9], [2, 24, 8], [-15, 21, 7], [16, 20, 8], [-30, 28, 7], [34, 26, 5]] },
            { "kind": "ship" },
            { "kind": "temple" },
            { "kind": "fortress" },
            { "kind": "mine" },
            { "kind": "cave", "room": "crack" },
            { "kind": "cave", "room": "tomb", "sign": "grave", "tip": "grave" },
            { "kind": "cave", "room": "pool", "sign": null, "tip": "caveLake" },
            { "kind": "colliery", "late": true },
            { "kind": "settlement", "late": true },
            { "kind": "firetemple", "late": true },
            { "kind": "firesite", "late": true },
            { "kind": "relic", "form": "head", "late": true },
            { "kind": "relic", "form": "altar", "late": true },
            { "kind": "relic", "form": "pointer", "late": true },
            { "kind": "relic", "form": "pillars", "late": true },
            { "kind": "relic", "form": "fallen", "late": true },
            { "kind": "relic", "form": "gate", "late": true },
            { "kind": "relic", "form": "guardian", "late": true },
            { "kind": "relic", "form": "stelae", "late": true },
            { "kind": "relic", "form": "snake", "late": true },
            { "kind": "relic", "form": "house", "late": true },
            { "kind": "relic", "form": "head", "late": true },
            { "kind": "relic", "form": "altar", "late": true },
            { "kind": "relic", "form": "pointer", "late": true },
            { "kind": "relic", "form": "pillars", "late": true },
            { "kind": "relic", "form": "fallen", "late": true },
            { "kind": "relic", "form": "gate", "late": true },
            { "kind": "relic", "form": "guardian", "late": true },
            { "kind": "relic", "form": "house", "late": true },
            { "kind": "relic", "form": "stelae", "late": true },
            { "kind": "relic", "form": "snake", "late": true },
            { "kind": "relic", "form": "head", "late": true },
            { "kind": "relic", "form": "altar", "late": true },
            { "kind": "relic", "form": "pointer", "late": true },
            { "kind": "relic", "form": "guardian", "late": true },
            { "kind": "relic", "form": "fallen", "late": true },
            { "kind": "relic", "form": "pillars", "late": true },
            { "kind": "relic", "form": "stelae", "late": true },
            { "kind": "relic", "form": "house", "late": true },
            { "kind": "relic", "form": "snake", "late": true },
            { "kind": "relic", "form": "gate", "late": true },
            { "kind": "relic", "form": "head", "late": true },
            { "kind": "relic", "form": "stelae", "late": true },
            { "kind": "relic", "form": "pointer", "late": true },
            { "kind": "relic", "form": "pillars", "late": true },
            { "kind": "capsized", "late": true },
            { "kind": "flotsam", "form": "camp", "late": true,
                "spots": [[-25, -31, 6], [-8, -16, 7], [3, -24, 4.5], [14, -20, 8], [27, -25, 5], [-17, -21, 4], [-13.5, -24, 3], [33, -20, 2]] },
            { "kind": "flotsam", "form": "few", "late": true, "spots": [[0, -19, 4.5]], "onMap": false },
            { "kind": "flotsam", "form": "few", "late": true, "spots": [[0, -19, 4.5]], "onMap": false },
            { "kind": "balloon", "late": true, "spots": [[0, 0, 7], [0, 7, 5.5], [0, 15, 5], [0, 22, 4]] }
        ]
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
