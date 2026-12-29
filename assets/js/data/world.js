/**
 * Insel Adventure - data: the island.
 *
 * Where everything lies, as plain JSON: another island is another file like this
 * one. terrain-model.js makes the ground of it, terrain-places.js finds the exact spot of
 * every place, and what grows and lies about follows from the ground.
 *
 * Metres; x runs east, z south, the middle of the island is [0, 0]. The plan is
 * drawn for a round island and bent to the outline afterwards. Heights are above the
 * sea. Directions are radians, counted from east over south.
 *
 * outline: [degrees, share of the radius], the coast; calm: directions with a
 *   straight shore. start, lighthouse, wreck: on the shore in a direction; inland: metres
 *   from the sea, share: of the way to it.
 * ground: metres of the darkest (black) and the brightest (white) grey of assets/islands/home/ground.png, the
 *   finished ground of the island. That picture, spots.js and island.js beside it were made from the plan in here, and
 *   they count: outline, calm, start, lighthouse, wreck, peaks, lakes, volcano, ridges, plateaus, rivers, bridges, trails and
 *   the at of sights and places only matter when they are made anew (tools/island-maps.js --calculate ground).
 * peaks: h height, s how wide. lakes, volcano, plateaus: r radius. ridges: from
 *   1 to 2, w wide.
 * rivers: pts are [x, z, height of the bed] and only stake out the valley; the
 *   river bends in it by meander metres. width: share at the mouth; joins: the river it
 *   feeds; fords: shallow, trails cross there; dry: a gorge without water.
 * bridges: of logs, near [x, z], leading roughly in the direction of the last two numbers.
 * trails: ways kept open through the woods.
 * sights: what counts as discovered; at: a point, or of: something from above; r:
 *   how near; level: even ground. sign: in paper-map.js, or null; tip: which explanation of ui.sights.tips in
 *   lang/ fits; known: its sign is on the map from the beginning; built: what landmarks.js puts there.
 * numbered: the tall rocks and arches that count as sights as well: rock1, rock2 ...; first: only so many of the list.
 * cliff: the great cliff at the sea with a ledge to walk on; half: half its length.
 * arches: natural rock arches one can walk through. x, z: the exact spot on the finished
 *   island, on the ground in the middle of the way through; turn: direction of the span. Others
 *   go to the end, their number is in saved games.
 * crags: shapes of the rock that breaks through the mountain sides (crags.js); wide: metres
 *   along the slope; gentle, steep: slopes (rise per metre) it stands on; crest: also on ridges.
 *   Where they stand is drawn from their order and these numbers.
 * rocks: tall rocks overgrown with vines (vine-rocks.js), in the same way; r: metres from
 *   the middle to the wall, there the ground is measured; room: metres kept free around the
 *   middle; vine: direction in which the vines hang. The first of them count as discoveries (numbered).
 * horizon: the islands far out at sea, in the same way.
 * places: what stands on the island; the spots found are written down in assets/islands/home/spots.js, and count
 *   until they are taken out there. kind: a class in sites/, which says what it can do
 *   and how much ground it needs. site: how the spot is found, the names are in SITES of
 *   terrain-places.js: ledge (along the cliff), shore (in a direction, or from the start),
 *   sight (at a sight), ridge, hillside, mountainFoot (the best one near at, not further
 *   than search), beside (another place), plan (just there), offshore. turn: where it
 *   faces, otherwise chosen. room: a cave of its own, see caves.js; form: which one of a
 *   few; spots: only these stay free, [x, z, radius] around it; goal: old pointers show
 *   the way there; sign, tip: another mark on the map than the others of its kind;
 *   onMap: false for those without one; late: came to the island after games had been
 *   saved, see terrain-places.js. New places go to the end.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.world = {
        "outline": [
            [-172, 0.80], [-158, 0.93], [-146, 1.02], [-131, 0.99], [-117, 0.93], [-106, 0.84],
            [-95, 0.86], [-85, 0.98], [-75, 0.93], [-62, 0.95], [-51, 1.17], [-41, 1.36], [-32, 1.30], [-21, 1.02],
            [-11, 0.83], [3, 0.80], [16, 0.90], [26, 0.86], [36, 0.66], [47, 0.61], [57, 0.74], [66, 0.92],
            [74, 0.93], [90, 0.80], [104, 0.88], [115, 1.00], [126, 1.15], [136, 1.22], [144, 1.36], [152, 1.26], [162, 0.93], [175, 0.77]
        ],
        "ground": { "black": -100, "white": 555.35 },
        "calm": [1.5707963267948966, -2.28, -2.80, 0.80, -1.4815602639760803],
        "start": { "direction": 1.5707963267948966, "inland": 58 },
        "lighthouse": { "direction": -1.4815602639760803, "inland": 42 },
        "wreck": { "direction": -2.28, "share": 0.982 },
        "peaks": [
            { "x": -260, "z": -520, "h": 118, "s": 232 }, { "x": 250, "z": -1080, "h": 40, "s": 230 },
            { "x": 1020, "z": 160, "h": 62, "s": 235 }, { "x": -1080, "z": 280, "h": 54, "s": 260 },
            { "x": 330, "z": -1280, "h": 56, "s": 220 }, { "x": 560, "z": 1010, "h": 34, "s": 225 },
            { "x": -740, "z": 880, "h": 32, "s": 230 }, { "x": -1250, "z": -760, "h": 46, "s": 240 },
            { "x": -820, "z": -760, "h": 70, "s": 245 }, { "x": 300, "z": -760, "h": 54, "s": 230 },
            { "x": -80, "z": -1420, "h": 42, "s": 245 }, { "x": 1180, "z": 520, "h": 48, "s": 235 },
            { "x": -420, "z": 1080, "h": 36, "s": 260 }, { "x": 980, "z": 880, "h": 38, "s": 250 },
            { "x": 1420, "z": -120, "h": 36, "s": 235 }, { "x": -1420, "z": 120, "h": 44, "s": 245 },
            { "x": -1320, "z": -980, "h": 46, "s": 250 }
        ],
        "lakes": [
            { "x": -540, "z": -60, "r": 275, "floor": 8.5, "level": 12.3 },
            { "x": 820, "z": 560, "r": 190, "floor": 17.5, "level": 20.6 }
        ],
        "volcano": { "x": 780, "z": -1060, "r": 560, "h": 150, "crater": 108 },
        "ridges": [
            { "x1": -1320, "z1": -980, "x2": -820, "z2": -760, "h": 24, "w": 300 },
            { "x1": -820, "z1": -760, "x2": -260, "z2": -520, "h": 41, "w": 320 },
            { "x1": -260, "z1": -520, "x2": 300, "z2": -760, "h": 33, "w": 300 },
            { "x1": 300, "z1": -760, "x2": 430, "z2": -900, "h": 25, "w": 270 },
            { "x1": -760, "z1": -1330, "x2": -80, "z2": -1420, "h": 21, "w": 300 },
            { "x1": -1320, "z1": -420, "x2": -1080, "z2": 280, "h": 29, "w": 300 },
            { "x1": 880, "z1": -260, "x2": 1080, "z2": 60, "h": 26, "w": 270 },
            { "x1": 1080, "z1": 60, "x2": 1180, "z2": 520, "h": 22, "w": 280 },
            { "x1": -980, "z1": 760, "x2": -420, "z2": 1080, "h": 21, "w": 340 },
            { "x1": 420, "z1": 1120, "x2": 980, "z2": 880, "h": 21, "w": 340 },
            { "x1": 1240, "z1": -620, "x2": 1420, "z2": -120, "h": 20, "w": 270 },
            { "x1": -1420, "z1": 120, "x2": -1240, "z2": 620, "h": 18, "w": 300 }
        ],
        "plateaus": [
            { "x": -60, "z": 330, "r": 430, "h": 50 },
            { "x": 1320, "z": 1080, "r": 350, "h": 40 },
            { "x": -1080, "z": -1180, "r": 330, "h": 54 }
        ],
        "rivers": [
            { "name": "Bergfluss", "valley": 64, "meander": 58, "width": 0.85, "pts": [[-110, -390, 94], [-260, -330, 80], [-360, -270, 56], [-410, -225, 32], [-448, -188, 10.8]], "fords": [[-360, -270]] },
            { "name": "Vulkanfluss", "valley": 72, "meander": 38, "width": 1, "pts": [[1040, -880, 72], [1150, -830, 40], [1240, -790, 15], [1380, -705, 3.5], [1560, -610, 1.8], [1760, -480, 0.4], [1990, -355, -2]], "fords": [[1560, -610]] },
            { "name": "Südfluss", "valley": 78, "meander": 55, "width": 1, "pts": [[170, 520, 34], [240, 700, 15], [300, 860, 12], [430, 1220, 6], [495, 1450, 0.9], [520, 1560, 0.5], [580, 1900, -1.2]], "fords": [[365, 1040]] },
            { "name": "Westfluss", "valley": 68, "meander": 43, "width": 1, "pts": [[-1060, 90, 52], [-1180, 180, 44], [-1220, 400, 30], [-1240, 620, 16], [-1310, 800, 4.5], [-1380, 980, 3], [-1480, 1330, -0.8], [-1530, 1500, -2]], "fords": [[-1240, 620]] },
            { "name": "Nordfluss", "valley": 62, "meander": 53, "width": 0.9, "pts": [[-400, -1160, 26], [-510, -1440, 20], [-555, -1700, 6], [-580, -1950, -0.5], [-590, -2090, -2.5]], "fords": [[-555, -1700]] },
            { "name": "Seeabfluss", "valley": 74, "meander": 35, "width": 1, "pts": [[-700, 120, 10.6], [-820, 430, 8.8], [-900, 800, 6.2], [-850, 1180, 3.4], [-700, 1560, 0.6], [-560, 1920, -0.8], [-545, 2070, -2.5]], "fords": [[-850, 1180], [-700, 1560]] },
            { "name": "Ostbach", "valley": 52, "meander": 42, "width": 0.7, "pts": [[1060, 290, 76], [985, 440, 52], [960, 470, 32], [925, 515, 19.5]], "fords": [] },
            { "name": "Trockenschlucht", "valley": 88, "meander": 66, "width": 0.9, "dry": true, "pts": [[870, 870, 44], [1040, 1010, 25], [1330, 1240, 14], [1410, 1320, 5]], "fords": [[1040, 1010]] },
            { "name": "Südostbach", "valley": 46, "meander": 32, "width": 0.62, "joins": "Südfluss", "pts": [[610, 700, 24], [500, 800, 18], [300, 860, 12.5]], "fords": [[330, 852]] },
            { "name": "Westbach", "valley": 46, "meander": 36, "width": 0.62, "joins": "Westfluss", "pts": [[-1010, 290, 34], [-1140, 465, 24], [-1240, 620, 16.5]], "fords": [] },
            { "name": "Plateauabfluss", "valley": 48, "meander": 38, "width": 0.65, "joins": "Seeabfluss", "pts": [[-260, 760, 24], [-540, 920, 15], [-850, 1180, 3.9]], "fords": [] },
            { "name": "Vulkanbach", "valley": 44, "meander": 44, "width": 0.6, "joins": "Vulkanfluss", "pts": [[1300, -260, 34], [1400, -430, 20], [1560, -610, 2.3]], "fords": [] }
        ],
        "bridges": [[365, 1040, 360, -130], [-850, 1180, 380, -50], [1560, -610, 130, -200], [-1240, 620, 360, 140]],
        "trails": [
            [[0, 1880], [-30, 1450], [-80, 1050], [-160, 650], [-300, 260], [-258, 90]],
            [[0, 1880], [180, 1500], [330, 1180], [365, 1040], [300, 760], [170, 520]],
            [[-258, 90], [-238, -60], [-190, -190], [-100, -290], [-40, -390], [-90, -480], [-180, -520], [-250, -515]],
            [[365, 1040], [600, 970], [770, 1030], [1200, 870], [1250, 760]],
            [[-850, 1180], [-780, 760], [-690, 360], [-630, 235]]
        ],
        "sights": [
            { "id": "lake", "of": ["lakes", 0], "r": 300, "sign": null, "tip": "lake" },
            { "id": "peak", "of": ["peaks", 0], "r": 210, "sign": "peak", "tip": "rock" },
            { "id": "circle", "at": [1080, -420], "r": 110, "level": true, "sign": "stones", "tip": "circle", "built": "stoneCircle" },
            { "id": "lighthouse", "of": ["lighthouse"], "r": 150, "sign": "light", "tip": "lighthouse" },
            { "id": "giantTree", "at": [-1180, -520], "r": 130, "level": true, "sign": "tree", "tip": "giantTree", "built": "giantTree" },
            { "id": "sunTemple", "at": [1250, 760], "r": 120, "level": true, "sign": "temple", "tip": "temple" },
            { "id": "secondWreck", "of": ["northWestWreck"], "r": 130, "sign": "wreck", "tip": "wreck" },
            { "id": "volcano", "of": ["volcano"], "r": 300, "sign": "volcano", "tip": "volcano", "known": true }
        ],
        "numbered": {
            "rocks": { "id": "rock", "first": 3, "sign": "peak", "tip": "rock" },
            "arches": { "id": "arch", "sign": "arch", "tip": "arch" }
        },
        "cliff": { "direction": -2.80, "half": 130, "ledge": 21, "top": 47, "up": 95, "down": 85 },
        "arches": [
            { "model": "nature/arch-1", "x": -920.74, "z": 1135.93, "turn": 0.1763 },
            { "model": "nature/arch-2", "x": -943.02, "z": -826.67, "turn": -3.0767 },
            { "model": "nature/arch-3", "x": 1047.45, "z": 350.47, "turn": -1.7541 },
            { "model": "nature/arch-4", "x": 393.01, "z": 884.23, "turn": 2.8972 },
            { "model": "nature/arch-5", "x": -1430.57, "z": -815.35, "turn": 1.6176 },
            { "model": "nature/arch-6", "x": -933.10, "z": 351.85, "turn": 0.8783 }
        ],
        "crags": [
            { "model": "nature/crag-low", "wide": 26, "gentle": 0.5, "steep": 0.85 },
            { "model": "nature/crag-roof", "wide": 21, "gentle": 0.5, "steep": 0.95 },
            { "model": "nature/crag-face", "wide": 28, "gentle": 0.8, "steep": 1.3 },
            { "model": "nature/crag-face2", "wide": 20, "gentle": 0.8, "steep": 1.3 },
            { "model": "nature/crag-wall", "wide": 27, "gentle": 1.2, "steep": 9 },
            { "model": "nature/crag-pillars", "wide": 11, "gentle": 0.45, "steep": 1.5, "crest": true },
            { "model": "nature/crag-slabs", "wide": 9, "gentle": 0, "steep": 0.9, "crest": true }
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
            { "kind": "cliffCave", "room": "small", "site": "ledge", "along": -96, "inland": 25, "onMap": false },
            { "kind": "cliffCave", "room": "home", "site": "ledge", "along": -46, "inland": 25, "onMap": false },
            { "kind": "cliffCave", "room": "hall", "site": "ledge", "along": 6, "inland": 25 },
            { "kind": "cliffCave", "room": "small", "site": "ledge", "along": 58, "inland": 25, "onMap": false },
            { "kind": "cliffCave", "room": "store", "site": "ledge", "along": 100, "inland": 25, "onMap": false },
            { "kind": "village", "site": "shore", "direction": 0.80, "inland": 34, "height": 2.3,
                "spots": [[-11, -4, 6.2], [10, -3, 6.5], [-22, 6, 6], [23, -1, 6.1], [1, -16, 7.2], [-31, -7, 5.9], [33, 11, 6.1], [13.2, 52.5, 6.3],
                    [0, 0, 7.5], [0, 14, 9], [2, 24, 8], [-15, 21, 7], [16, 20, 8], [-30, 28, 7], [34, 26, 5]] },
            { "kind": "ship", "site": "shore", "direction": -2.99, "inland": -58, "height": -5.2 },
            { "kind": "temple", "site": "sight", "sight": "sunTemple", "goal": true },
            { "kind": "fortress", "site": "ridge", "at": [-520, -640], "search": 170 },
            { "kind": "mine", "site": "hillside", "at": [-930, 800], "search": 190 },
            { "kind": "cave", "room": "crack", "site": "hillside", "at": [-330, 1130], "search": 190 },
            { "kind": "cave", "room": "tomb", "site": "hillside", "at": [-1000, -660], "search": 190, "sign": "grave", "tip": "grave" },
            { "kind": "cave", "room": "pool", "site": "hillside", "at": [480, -640], "search": 190, "sign": null, "tip": "caveLake" },
            { "kind": "colliery", "site": "mountainFoot", "at": [-642.4, 506.2], "search": 8, "late": true },
            { "kind": "settlement", "site": "beside", "place": "colliery", "late": true },
            { "kind": "firetemple", "site": "mountainFoot", "at": [520, -1002.4], "search": 8, "late": true, "goal": true },
            { "kind": "firesite", "site": "beside", "place": "firetemple", "late": true },
            { "kind": "relic", "form": "head", "site": "plan", "at": [684, 897], "late": true },
            { "kind": "relic", "form": "altar", "site": "plan", "at": [-22, 803], "late": true },
            { "kind": "relic", "form": "pointer", "site": "plan", "at": [241, 1502], "late": true },
            { "kind": "relic", "form": "pillars", "site": "plan", "at": [-573, 316], "late": true },
            { "kind": "relic", "form": "fallen", "site": "plan", "at": [-285, -998], "late": true },
            { "kind": "relic", "form": "gate", "site": "plan", "at": [401, -198], "late": true },
            { "kind": "relic", "form": "guardian", "site": "plan", "at": [573, 2], "late": true },
            { "kind": "relic", "form": "stelae", "site": "plan", "at": [-98, -92], "late": true },
            { "kind": "relic", "form": "snake", "site": "plan", "at": [396, 578], "late": true },
            { "kind": "relic", "form": "house", "site": "plan", "at": [300, 217], "late": true },
            { "kind": "relic", "form": "head", "site": "plan", "at": [-493, -1221], "late": true },
            { "kind": "relic", "form": "altar", "site": "plan", "at": [552, 1133], "late": true },
            { "kind": "relic", "form": "pointer", "site": "plan", "at": [1790, 457], "late": true },
            { "kind": "relic", "form": "pillars", "site": "plan", "at": [-78, 1392], "late": true },
            { "kind": "relic", "form": "fallen", "site": "plan", "at": [141, 397], "late": true },
            { "kind": "relic", "form": "gate", "site": "plan", "at": [-1136, -1206], "late": true },
            { "kind": "relic", "form": "guardian", "site": "plan", "at": [-898, -967], "late": true },
            { "kind": "relic", "form": "house", "site": "plan", "at": [339, -431], "late": true },
            { "kind": "relic", "form": "stelae", "site": "plan", "at": [-900, 1231], "late": true },
            { "kind": "relic", "form": "snake", "site": "plan", "at": [-219, 225], "late": true },
            { "kind": "relic", "form": "head", "site": "plan", "at": [1095, 453], "late": true },
            { "kind": "relic", "form": "altar", "site": "plan", "at": [584, 382], "late": true },
            { "kind": "relic", "form": "pointer", "site": "plan", "at": [-313, 505], "late": true },
            { "kind": "relic", "form": "guardian", "site": "plan", "at": [-449, 1102], "late": true },
            { "kind": "relic", "form": "fallen", "site": "plan", "at": [-538, 566], "late": true },
            { "kind": "relic", "form": "pillars", "site": "plan", "at": [350, -1224], "late": true },
            { "kind": "relic", "form": "stelae", "site": "plan", "at": [-758, 439], "late": true },
            { "kind": "relic", "form": "house", "site": "plan", "at": [-954, 522], "late": true },
            { "kind": "relic", "form": "snake", "site": "plan", "at": [-1328, 1054], "late": true },
            { "kind": "relic", "form": "gate", "site": "plan", "at": [1632, 675], "late": true },
            { "kind": "relic", "form": "head", "site": "plan", "at": [129, -342], "late": true },
            { "kind": "relic", "form": "stelae", "site": "plan", "at": [-352, 754], "late": true },
            { "kind": "relic", "form": "pointer", "site": "plan", "at": [601, -470], "late": true },
            { "kind": "relic", "form": "pillars", "site": "plan", "at": [-1631, 490], "late": true },
            { "kind": "capsized", "site": "offshore", "aside": 0.17, "out": 330, "away": 45, "yaw": -0.42, "late": true },
            { "kind": "flotsam", "form": "camp", "site": "shore", "from": "start", "along": -140, "inland": 0, "height": 1, "late": true,
                "spots": [[-25, -31, 6], [-8, -16, 7], [3, -24, 4.5], [14, -20, 8], [27, -25, 5], [-17, -21, 4], [-13.5, -24, 3], [33, -20, 2]] },
            { "kind": "flotsam", "form": "few", "site": "shore", "from": "start", "along": -46, "inland": 0, "height": 1, "late": true, "spots": [[0, -19, 4.5]], "onMap": false },
            { "kind": "flotsam", "form": "few", "site": "shore", "from": "start", "along": 70, "inland": 0, "height": 1, "late": true, "spots": [[0, -19, 4.5]], "onMap": false },
            { "kind": "balloon", "site": "plan", "at": [-29, 1007], "turn": 3.5, "late": true, "spots": [[0, 0, 7], [0, 7, 5.5], [0, 15, 5], [0, 22, 4]] }
        ]
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
