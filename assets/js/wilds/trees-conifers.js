/** Insel Adventure - the conifers of the heights and of the north. The order counts, as with the broadleaf trees. */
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
    const { Conifer, Timber } = InselAdventure.WildAbilities;

    const TIERS = ["nature/pine-trunk", "nature/pine-crown"], LIMBS = ["nature/pine-trunk", "nature/tree-limb", "nature/tree-crown"], WOOD = { hits: 8, wood: 12 };
    const SILVER = [[1.05, 1.08, 1.10], [0.92, 0.95, 0.97]], RED = [[1.45, 0.92, 0.62], [1.30, 0.86, 0.62]];   // bark

    /* Spruce, the plain conifer: cool, moist slopes. */
    Wilds.add(class Spruce extends Wild {
        static id = "spruce";
        static models = TIERS;
        static abilities = [
            new Conifer({ forms: [
                { trunkFrac: 0.31, trunkWidth: 0.145, tiers: { from: 0.186, height: 0.75, rad: 0.235 }, likes: { always: 0.7 }, shuns: { dry: 0.8, high: 0.5 } },
                { trunkFrac: 0.28, trunkWidth: 0.155, tiers: { from: 0.150, height: 0.80, rad: 0.250 }, likes: { always: 0.7 }, shuns: { dry: 0.8, high: 0.5 } }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Fir: slimmer, blue-green, pale bark; wants more moisture than the spruce. */
    Wilds.add(class Fir extends Wild {
        static id = "fir";
        static models = TIERS;
        static abilities = [
            new Conifer({ forms: [
                { trunkFrac: 0.35, trunkWidth: 0.135, tiers: { from: 0.200, height: 0.76, rad: 0.195 }, bark: SILVER, leaf: [[0.62, 0.80, 0.84], [0.70, 0.86, 0.86]],
                    likes: { always: 0.30, wet: 1.0 }, shuns: { dry: 1, high: 0.8 } }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Larch: light green and airy, up to the tree line. */
    Wilds.add(class Larch extends Wild {
        static id = "larch";
        static models = TIERS;
        static abilities = [
            new Conifer({ forms: [
                { trunkFrac: 0.38, trunkWidth: 0.130, tiers: { from: 0.220, height: 0.75, rad: 0.185 }, bark: RED, leaf: [[1.55, 1.42, 0.72], [1.40, 1.34, 0.70]],
                    likes: { always: 0.12, upland: 0.25, high: 1.3 } }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Spire of the high slopes, needles almost to the ground. */
    Wilds.add(class Spire extends Wild {
        static id = "spire";
        static models = TIERS;
        static abilities = [
            new Conifer({ forms: [
                { trunkFrac: 0.20, trunkWidth: 0.120, tiers: { from: 0.060, height: 0.94, rad: 0.150 }, leaf: [[0.62, 0.74, 0.58], [0.70, 0.82, 0.62]],
                    likes: { always: 0.15, high: 1.1 } }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Scots pine: red bark, bare below; dry and poor soil. */
    Wilds.add(class Scots extends Wild {
        static id = "scots";
        static models = LIMBS;
        static abilities = [
            new Conifer({ forms: [
                { trunkFrac: 0.76, trunkWidth: 0.115, mainRad: 0.200, squash: 0.62, tilt: 0.18, spin: 3.1, bark: RED, leaf: [[0.66, 0.82, 0.74], [0.74, 0.88, 0.76]],
                    likes: { always: 0.70, dry: 1.3, wet: -0.45 }, shuns: { high: 0.7 },
                    sides: [[0.6, 0.185, 0.150, -0.070, 0.78], [2.7, 0.200, 0.160, -0.150, 0.68], [4.6, 0.165, 0.140, -0.010, 0.86], [5.7, 0.190, 0.125, -0.250, 0.58]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Mountain pine: low and crooked, on bare high rock. */
    Wilds.add(class Mountainpine extends Wild {
        static id = "mountainpine";
        static models = LIMBS;
        static abilities = [
            new Conifer({ forms: [
                { size: 0.50, trunkFrac: 0.58, trunkWidth: 0.190, mainRad: 0.235, squash: 0.50, tilt: 0.22, spin: 1.1, leaf: [[0.62, 0.74, 0.58], [0.70, 0.82, 0.62]],
                    likes: { always: 0.04, high: 0.7, steep: 0.3, "steep high": 0.8 },
                    sides: [[0.4, 0.290, 0.190, -0.150, 0.62], [2.6, 0.230, 0.170, -0.040, 0.84], [4.4, 0.320, 0.180, -0.240, 0.46]] }
            ] }),
            new Timber(WOOD)
        ];
    });

    /* Umbrella pine: a dark flat crown. */
    Wilds.add(class Stonepine extends Wild {
        static id = "stonepine";
        static models = LIMBS;
        static abilities = [
            new Conifer({ forms: [
                { trunkFrac: 0.80, trunkWidth: 0.130, mainRad: 0.300, squash: 0.36, tilt: 0.08, spin: 2.2, leaf: [[0.62, 0.74, 0.58], [0.70, 0.82, 0.62]],
                    likes: { always: 0.12, warm: 0.5, dry: 0.3 }, shuns: { high: 1 },
                    sides: [[0.2, 0.250, 0.205, -0.020, 0.78], [2.3, 0.270, 0.215, -0.035, 0.70], [4.3, 0.240, 0.195, 0.015, 0.84]] }
            ] }),
            new Timber(WOOD)
        ];
    });
})(typeof window !== "undefined" ? window : globalThis);
