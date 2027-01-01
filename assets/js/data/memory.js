/** Insel Adventure - data: how much memory the game may take, for every kind of machine. */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});
    data.memory = {
        /* A screen with a shorter side below this (CSS pixels) is a phone. */
        phone: 700,
        /* So many seconds after loading it has gone well, see load-guard.js. */
        settled: 20,
        /* scans: pixels along the edge of the photographs of ground, rock and bark, things: of those of wood, clay,
           cloth; models: at most along the edge of a picture in a model (0: as in the file); shadow: along the edge of
           the shadow map (0: by the graphics quality); pixels: drawn at most for every CSS pixel (0: by the screen);
           caveCell: metres between the corners of cave walls (0: by the graphics quality); caves: cave walls are built when one comes closer than the first
           distance and let go beyond the second, metres (null: all of them while the game loads);
           forest, stones: metres to which trees and boulders stand; ground: share of the usual distance from which on the ground
           gets by with fewer triangles. */
        full: { scans: 1024, things: 512, models: 0, shadow: 0, pixels: 0, caveCell: 0, caves: null, forest: 450, stones: 560, ground: 1 },
        /* A phone whose player chose a better quality than the simplest. */
        phones: { scans: 512, things: 512, models: 1024, shadow: 1536, pixels: 0, caveCell: 0, caves: null, forest: 250, stones: 420, ground: 1 },
        /* The light edition, see light-edition.js. */
        light: { scans: 256, things: 256, models: 512, shadow: 1024, pixels: 1.3, caveCell: 0.7, caves: [120, 170], forest: 180, stones: 280, ground: 0.4 },
        /* New in one picture at most while the graphics card of a phone gets the island, see graphics-start.js. */
        portion: { materials: 5, bytes: 3e6 }
    };
})(typeof window !== "undefined" ? window : globalThis);
