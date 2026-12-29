/**
 * Insel Adventure - data: the kinds of trees, what they look like and where they grow.
 *
 * One entry is one form; several with the same id are one kind that is not always the same.
 * Trunks, crowns and leaves they are put together from are in assets/models/nature, fruit in
 * assets/models/food, names in lang/ under treeSpecies (name, if it is not the id).
 *
 * likes: how often the form is chosen at a place, against the others there. Each number
 *   counts as much as the place has of that, 0 to 1; always counts everywhere, "warm bank"
 *   only where it is both. shuns: 1 never grows there, 0.5 half as often. onDry: on dry
 *   ground this number and nothing else.
 *     dry (0 or 1), wet       the ground          fresh   within some 170 m of a river or lake
 *     high                    alpine zone         bank    1 at the edge of the water
 *     upland                  the hills below     warm    the south of the island
 *     steep                   thin stony soil     bloom, grove   groves in flower, of birches
 *   Fruit trees only know dry, wet and high.
 *
 * leafy, pine: all lengths are fractions of the height of the tree. The first of each is the
 * plain one all others are measured against. A form describes the trunk, the main crown over
 * its end and side crowns carried by branches:
 *   trunkFrac, trunkWidth  height and thickness of the trunk
 *   mainRad, squash        radius of the main crown, height over width
 *   tilt, spin             how the crown leans and is turned, radians
 *   sides                  [angle, distance, radius, up from the main crown, share up the
 *                          trunk where its branch begins] per side crown
 *   bark, leaf             colour factors over the textures (one is picked)
 *   bare                   branches without leaves
 *   sink                   how far the main crown sits over the trunk end
 *   crown                  part its leaves are made of, if not the plain one
 *   size                   height against other trees of its age, at most 1
 *   ageless                the name says nothing about the age
 *   tiers                  conifer: { from, height, rad } of the needle crown
 *
 * fruit: compared with the apple tree (all 1):
 *   trunk, width    height and thickness of the trunk
 *   crown, squash   radius of the main crown, its height over its width
 *   spread, side    reach and radius of the side crowns
 *   stems           grows from the ground with that many further stems
 *   leaf, bark      colour factors over the textures (one leaf is picked)
 *   count           bunches on a full-grown tree
 *   drop            length of the stem: the fruit hangs that far below its twig
 *   colours         tints over the vertex colours, one is picked
 * Fruit is about one and a half times its real size, so that a tree shows from a few steps
 * away what it bears.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.trees = {
        leafy: [
            /* The first form is the plain one all others are measured against.
               Oak: the common tree of the lowland, broad and dark. */
            { id: "oak", trunkFrac: 0.58, trunkWidth: 0.190, mainRad: 0.340, squash: 0.82, tilt: 0.30, spin: 0.4, leaf: [[0.80, 0.88, 0.64], [0.88, 0.94, 0.66]], likes: { always: 0.55 }, shuns: { bank: 1, dry: 0.5, upland: 0.5 },
                sides: [[0.6, 0.265, 0.215, 0.010, 0.72], [2.8, 0.240, 0.190, 0.045, 0.80], [4.9, 0.285, 0.205, -0.015, 0.65]] },
            { id: "oak", trunkFrac: 0.50, trunkWidth: 0.225, mainRad: 0.355, squash: 0.80, tilt: 0.55, spin: 4.0, leaf: [[0.74, 0.84, 0.60], [0.84, 0.90, 0.64]], likes: { always: 0.55 }, shuns: { bank: 1, dry: 0.5, upland: 0.5 },
                sides: [[0.1, 0.315, 0.225, -0.030, 0.60], [2.2, 0.270, 0.200, 0.045, 0.82], [3.9, 0.300, 0.215, 0.005, 0.70], [5.6, 0.250, 0.185, 0.060, 0.86]] },
            /* Northern red oak in its autumn colours, on poor, rather dry soil. */
            { id: "redoak", name: "redOak", trunkFrac: 0.46, trunkWidth: 0.180, mainRad: 0.325, squash: 1.02, tilt: 0.25, spin: 2.6, bark: [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]],
                leaf: [[2.10, 0.80, 0.45], [2.30, 1.00, 0.40], [1.75, 0.62, 0.42]],
                likes: { always: 0.16 }, shuns: { wet: 0.8, bank: 1 },
                sides: [[1.1, 0.240, 0.215, -0.120, 0.62], [3.2, 0.225, 0.210, -0.060, 0.76], [5.2, 0.250, 0.215, -0.140, 0.55]] },
            /* Beech: smooth silver trunk, dense dome. Hills with moist but never wet soil. */
            { id: "beech", trunkFrac: 0.40, trunkWidth: 0.165, mainRad: 0.345, squash: 1.12, tilt: 0.12, spin: 5.0, bark: [[1.05, 1.08, 1.10], [0.92, 0.95, 0.97]], leaf: [[0.86, 1.02, 0.70], [0.94, 1.06, 0.72]],
                likes: { always: 0.30, upland: 1.2 }, shuns: { dry: 1, wet: 0.45, bank: 1 },
                sides: [[0.3, 0.215, 0.225, -0.150, 0.62], [2.4, 0.210, 0.220, -0.110, 0.74], [4.5, 0.220, 0.220, -0.170, 0.55]] },
            /* Hornbeam: smaller and slimmer, below the oaks of the lowland. */
            { id: "hornbeam", size: 0.85, trunkFrac: 0.36, trunkWidth: 0.145, mainRad: 0.250, squash: 1.45, tilt: 0.14, spin: 1.9, bark: [[1.05, 1.08, 1.10], [0.92, 0.95, 0.97]], leaf: [[0.90, 1.04, 0.70], [0.98, 1.08, 0.74]],
                likes: { always: 0.45 }, shuns: { dry: 0.6, upland: 0.7, bank: 1 },
                sides: [[0.9, 0.150, 0.180, -0.150, 0.66], [3.0, 0.140, 0.175, -0.090, 0.80], [5.1, 0.155, 0.180, -0.180, 0.56]] },
            /* Lime: tall heart-shaped crown on deep, fresh soil. */
            { id: "linden", trunkFrac: 0.38, trunkWidth: 0.180, mainRad: 0.300, squash: 1.32, tilt: 0.10, spin: 3.3, bark: [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]], leaf: [[1.04, 1.12, 0.70], [0.96, 1.08, 0.68]],
                likes: { always: 0.42 }, shuns: { dry: 0.85, steep: 0.6, bank: 1 },
                sides: [[0.7, 0.215, 0.215, -0.190, 0.62], [2.7, 0.205, 0.210, -0.150, 0.74], [4.8, 0.220, 0.215, -0.215, 0.54]] },
            /* Sycamore maple: gorges and hillsides. */
            { id: "maple", trunkFrac: 0.44, trunkWidth: 0.175, mainRad: 0.340, squash: 1.02, tilt: 0.22, spin: 0.9, leaf: [[1.10, 1.14, 0.62], [1.02, 1.08, 0.66]],
                likes: { always: 0.25, upland: 0.65 }, shuns: { dry: 1, bank: 1 },
                sides: [[1.3, 0.250, 0.210, -0.090, 0.66], [3.4, 0.245, 0.215, -0.130, 0.58], [5.5, 0.240, 0.205, -0.040, 0.78]] },
            /* Field maple: low, branching close to the ground; dry warm places. */
            { id: "fieldmaple", name: "fieldMaple", size: 0.72, trunkFrac: 0.40, trunkWidth: 0.170, mainRad: 0.330, squash: 1.00, tilt: 0.30, spin: 4.4, leaf: [[0.98, 1.02, 0.60], [0.88, 0.98, 0.60]],
                likes: { always: 0.14, dry: 0.75, warm: 0.15 }, shuns: { upland: 0.8, bank: 1 },
                sides: [[0.4, 0.250, 0.235, -0.110, 0.45], [1.9, 0.235, 0.225, -0.080, 0.52], [3.6, 0.255, 0.230, -0.120, 0.42], [5.2, 0.230, 0.220, -0.060, 0.60]] },
            /* Ash and elm: the trees of the floodplain, a little back from the water. */
            { id: "ash", trunkFrac: 0.50, trunkWidth: 0.150, mainRad: 0.260, squash: 1.26, tilt: 0.16, spin: 2.9, bark: [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]], leaf: [[0.98, 1.10, 0.80], [0.90, 1.04, 0.78]],
                likes: { always: 0.10, fresh: 0.85, wet: 0.15 }, shuns: { dry: 1 },
                sides: [[0.8, 0.185, 0.175, -0.130, 0.68], [2.9, 0.200, 0.175, -0.210, 0.56], [5.0, 0.170, 0.170, -0.060, 0.82]] },
            { id: "elm", trunkFrac: 0.44, trunkWidth: 0.180, mainRad: 0.325, squash: 1.06, tilt: 0.20, spin: 5.6, leaf: [[0.72, 0.90, 0.66], [0.80, 0.96, 0.70]],
                likes: { always: 0.08, fresh: 0.70 }, shuns: { dry: 1 },
                sides: [[0.2, 0.215, 0.205, -0.190, 0.56], [2.1, 0.255, 0.220, -0.030, 0.80], [4.3, 0.235, 0.210, -0.130, 0.64]] },
            /* Plane: broad with pale flaking bark, on warm river banks. */
            { id: "plane", name: "planeTree", trunkFrac: 0.47, trunkWidth: 0.215, mainRad: 0.360, squash: 0.96, tilt: 0.26, spin: 1.4, bark: [[1.25, 1.22, 1.12], [1.12, 1.10, 1.02]], leaf: [[1.06, 1.10, 0.74], [1.00, 1.06, 0.72]],
                likes: { "warm bank": 1.3, "warm fresh": 0.25 },
                sides: [[0.9, 0.290, 0.225, -0.030, 0.64], [3.0, 0.270, 0.215, 0.010, 0.74], [5.0, 0.300, 0.220, -0.050, 0.60]] },
            /* Black locust: loose light crown; settles on dry, poor and stony soil. */
            { id: "robinia", name: "blackLocust", size: 0.88, trunkFrac: 0.58, trunkWidth: 0.150, mainRad: 0.255, squash: 1.05, tilt: 0.40, spin: 3.7, bark: [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]], leaf: [[1.22, 1.20, 0.72], [1.12, 1.16, 0.70]],
                likes: { always: 0.05, dry: 1.3, steep: 0.25 }, shuns: { wet: 0.8, upland: 0.5 },
                sides: [[0.5, 0.225, 0.165, -0.060, 0.70], [2.0, 0.205, 0.160, 0.050, 0.86], [3.7, 0.235, 0.170, -0.120, 0.60], [5.3, 0.210, 0.155, -0.010, 0.78]] },
            /* White willow: silvery and leaning, right at the water. */
            { id: "whitewillow", name: "whiteWillow", size: 0.85, trunkFrac: 0.44, trunkWidth: 0.205, mainRad: 0.330, squash: 0.88, tilt: 0.35, spin: 2.3, bark: [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]], leaf: [[1.70, 1.30, 2.70], [1.50, 1.24, 2.30]],
                likes: { bank: 1.5 }, shuns: { high: 1 },
                sides: [[0.7, 0.270, 0.230, -0.090, 0.58], [2.6, 0.260, 0.215, -0.030, 0.70], [4.7, 0.285, 0.225, -0.110, 0.52]] },
            /* Rowan: small, often on stony slopes where little else grows. */
            { id: "rowan", size: 0.62, trunkFrac: 0.52, trunkWidth: 0.115, mainRad: 0.270, squash: 1.05, tilt: 0.24, spin: 4.9, bark: [[1.05, 1.08, 1.10], [0.92, 0.95, 0.97]], leaf: [[0.92, 1.04, 0.72], [1.00, 1.06, 0.70]],
                likes: { always: 0.05, upland: 0.55, steep: 0.60 }, shuns: { bank: 1 },
                sides: [[1.0, 0.190, 0.185, -0.070, 0.60], [3.1, 0.200, 0.180, -0.020, 0.74], [5.2, 0.180, 0.175, -0.110, 0.52]] },
            /* Flat roof of leaves on a bare trunk, at home on dry ground. */
            { id: "umbrella", name: "umbrellaTree", trunkFrac: 0.78, trunkWidth: 0.150, mainRad: 0.330, squash: 0.34, tilt: 0.10, spin: 1.2,
                likes: { always: 0.04, warm: 0.15, dry: 2.4 },
                sides: [[0.4, 0.330, 0.235, -0.030, 0.74], [1.9, 0.300, 0.215, 0.018, 0.84], [3.5, 0.345, 0.225, -0.045, 0.68], [5.0, 0.310, 0.205, 0.005, 0.80]] },
            /* Poplar: slim and tall with pale bark, in the floodplain. */
            { id: "poplar", leaf: [[0.90, 1.02, 0.70], [0.98, 1.06, 0.74]], trunkFrac: 0.34, trunkWidth: 0.115, mainRad: 0.150, squash: 2.45, tilt: 0.06, spin: 0.9, bark: [[1.25, 1.22, 1.12], [1.12, 1.10, 1.02]],
                likes: { always: 0.04, fresh: 0.30, bank: 1.0 }, shuns: { high: 1 },
                sides: [[1.0, 0.050, 0.125, -0.170, 0.60], [4.0, 0.060, 0.120, -0.090, 0.75], [2.6, 0.045, 0.110, 0.060, 0.90]] },
            /* Jungle tree with its leaves in storeys. */
            { id: "storeys", name: "tieredTree", trunkFrac: 0.80, trunkWidth: 0.165, mainRad: 0.245, squash: 0.55, tilt: 0.16, spin: 3.0, leaf: [[0.74, 0.92, 0.66], [0.82, 1.0, 0.70]],
                likes: { always: 0.04, wet: 0.35 },
                sides: [[0.8, 0.235, 0.190, -0.130, 0.72], [3.4, 0.250, 0.200, -0.230, 0.58], [5.3, 0.215, 0.170, -0.340, 0.46], [2.1, 0.195, 0.150, -0.050, 0.84], [4.4, 0.200, 0.150, -0.420, 0.36]] },
            /* In flower; stands in groves and shines from afar. */
            { id: "blossom", name: "blossomTree", trunkFrac: 0.50, trunkWidth: 0.180, mainRad: 0.330, squash: 0.72, tilt: 0.35, spin: 5.1, bark: [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]],
                /* Strong factors: they have to turn the green of the leaves. */
                leaf: [[4.0, 0.95, 12], [3.4, 0.42, 2.0], [3.0, 1.55, 1.4], [2.1, 0.75, 12]],
                likes: { always: 0.03, bloom: 1.7 },
                sides: [[0.9, 0.290, 0.220, -0.030, 0.66], [2.9, 0.270, 0.205, 0.020, 0.78], [4.8, 0.300, 0.215, -0.015, 0.70]] },
            /* Birch: slender white trunk with black marks (its own bark
               texture), a light airy crown. Grows in groves on moist forest
               edges and near rivers and lakes; rare on dry or high ground. */
            { id: "birch", trunkFrac: 0.78, trunkWidth: 0.100, mainRad: 0.165, squash: 1.35, sink: 0.30, tilt: 0.06, spin: 1.6,
                leaf: [[1.06, 1.06, 0.92], [0.96, 1.02, 0.86]],
                likes: { always: 0.02, "wet wet": 0.85, "grove wet": 1.7 }, shuns: { high: 0.75 }, onDry: 0.02,
                sides: [[0.7, 0.095, 0.127, -0.060, 0.72], [2.9, 0.116, 0.133, -0.140, 0.60], [5.1, 0.082, 0.121, 0.010, 0.82], [1.8, 0.125, 0.121, -0.200, 0.53], [4.0, 0.120, 0.121, -0.235, 0.48]] },
            { id: "birch", trunkFrac: 0.74, trunkWidth: 0.090, mainRad: 0.148, squash: 1.5, sink: 0.32, tilt: -0.08, spin: 3.8,
                leaf: [[0.98, 1.02, 0.88], [1.10, 1.06, 0.90]],
                likes: { always: 0.015, "wet wet": 0.60, "grove wet": 1.2 }, shuns: { high: 0.75 }, onDry: 0.015,
                sides: [[1.4, 0.082, 0.114, -0.050, 0.75], [4.2, 0.103, 0.121, -0.130, 0.62], [2.8, 0.107, 0.108, -0.190, 0.53], [5.7, 0.099, 0.102, -0.225, 0.48]] },
            /* Weeping willow: short thick trunk, a dome with curtains of thin twigs
               that hang almost to the ground. Only on the banks of fresh water. */
            { id: "willow", name: "weepingWillow", crown: "canopyWillow", trunkFrac: 0.52, trunkWidth: 0.200, mainRad: 0.330, squash: 0.92, sink: 0.30, tilt: 0.05, spin: 0.7, bark: [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]],
                leaf: [[1.00, 1.00, 0.82], [0.92, 1.00, 0.80], [1.08, 1.04, 0.78]],
                likes: { bank: 2.4 }, shuns: { high: 1 },
                sides: [[0.5, 0.235, 0.215, -0.045, 0.72], [2.5, 0.215, 0.235, -0.020, 0.80], [4.4, 0.250, 0.205, -0.060, 0.66]] },
            /* Dead, its bark gone grey. */
            { id: "bare", name: "deadTree", trunkFrac: 0.86, trunkWidth: 0.135, mainRad: 0.200, squash: 0.5, tilt: 0, spin: 0, bark: [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]], bare: true, ageless: true,
                likes: { always: 0.10, dry: 0.25 },
                sides: [[0.5, 0.190, 0.10, -0.060, 0.62], [2.4, 0.150, 0.10, 0.010, 0.78], [3.9, 0.210, 0.10, -0.180, 0.50], [5.5, 0.110, 0.10, 0.050, 0.88]] }
        ],
        pine: [
            /* Spruce, the plain conifer: cool, moist slopes. */
            { id: "spruce", trunkFrac: 0.31, trunkWidth: 0.145, tiers: { from: 0.186, height: 0.75, rad: 0.235 }, likes: { always: 0.7 }, shuns: { dry: 0.8, high: 0.5 } },
            { id: "spruce", trunkFrac: 0.28, trunkWidth: 0.155, tiers: { from: 0.150, height: 0.80, rad: 0.250 }, likes: { always: 0.7 }, shuns: { dry: 0.8, high: 0.5 } },
            /* Fir: slimmer, blue-green, pale bark; wants more moisture than the spruce. */
            { id: "fir", trunkFrac: 0.35, trunkWidth: 0.135, tiers: { from: 0.200, height: 0.76, rad: 0.195 }, bark: [[1.05, 1.08, 1.10], [0.92, 0.95, 0.97]], leaf: [[0.62, 0.80, 0.84], [0.70, 0.86, 0.86]],
                likes: { always: 0.30, wet: 1.0 }, shuns: { dry: 1, high: 0.8 } },
            /* Larch: light green and airy, up to the tree line. */
            { id: "larch", trunkFrac: 0.38, trunkWidth: 0.130, tiers: { from: 0.220, height: 0.75, rad: 0.185 }, bark: [[1.45, 0.92, 0.62], [1.30, 0.86, 0.62]], leaf: [[1.55, 1.42, 0.72], [1.40, 1.34, 0.70]],
                likes: { always: 0.12, upland: 0.25, high: 1.3 } },
            /* Spire of the high slopes, needles almost to the ground. */
            { id: "spire", name: "spireSpruce", trunkFrac: 0.20, trunkWidth: 0.120, tiers: { from: 0.060, height: 0.94, rad: 0.150 }, leaf: [[0.62, 0.74, 0.58], [0.70, 0.82, 0.62]],
                likes: { always: 0.15, high: 1.1 } },
            /* Scots pine: red bark, bare below; dry and poor soil. */
            { id: "scots", name: "scotsPine", trunkFrac: 0.76, trunkWidth: 0.115, mainRad: 0.200, squash: 0.62, tilt: 0.18, spin: 3.1, bark: [[1.45, 0.92, 0.62], [1.30, 0.86, 0.62]], leaf: [[0.66, 0.82, 0.74], [0.74, 0.88, 0.76]],
                likes: { always: 0.70, dry: 1.3, wet: -0.45 }, shuns: { high: 0.7 },
                sides: [[0.6, 0.185, 0.150, -0.070, 0.78], [2.7, 0.200, 0.160, -0.150, 0.68], [4.6, 0.165, 0.140, -0.010, 0.86], [5.7, 0.190, 0.125, -0.250, 0.58]] },
            /* Mountain pine: low and crooked, on bare high rock. */
            { id: "mountainpine", name: "mountainPine", size: 0.50, trunkFrac: 0.58, trunkWidth: 0.190, mainRad: 0.235, squash: 0.50, tilt: 0.22, spin: 1.1, leaf: [[0.62, 0.74, 0.58], [0.70, 0.82, 0.62]],
                likes: { always: 0.04, high: 0.7, steep: 0.3, "steep high": 0.8 },
                sides: [[0.4, 0.290, 0.190, -0.150, 0.62], [2.6, 0.230, 0.170, -0.040, 0.84], [4.4, 0.320, 0.180, -0.240, 0.46]] },
            /* Umbrella pine: a dark flat crown. */
            { id: "stonepine", name: "stonePine", trunkFrac: 0.80, trunkWidth: 0.130, mainRad: 0.300, squash: 0.36, tilt: 0.08, spin: 2.2, leaf: [[0.62, 0.74, 0.58], [0.70, 0.82, 0.62]],
                likes: { always: 0.12, warm: 0.5, dry: 0.3 }, shuns: { high: 1 },
                sides: [[0.2, 0.250, 0.205, -0.020, 0.78], [2.3, 0.270, 0.215, -0.035, 0.70], [4.3, 0.240, 0.195, 0.015, 0.84]] }
        ],
        fruit: {
            /* Apples are counted one by one: 10 to 20 a tree (apple-trees.js),
               13 to 19 on a wild tree and 16 on a planted one. */
            apple: {
                trunk: 1, width: 1, crown: 1, squash: 0.72, spread: 1, side: 1, leaf: [[1, 1, 1]], bark: [1, 1, 1],
                count: 16, drop: 0.088, colours: ["#d92323", "#c21818", "#e03428", "#d8642c", "#b8121e"],
                likes: { always: 1.3, dry: -0.8 }
            },
            /* Slim and pointed. */
            pear: {
                trunk: 1.15, width: 0.85, crown: 0.74, squash: 1.30, spread: 0.62, side: 0.80, leaf: [[0.86, 0.96, 0.72], [0.94, 1.02, 0.76]], bark: [0.82, 0.78, 0.74],
                count: 58, drop: 0.118, colours: ["#c9c23a", "#b4bd3c", "#d6b03e", "#c99a3a"],
                likes: { always: 0.9, dry: -0.6 }
            },
            /* Small and dense. */
            plum: {
                trunk: 0.90, width: 0.72, crown: 0.80, squash: 0.86, spread: 0.80, side: 0.84, leaf: [[0.72, 0.82, 0.66], [0.80, 0.90, 0.70]], bark: [0.66, 0.60, 0.58],
                count: 90, drop: 0.074, colours: ["#4a2a6e", "#3a2560", "#5a2c62", "#6a3a7c"],
                likes: { always: 0.8, wet: 0.3, dry: -0.6 }
            },
            /* Tall and round, reddish bark. */
            cherry: {
                trunk: 1.28, width: 0.95, crown: 1.02, squash: 0.92, spread: 0.95, side: 1, leaf: [[0.88, 1, 0.78], [0.96, 1.04, 0.80]], bark: [0.86, 0.62, 0.58],
                count: 110, drop: 0, colours: ["#ffffff", "#f0c8c8", "#d8a0a8"],
                likes: { always: 0.8, high: 0.4, dry: -0.6 }
            },
            /* A dark ball on a short trunk; likes it warm. */
            orange: {
                trunk: 0.72, width: 0.72, crown: 0.86, squash: 0.94, spread: 0.58, side: 0.82, leaf: [[0.50, 0.70, 0.46], [0.58, 0.78, 0.48]], bark: [0.90, 0.84, 0.74],
                count: 64, drop: 0.078, colours: ["#f08a1c", "#e87a14", "#f29a2c", "#d8942c"],
                likes: { always: 0.35, dry: 1.5 }, shuns: { high: 1 }
            },
            /* Broad and airy with pale bark. */
            walnut: {
                trunk: 1.32, width: 1.30, crown: 1.24, squash: 0.78, spread: 1.32, side: 1.24, leaf: [[1.02, 1.06, 0.74], [0.94, 1, 0.70]], bark: [1.12, 1.10, 1.04],
                count: 80, drop: 0.054, colours: ["#ffffff", "#e8f0d0", "#dcd8b8"],
                likes: { always: 0.55, wet: 0.4, dry: -0.4 }
            },
            /* Mighty and high-domed. */
            chestnut: {
                trunk: 1.36, width: 1.42, crown: 1.20, squash: 0.98, spread: 1.12, side: 1.20, leaf: [[0.80, 0.94, 0.64], [0.88, 1, 0.66]], bark: [0.84, 0.78, 0.70],
                count: 72, drop: 0.058, colours: ["#ffffff", "#f0ead0", "#e4d8a8"],
                likes: { always: 0.45, high: 0.6, dry: -0.35 }
            },
            /* A tall bush of many thin stems. */
            hazelnut: {
                trunk: 0.55, width: 0.45, crown: 0.72, squash: 0.98, spread: 0.92, side: 0.86, stems: 6, leaf: [[0.94, 1.02, 0.80], [0.86, 0.96, 0.72]], bark: [0.94, 0.84, 0.72],
                count: 76, drop: 0.035, colours: ["#ffffff", "#ece4c8", "#d8c8a0"],
                likes: { always: 0.6, wet: 0.5, dry: -0.4 }
            }
        }
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
