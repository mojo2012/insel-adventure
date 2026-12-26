/**
 * Insel Adventure - data: large buildings that are placed as a whole.
 *
 * One line is one building; the order is the order in the building book. Names and
 * descriptions are in lang/de.js. cost: items by key; buildTime: seconds; page: where
 * it is in the building book; hammer, shovel: tools that are needed; old: only in
 * older saves, can no longer be built.
 * In metres: distance: how far ahead of the player it is placed; radius: the room it
 * takes; clear: around it no streamed forest. floor: furniture that may also stand
 * on the floor of a base; size: half width and depth, room: distance to other
 * furniture, nearest: how close to the player, freeSide: one long side stays free.
 * What it looks like is in assets/models, what building it does in KINDS in
 * home-buildings.js; workshops need no code. The parts of the building system are in
 * building-grid.js.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.buildings = {
    fire: { page: "supplies", distance: 4.6, radius: 1.6, clear: 3.2, cost: { wood: 5, stone: 3 }, buildTime: 5 },
    mat: { page: "furniture", distance: 3.4, radius: 1.7, floor: { size: [0.7, 1.25], room: 1.8, nearest: 0 }, clear: 3.0, cost: { reed: 6 }, buildTime: 4 },
    bed: { page: "furniture", distance: 4.4, radius: 2.0, floor: { size: [0.9, 1.5], room: 1.8, nearest: 0, freeSide: true }, clear: 3.6, cost: { wood: 10, stone: 0 }, buildTime: 8, hammer: true },
    chest: { page: "furniture", distance: 2.8, radius: 1.0, floor: { size: [0.65, 0.42], room: 1.35, nearest: 1.1 }, clear: 2.4, cost: { wood: 6, stone: 0 }, buildTime: 5 },
    cabinet: { page: "furniture", distance: 4.2, radius: 1.6, floor: { size: [1.0, 0.5], room: 1.5, nearest: 1.1 }, clear: 3.4, cost: { wood: 12, stone: 0 }, buildTime: 10, hammer: true },
    /* Hut and house can no longer be built (building-mode.js does that now);
       older saves still have them, also half finished. */
    hut: { radius: 5.6, clear: 8.6, cost: { wood: 10, stone: 4 }, buildTime: 14, hammer: true, old: true },
    house: { radius: 7.2, clear: 8.6, cost: { wood: 15, stone: 4 }, buildTime: 18, hammer: true, old: true },
    well: { page: "supplies", distance: 5.4, radius: 2.1, clear: 3.8, cost: { wood: 0, stone: 12, rope: 1 }, buildTime: 12, hammer: true, shovel: true },
    furnace: { page: "supplies", distance: 5.0, radius: 1.9, clear: 3.6, cost: { stone: 10, clay: 2 }, buildTime: 12, hammer: true },
    kiln: { page: "supplies", distance: 5.6, radius: 2.2, clear: 4.0, cost: { wood: 8, stone: 4, clay: 2 }, buildTime: 12, hammer: true },
    forge: { page: "supplies", distance: 5.8, radius: 2.4, clear: 4.2, cost: { stone: 8, wood: 6, clay: 4 }, buildTime: 16, hammer: true },
    smokehouse: { page: "supplies", distance: 5.4, radius: 2.1, clear: 3.9, cost: { stone: 6, wood: 6, clay: 3 }, buildTime: 14, hammer: true },
    saltPan: { page: "supplies", distance: 5.2, radius: 2.0, clear: 3.8, cost: { stone: 6, clay: 4, wood: 2 }, buildTime: 12, hammer: true }
  };

  /* Buildings something is made at (workshops.js). list: name in the save game;
     metres: reach of the player, collider, grass kept away, pits kept away, room
     other buildings leave; dot: colours on the map; warms: a hot one keeps the
     night cold away; makes: what is made there.
     fire: what one sees while it is hot. light: by day and by night, range: metres; glow:
     parts of the model that glow, [hot, cold]. smoke: color, size and count of the
     clouds, rise and drift in metres, dense: how thick it is. Where fire, light and smoke
     are is in the model (assets/models). */
  data.workshops = {
    furnace: { list: "furnaces", reach: 4.6, collider: 1.45, grass: 1.7, pit: 1.5, room: 2.0, dot: ["#b3552e", "#ffe2cc"], warms: true, makes: ["brick"],
      fire: { light: [11, 20], range: 18, glow: { mouth: [1.15, 0], embers: [1.7, 0] } } },
    kiln: { list: "kilns", reach: 5.0, collider: 1.85, grass: 1.9, pit: 1.8, room: 2.2, dot: ["#5d4a33", "#e8dcc2"], warms: false, makes: ["charcoal"],
      fire: { light: [5, 9], range: 14, glow: { vent: [0.9, 0] } }, smoke: { color: 0xb8b4ac, size: 0.42, count: 7, rise: 3.6, drift: 0.35, dense: 0.42 } },
    forge: { list: "forges", reach: 5.2, collider: 1.9, grass: 2.0, pit: 1.9, room: 2.4, dot: ["#9aa2ab", "#ffffff"], warms: true, makes: ["ironBar", "copperBar", "metalParts", "pan"],
      fire: { light: [12, 22], range: 20, glow: { coals: [1.8, 0.12] } } },
    smokehouse: { list: "smokehouses", reach: 5.0, collider: 1.55, grass: 1.8, pit: 1.7, room: 2.1, dot: ["#b5763a", "#fff2d8"], warms: true, makes: ["smokedFish", "smokedMeat", "smokedCrab"],
      fire: { light: [7, 14], range: 15, glow: { mouth: [1, 0], embers: [1.5, 0] } }, smoke: { color: 0xcac4ba, size: 0.34, count: 7, rise: 3.4, drift: 0.4, dense: 0.42 } },
    saltPan: { list: "saltPans", reach: 5.0, collider: 1.6, grass: 1.8, pit: 1.7, room: 2.0, dot: ["#f7f3e8", "#a9714b"], warms: true, makes: ["salt"],
      fire: { light: [6, 13], range: 15, glow: { mouth: [1, 0], embers: [1.5, 0] } }, smoke: { color: 0xeef4f2, size: 0.3, count: 6, rise: 2.6, drift: 0.55, dense: 0.38 } }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
