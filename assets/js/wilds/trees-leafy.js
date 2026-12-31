/** Insel Adventure - the broadleaf trees of the forest. The order counts: it decides with the same random
   numbers which kind stands where. A new one gets its place from the others, so the forest changes a little. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Wilds) {
        require("../wild.js");
    }
    if (typeof require === "function") {
        require("../abilities/trees.js");
    }
    const { Wild, Wilds } = InselAdventure;
    const { Broadleaf, WholeTree, OnSavanna, Peels, Timber } = InselAdventure.WildAbilities;

    const LEAVES = ["nature/tree-trunk", "nature/tree-limb", "nature/tree-crown", "nature/tree-crown-big"], WOOD = { hits: 6, wood: 10 };
    const GREY = [[0.80, 0.78, 0.75], [0.95, 0.92, 0.88]], SILVER = [[1.05, 1.08, 1.10], [0.92, 0.95, 0.97]];   // bark

    /* The first form of the first kind is the plain tree all others are measured against.
       Oak: the common tree of the lowland, broad and dark. */
    Wilds.add(class Oak extends Wild {
        static id = "oak";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.58, trunkWidth: 0.190, mainRad: 0.340, squash: 0.82, tilt: 0.30, spin: 0.4, leaf: [[0.80, 0.88, 0.64], [0.88, 0.94, 0.66]], likes: { always: 0.55 }, shuns: { bank: 1, dry: 0.5, upland: 0.5 },
                    sides: [[0.6, 0.265, 0.215, 0.010, 0.72], [2.8, 0.240, 0.190, 0.045, 0.80], [4.9, 0.285, 0.205, -0.015, 0.65]] },
                { trunkFrac: 0.50, trunkWidth: 0.225, mainRad: 0.355, squash: 0.80, tilt: 0.55, spin: 4.0, leaf: [[0.74, 0.84, 0.60], [0.84, 0.90, 0.64]], likes: { always: 0.55 }, shuns: { bank: 1, dry: 0.5, upland: 0.5 },
                    sides: [[0.1, 0.315, 0.225, -0.030, 0.60], [2.2, 0.270, 0.200, 0.045, 0.82], [3.9, 0.300, 0.215, 0.005, 0.70], [5.6, 0.250, 0.185, 0.060, 0.86]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Northern red oak in its autumn colours, on poor, rather dry soil. */
    Wilds.add(class Redoak extends Wild {
        static id = "redoak";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.46, trunkWidth: 0.180, mainRad: 0.325, squash: 1.02, tilt: 0.25, spin: 2.6, bark: GREY,
                    leaf: [[2.10, 0.80, 0.45], [2.30, 1.00, 0.40], [1.75, 0.62, 0.42]],
                    likes: { always: 0.16 }, shuns: { wet: 0.8, bank: 1 },
                    sides: [[1.1, 0.240, 0.215, -0.120, 0.62], [3.2, 0.225, 0.210, -0.060, 0.76], [5.2, 0.250, 0.215, -0.140, 0.55]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Beech: smooth silver trunk, dense dome. Hills with moist but never wet soil. */
    Wilds.add(class Beech extends Wild {
        static id = "beech";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.40, trunkWidth: 0.165, mainRad: 0.345, squash: 1.12, tilt: 0.12, spin: 5.0, bark: SILVER, leaf: [[0.86, 1.02, 0.70], [0.94, 1.06, 0.72]],
                    likes: { always: 0.30, upland: 1.2 }, shuns: { dry: 1, wet: 0.45, bank: 1 },
                    sides: [[0.3, 0.215, 0.225, -0.150, 0.62], [2.4, 0.210, 0.220, -0.110, 0.74], [4.5, 0.220, 0.220, -0.170, 0.55]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Hornbeam: smaller and slimmer, below the oaks of the lowland. */
    Wilds.add(class Hornbeam extends Wild {
        static id = "hornbeam";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { size: 0.85, trunkFrac: 0.36, trunkWidth: 0.145, mainRad: 0.250, squash: 1.45, tilt: 0.14, spin: 1.9, bark: SILVER, leaf: [[0.90, 1.04, 0.70], [0.98, 1.08, 0.74]],
                    likes: { always: 0.45 }, shuns: { dry: 0.6, upland: 0.7, bank: 1 },
                    sides: [[0.9, 0.150, 0.180, -0.150, 0.66], [3.0, 0.140, 0.175, -0.090, 0.80], [5.1, 0.155, 0.180, -0.180, 0.56]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Lime: tall heart-shaped crown on deep, fresh soil. */
    Wilds.add(class Linden extends Wild {
        static id = "linden";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.38, trunkWidth: 0.180, mainRad: 0.300, squash: 1.32, tilt: 0.10, spin: 3.3, bark: GREY, leaf: [[1.04, 1.12, 0.70], [0.96, 1.08, 0.68]],
                    likes: { always: 0.42 }, shuns: { dry: 0.85, steep: 0.6, bank: 1 },
                    sides: [[0.7, 0.215, 0.215, -0.190, 0.62], [2.7, 0.205, 0.210, -0.150, 0.74], [4.8, 0.220, 0.215, -0.215, 0.54]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Sycamore maple: gorges and hillsides. */
    Wilds.add(class Maple extends Wild {
        static id = "maple";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.44, trunkWidth: 0.175, mainRad: 0.340, squash: 1.02, tilt: 0.22, spin: 0.9, leaf: [[1.10, 1.14, 0.62], [1.02, 1.08, 0.66]],
                    likes: { always: 0.25, upland: 0.65 }, shuns: { dry: 1, bank: 1 },
                    sides: [[1.3, 0.250, 0.210, -0.090, 0.66], [3.4, 0.245, 0.215, -0.130, 0.58], [5.5, 0.240, 0.205, -0.040, 0.78]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Field maple: low, branching close to the ground; dry warm places. */
    Wilds.add(class Fieldmaple extends Wild {
        static id = "fieldmaple";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { size: 0.72, trunkFrac: 0.40, trunkWidth: 0.170, mainRad: 0.330, squash: 1.00, tilt: 0.30, spin: 4.4, leaf: [[0.98, 1.02, 0.60], [0.88, 0.98, 0.60]],
                    likes: { always: 0.14, dry: 0.75, warm: 0.15 }, shuns: { upland: 0.8, bank: 1 },
                    sides: [[0.4, 0.250, 0.235, -0.110, 0.45], [1.9, 0.235, 0.225, -0.080, 0.52], [3.6, 0.255, 0.230, -0.120, 0.42], [5.2, 0.230, 0.220, -0.060, 0.60]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Ash and elm: the trees of the floodplain, a little back from the water. */
    Wilds.add(class Ash extends Wild {
        static id = "ash";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.50, trunkWidth: 0.150, mainRad: 0.260, squash: 1.26, tilt: 0.16, spin: 2.9, bark: GREY, leaf: [[0.98, 1.10, 0.80], [0.90, 1.04, 0.78]],
                    likes: { always: 0.10, fresh: 0.85, wet: 0.15 }, shuns: { dry: 1 },
                    sides: [[0.8, 0.185, 0.175, -0.130, 0.68], [2.9, 0.200, 0.175, -0.210, 0.56], [5.0, 0.170, 0.170, -0.060, 0.82]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    Wilds.add(class Elm extends Wild {
        static id = "elm";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.44, trunkWidth: 0.180, mainRad: 0.325, squash: 1.06, tilt: 0.20, spin: 5.6, leaf: [[0.72, 0.90, 0.66], [0.80, 0.96, 0.70]],
                    likes: { always: 0.08, fresh: 0.70 }, shuns: { dry: 1 },
                    sides: [[0.2, 0.215, 0.205, -0.190, 0.56], [2.1, 0.255, 0.220, -0.030, 0.80], [4.3, 0.235, 0.210, -0.130, 0.64]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Plane: broad with pale flaking bark, on warm river banks. */
    Wilds.add(class Plane extends Wild {
        static id = "plane";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.47, trunkWidth: 0.215, mainRad: 0.360, squash: 0.96, tilt: 0.26, spin: 1.4, bark: [[1.25, 1.22, 1.12], [1.12, 1.10, 1.02]], leaf: [[1.06, 1.10, 0.74], [1.00, 1.06, 0.72]],
                    likes: { "warm bank": 1.3, "warm fresh": 0.25 },
                    sides: [[0.9, 0.290, 0.225, -0.030, 0.64], [3.0, 0.270, 0.215, 0.010, 0.74], [5.0, 0.300, 0.220, -0.050, 0.60]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Black locust: loose light crown; settles on dry, poor and stony soil. */
    Wilds.add(class Robinia extends Wild {
        static id = "robinia";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { size: 0.88, trunkFrac: 0.58, trunkWidth: 0.150, mainRad: 0.255, squash: 1.05, tilt: 0.40, spin: 3.7, bark: GREY, leaf: [[1.22, 1.20, 0.72], [1.12, 1.16, 0.70]],
                    likes: { always: 0.05, dry: 1.3, steep: 0.25 }, shuns: { wet: 0.8, upland: 0.5 },
                    sides: [[0.5, 0.225, 0.165, -0.060, 0.70], [2.0, 0.205, 0.160, 0.050, 0.86], [3.7, 0.235, 0.170, -0.120, 0.60], [5.3, 0.210, 0.155, -0.010, 0.78]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* White willow: silvery and leaning, right at the water. */
    Wilds.add(class Whitewillow extends Wild {
        static id = "whitewillow";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { size: 0.85, trunkFrac: 0.44, trunkWidth: 0.205, mainRad: 0.330, squash: 0.88, tilt: 0.35, spin: 2.3, bark: GREY, leaf: [[1.70, 1.30, 2.70], [1.50, 1.24, 2.30]],
                    likes: { bank: 1.5 }, shuns: { high: 1 },
                    sides: [[0.7, 0.270, 0.230, -0.090, 0.58], [2.6, 0.260, 0.215, -0.030, 0.70], [4.7, 0.285, 0.225, -0.110, 0.52]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Rowan: small, often on stony slopes where little else grows. */
    Wilds.add(class Rowan extends Wild {
        static id = "rowan";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { size: 0.62, trunkFrac: 0.52, trunkWidth: 0.115, mainRad: 0.270, squash: 1.05, tilt: 0.24, spin: 4.9, bark: SILVER, leaf: [[0.92, 1.04, 0.72], [1.00, 1.06, 0.70]],
                    likes: { always: 0.05, upland: 0.55, steep: 0.60 }, shuns: { bank: 1 },
                    sides: [[1.0, 0.190, 0.185, -0.070, 0.60], [3.1, 0.200, 0.180, -0.020, 0.74], [5.2, 0.180, 0.175, -0.110, 0.52]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Flat roof of leaves on a bare trunk, at home on dry ground. */
    Wilds.add(class Umbrella extends Wild {
        static id = "umbrella";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.78, trunkWidth: 0.150, mainRad: 0.330, squash: 0.34, tilt: 0.10, spin: 1.2,
                    likes: { always: 0.04, warm: 0.15, dry: 2.4 },
                    sides: [[0.4, 0.330, 0.235, -0.030, 0.74], [1.9, 0.300, 0.215, 0.018, 0.84], [3.5, 0.345, 0.225, -0.045, 0.68], [5.0, 0.310, 0.205, 0.005, 0.80]] }
            ] }),
            new OnSavanna(),
            new Timber(WOOD)
        ];
    });

    /* Poplar: slim and tall with pale bark, in the floodplain. */
    Wilds.add(class Poplar extends Wild {
        static id = "poplar";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { leaf: [[0.90, 1.02, 0.70], [0.98, 1.06, 0.74]], trunkFrac: 0.34, trunkWidth: 0.115, mainRad: 0.150, squash: 2.45, tilt: 0.06, spin: 0.9, bark: [[1.25, 1.22, 1.12], [1.12, 1.10, 1.02]],
                    likes: { always: 0.04, fresh: 0.30, bank: 1.0 }, shuns: { high: 1 },
                    sides: [[1.0, 0.050, 0.125, -0.170, 0.60], [4.0, 0.060, 0.120, -0.090, 0.75], [2.6, 0.045, 0.110, 0.060, 0.90]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Jungle tree with its leaves in storeys. */
    Wilds.add(class Storeys extends Wild {
        static id = "storeys";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.80, trunkWidth: 0.165, mainRad: 0.245, squash: 0.55, tilt: 0.16, spin: 3.0, leaf: [[0.74, 0.92, 0.66], [0.82, 1.0, 0.70]],
                    likes: { always: 0.04, wet: 0.35 },
                    sides: [[0.8, 0.235, 0.190, -0.130, 0.72], [3.4, 0.250, 0.200, -0.230, 0.58], [5.3, 0.215, 0.170, -0.340, 0.46], [2.1, 0.195, 0.150, -0.050, 0.84], [4.4, 0.200, 0.150, -0.420, 0.36]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* In flower; stands in groves and shines from afar. */
    Wilds.add(class Blossom extends Wild {
        static id = "blossom";
        static models = LEAVES;
        static abilities = [
            new Broadleaf({ together: true, forms: [
                { trunkFrac: 0.50, trunkWidth: 0.180, mainRad: 0.330, squash: 0.72, tilt: 0.35, spin: 5.1, bark: GREY,
                    /* Strong factors: they have to turn the green of the leaves. */
                    leaf: [[4.0, 0.95, 12], [3.4, 0.42, 2.0], [3.0, 1.55, 1.4], [2.1, 0.75, 12]],
                    likes: { always: 0.03, bloom: 1.7 },
                    sides: [[0.9, 0.290, 0.220, -0.030, 0.66], [2.9, 0.270, 0.205, 0.020, 0.78], [4.8, 0.300, 0.215, -0.015, 0.70]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Birch: slender white trunk with a dark, cracked foot, a light airy
       crown; two whole trees from a file. Grows in groves on moist forest
       edges and near rivers and lakes; rare on dry or high ground. */
    Wilds.add(class Birch extends Wild {
        static id = "birch";
        static models = ["nature/birch", "nature/birch-limb"];
        static abilities = [
            new Broadleaf({ forms: [
                { trunkFrac: 0.78, trunkWidth: 0.100, mainRad: 0.165, squash: 1.35, sink: 0.30, tilt: 0.06, spin: 1.6,
                    leaf: [[0.80, 0.66, 0.84], [0.70, 0.62, 0.78]],
                    likes: { always: 0.02, "wet wet": 0.85, "grove wet": 1.7 }, shuns: { high: 0.75 }, onDry: 0.02,
                    sides: [[0.7, 0.095, 0.127, -0.060, 0.72], [2.9, 0.116, 0.133, -0.140, 0.60], [5.1, 0.082, 0.121, 0.010, 0.82], [1.8, 0.125, 0.121, -0.200, 0.53], [4.0, 0.120, 0.121, -0.235, 0.48]] },
                { trunkFrac: 0.74, trunkWidth: 0.090, mainRad: 0.148, squash: 1.5, sink: 0.32, tilt: -0.08, spin: 3.8,
                    leaf: [[0.74, 0.64, 0.80], [0.86, 0.68, 0.84]],
                    likes: { always: 0.015, "wet wet": 0.60, "grove wet": 1.2 }, shuns: { high: 0.75 }, onDry: 0.015,
                    sides: [[1.4, 0.082, 0.114, -0.050, 0.75], [4.2, 0.103, 0.121, -0.130, 0.62], [2.8, 0.107, 0.108, -0.190, 0.53], [5.7, 0.099, 0.102, -0.225, 0.48]] }
            ] }),
            new WholeTree({ file: "nature/birch", bark: [0xdcd8d0, 0xd2ccc0, 0xc8c1b2], climbs: 0.72, wind: 0.009, litter: { limb: "birchBranch", leaf: "canopyBirch" } }),
            new Peels({ item: "birchBark" }),
            new Timber(WOOD)
        ];
    });

    /* Weeping willow: short thick trunk, a dome with curtains of thin twigs
       that hang almost to the ground. Only on the banks of fresh water. */
    Wilds.add(class Willow extends Wild {
        static id = "willow";
        static models = ["nature/tree-trunk", "nature/tree-limb", "nature/willow-crown"];
        static abilities = [
            new Broadleaf({ forms: [
                { crown: "canopyWillow", trunkFrac: 0.52, trunkWidth: 0.200, mainRad: 0.330, squash: 0.92, sink: 0.30, tilt: 0.05, spin: 0.7, bark: GREY,
                    leaf: [[1.00, 1.00, 0.82], [0.92, 1.00, 0.80], [1.08, 1.04, 0.78]],
                    likes: { bank: 2.4 }, shuns: { high: 1 },
                    sides: [[0.5, 0.235, 0.215, -0.045, 0.72], [2.5, 0.215, 0.235, -0.020, 0.80], [4.4, 0.250, 0.205, -0.060, 0.66]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Dead, its bark gone grey. */
    Wilds.add(class Bare extends Wild {
        static id = "bare";
        static models = ["nature/tree-trunk", "nature/tree-limb"];
        static abilities = [
            new Broadleaf({ bare: true, ageless: true, forms: [
                { trunkFrac: 0.86, trunkWidth: 0.135, mainRad: 0.200, squash: 0.5, tilt: 0, spin: 0, bark: GREY,
                    likes: { always: 0.10, dry: 0.25 },
                    sides: [[0.5, 0.190, 0.10, -0.060, 0.62], [2.4, 0.150, 0.10, 0.010, 0.78], [3.9, 0.210, 0.10, -0.180, 0.50], [5.5, 0.110, 0.10, 0.050, 0.88]] }
            ] }),
            new Timber(WOOD)
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
