/**
 * Insel Adventure - data: the shape of the caves, mines and halls under the mountain.
 *
 * One entry is one cave; which place has which is in its class (Hollow, sites/) or its room in data/world.js, what
 * stands in it is in assets/scenes. Metres in the frame of the cave: x to the side, y up
 * from the door sill, z out of the hill. The mouth is at z = 0, the depths have negative z.
 *
 * paths: passages, each a list of nodes [z, x, floor, half width, height] with rounded
 *   rock between them. The first begins outside, its second node is the door.
 * windows: the same, openings to the daylight; their floor is the sill.
 * pool: [z, x, level, radius] of water, lava: a list of the same.
 * square: hewn, with straight walls; large: many passages, only the near ones are reckoned with.
 * colliery: rails: the way of the lorries as [z, x]; fall: blows to clear the fallen
 *   gallery, and from how far.
 * firetemple: bowls: in the order in which they have to be lit; gate: r half width,
 *   reach how near one opens it.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    data.caves = {
        small: { paths: [[[9, 0, 0, 3.4, 4.6], [1, 0, 0, 1.6, 2.7], [-3.5, 0, 0, 1.3, 2.4], [-7.5, 0.6, 0.05, 3.2, 3.1]]] },
        store: { paths: [[[9, 0, 0, 3.4, 4.6], [1, 0, 0, 1.7, 2.6], [-3.5, 0, 0, 1.3, 2.3], [-7, -0.6, 0, 2.7, 2.8], [-11, -3.4, 0.2, 2.1, 2.5]]] },
        home: {
            paths: [[[9, 0, 0, 3.4, 4.6], [1, 0, 0, 1.7, 2.8], [-3.5, 0, 0, 1.35, 2.4], [-8, 0, 0.05, 3.7, 3.2]],
                [[-8, 0, 0.05, 1.4, 2.4], [-11, -4, 0.35, 1.25, 2.2], [-13, -7, 0.4, 2.7, 2.7]]],
            windows: [[[-7.5, 2.4, 1.0, 0.95, 1.5], [6, 4.6, 0.85, 1.4, 1.9]]]
        },
        hall: { /* The second window keeps clear of the slope beside the cave. */
            paths: [[[9, 0, 0, 3.4, 4.6], [1, 0, 0, 2.5, 3.8], [-4, 0, 0, 2.1, 3.3], [-12, 0, 0, 5.6, 5.2]],
                [[-12, 0, 0, 2, 2.6], [-18, 2, 0.8, 1.5, 2.5], [-22, 3, 1.1, 3.0, 3.1]]],
            windows: [[[-11, 4.2, 1.0, 1.1, 1.7], [6, 6.6, 0.85, 1.6, 2.2]], [[-11, -4.2, 1.0, 1.1, 1.7], [6, -4.8, 0.85, 1.2, 2.0]]]
        },
        crack: { /* A narrow way down to a dome. */
            paths: [[[9, 0, 0, 3.4, 4.6], [0, 0, 0, 1.35, 2.4], [-6, -1, -0.6, 1.4, 2.5], [-12, 3, -1.8, 1.6, 2.8], [-19, 1, -3.0, 1.4, 2.5], [-27, -3, -3.6, 6.2, 6.4]],
                [[-27, -3, -3.6, 1.8, 2.6], [-34, -8, -3.2, 2.7, 3.0]]]
        },
        tomb: {
            paths: [[[9, 0, 0, 3.4, 4.6], [0, 0, 0, 1.3, 2.5], [-7, 1, -0.3, 1.4, 2.5], [-14, -1, -1.0, 3.6, 3.6], [-20, -1, -1.0, 1.3, 2.4], [-27, 0, -1.2, 4.6, 4.4]]]
        },
        pool: {
            paths: [[[9, 0, 0, 3.4, 4.6], [0, 0, 0, 2.0, 3.0], [-8, 2, -0.8, 1.7, 2.8], [-16, 4, -2.2, 2.4, 3.4], [-26, 0, -3.0, 7.0, 7.0]]],
            pool: [-28, 0, -3.35, 4.6]
        },
        mine: {
            paths: [[[9, 0, 0, 3.4, 4.6], [0, 0, 0, 1.75, 2.9], [-14, 0, -0.4, 1.7, 2.8], [-26, 1, -1.0, 1.7, 2.8], [-35, 1, -1.4, 3.8, 3.8]],
                [[-14, 0, -0.4, 1.4, 2.5], [-20, -7, -0.8, 1.45, 2.5], [-24, -12, -1.0, 2.9, 3.0]],
                [[-26, 1, -1.0, 1.4, 2.5], [-30, 7, -1.2, 1.4, 2.4], [-32, 11, -1.3, 1.5, 2.3]]],
            square: true
        },
        /* The great mine "Sankt Barbara". */
        colliery: {
            square: true, large: true,
            paths: [
                /* Main gallery: portal, winding hall, behind the fall the deep chamber. */
                [[9, 0, 0, 3.4, 4.6], [0, 0, 0, 2.1, 3.2], [-16, 0, -0.2, 2.0, 3.1], [-30, 0, -0.5, 2.2, 3.2], [-44, 0, -0.8, 8.4, 8.0], [-60, 0, -1.2, 2.1, 3.1], [-76, -3, -1.8, 2.0, 3.0], [-92, -4, -2.2, 6.6, 6.4]],
                /* West: stable of the pit ponies and the drowned level. */
                [[-44, 0, -0.8, 1.9, 2.9], [-48, -14, -1.0, 1.8, 2.8], [-51, -26, -1.4, 4.8, 4.2]],
                [[-51, -26, -1.4, 1.7, 2.7], [-65, -30, -2.6, 1.7, 2.7], [-79, -28, -3.4, 5.4, 5.0]],
                /* East: where the ore was cut. */
                [[-44, 0, -0.8, 1.9, 2.9], [-46, 13, -0.8, 1.8, 2.8], [-52, 24, -0.6, 1.7, 2.7], [-66, 29, -0.4, 5.0, 4.4]]
            ],
            pool: [-81, -28, -3.6, 3.9],
            /* From the ore bunker in the settlement to the end of the mountain. */
            rails: [[86, -10], [72, -9.4], [58, -7.6], [42, -3.4], [28, -0.4], [16, 0], [0, 0], [-16, 0], [-30, 0], [-44, 0], [-60, 0], [-76, -3], [-92, -4]],
            fall: { hits: 9, reach: 4.4 }
        },
        /* The temple of fire on the volcano. */
        firetemple: {
            square: true, large: true,
            paths: [
                /* Mouth, stairs, hall of the three fires, gate, hall of lava, treasury. */
                [[9, 0, 0, 3.4, 4.6], [0, 0, 0, 2.2, 3.6], [-11, 0, -0.1, 2.0, 3.2], [-25, 0, -5.0, 2.0, 3.2], [-31, 0, -5.2, 2.1, 3.2], [-44, 0, -5.2, 10, 7.4],
                    [-60, 0, -5.5, 1.9, 3.0], [-70, 0, -6.8, 2.0, 3.1], [-86, 0, -8.5, 11.5, 10.5], [-101, 0, -8.3, 1.8, 2.8], [-109, 0, -8.2, 4.4, 4.2]],
                /* West: where the priests kept their knotted cords. */
                [[-44, 0, -5.2, 1.9, 2.9], [-47, -14, -5.2, 1.7, 2.7], [-51, -24, -5.2, 4.4, 4.0]],
                /* East: the warm spring. */
                [[-44, 0, -5.2, 1.9, 2.9], [-46, 14, -5.3, 1.7, 2.7], [-43, 25, -5.5, 5.4, 4.6]]
            ],
            pool: [-43, 26.4, -5.75, 2.5],
            /* On both sides of the way. */
            lava: [[-86, -6.9, -8.95, 4.1], [-86, 6.9, -8.95, 4.1]],
            bowls: [{ id: "snake", x: -6.2, z: -40.8 }, { id: "bird", x: 6.2, z: -40.8 }, { id: "jaguar", x: 0, z: -43.6 }],
            gate: { x: 0, z: -60.2, r: 1.75, reach: 3.6 }
        }
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
