/**
 * Insel Adventure - data: large buildings that are placed as a whole.
 *
 * One line is one building; the order is the order in the building book. Names and
 * descriptions are in lang/de.js. cost: items by key; buildTime: seconds; clear:
 * metres around it that stay free of the streamed forest; hammer, shovel: tools that
 * are needed; old: only in older saves, can no longer be built.
 * What it looks like and what building it does is registered in the code, see
 * workshops.js and game-app.js. The parts of the building system are in
 * building-grid.js.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.buildings = {
    fire: { clear: 3.2, cost: { wood: 5, stone: 3 }, buildTime: 5 },
    mat: { clear: 3.0, cost: { reed: 6 }, buildTime: 4 },
    bed: { clear: 3.6, cost: { wood: 10, stone: 0 }, buildTime: 8, hammer: true },
    chest: { clear: 2.4, cost: { wood: 6, stone: 0 }, buildTime: 5 },
    cabinet: { clear: 3.4, cost: { wood: 12, stone: 0 }, buildTime: 10, hammer: true },
    /* Hut and house can no longer be built (building-mode.js does that now);
       older saves still have them, also half finished. */
    hut: { clear: 8.6, cost: { wood: 10, stone: 4 }, buildTime: 14, hammer: true, old: true },
    house: { clear: 8.6, cost: { wood: 15, stone: 4 }, buildTime: 18, hammer: true, old: true },
    well: { clear: 3.8, cost: { wood: 0, stone: 12, rope: 1 }, buildTime: 12, hammer: true, shovel: true },
    furnace: { clear: 3.6, cost: { stone: 10, clay: 2 }, buildTime: 12, hammer: true },
    kiln: { clear: 4.0, cost: { wood: 8, stone: 4, clay: 2 }, buildTime: 12, hammer: true },
    forge: { clear: 4.2, cost: { stone: 8, wood: 6, clay: 4 }, buildTime: 16, hammer: true },
    smokehouse: { clear: 3.9, cost: { stone: 6, wood: 6, clay: 3 }, buildTime: 14, hammer: true },
    saltPan: { clear: 3.8, cost: { stone: 6, clay: 4, wood: 2 }, buildTime: 12, hammer: true }
  };

  /* Buildings something is made at (workshops.js). list: name in the save game;
     metres: reach of the player, collider, grass kept away, pits kept away, room
     other buildings leave; dot: colours on the map; warms: a hot one keeps the
     night cold away; makes: what is made there. */
  data.workshops = {
    furnace: { list: "furnaces", reach: 4.6, collider: 1.45, grass: 1.7, pit: 1.5, room: 2.0, dot: ["#b3552e", "#ffe2cc"], warms: true, makes: ["brick"] },
    kiln: { list: "kilns", reach: 5.0, collider: 1.85, grass: 1.9, pit: 1.8, room: 2.2, dot: ["#5d4a33", "#e8dcc2"], warms: false, makes: ["charcoal"] },
    forge: { list: "forges", reach: 5.2, collider: 1.9, grass: 2.0, pit: 1.9, room: 2.4, dot: ["#9aa2ab", "#ffffff"], warms: true, makes: ["ironBar", "copperBar", "metalParts", "pan"] },
    smokehouse: { list: "smokehouses", reach: 5.0, collider: 1.55, grass: 1.8, pit: 1.7, room: 2.1, dot: ["#b5763a", "#fff2d8"], warms: true, makes: ["smokedFish", "smokedMeat", "smokedCrab"] },
    saltPan: { list: "saltPans", reach: 5.0, collider: 1.6, grass: 1.8, pit: 1.7, room: 2.0, dot: ["#f7f3e8", "#a9714b"], warms: true, makes: ["salt"] }
  };
})(typeof window !== "undefined" ? window : globalThis);
