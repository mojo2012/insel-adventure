/**
 * Insel Adventure - data: hunting. The weapons, how they are drawn and fly, and the game.
 *
 * How the animals live and flee is in data/animals.js. Metres, seconds, metres per second;
 * stamina out of 100. Life and damage are on one scale: a deer has 100.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.hunting = {
    gravity: 9.8,
    /* speed: of a tap and of a full draw; range: after so many metres the shot is spent and falls; unaware: damage times
       this on game that has noticed nothing; stamina: needed to begin; loose: spent by throwing; dots: metres between
       the white dots; sees: how far the prompt names game. */
    weapons: {
      bow: { speed: [15, 36], range: 70, damage: 45, unaware: 1.7, stamina: 2, dots: 1.0 },
      spear: {
        speed: [13, 27], range: 30, damage: 62, unaware: 1.7, stamina: 3, loose: 2, dots: 0.7, sees: 24,
        /* Close by it is thrust. reach: offered; hits: still met when the thrust lands. */
        thrust: { damage: 30, unaware: 1, stamina: 1.6, reach: 2.8, hits: 3.2 }
      }
    },
    /* full: seconds to a full draw; tap: power of the shortest one, 1 is full; click: a mouse click draws so long by
       itself; stamina: per second; then the aim sways: after so many seconds, by radians per second, at most. */
    draw: { full: 0.85, tap: 0.3, click: 0.45, stamina: 2.0, sway: { after: 2.2, grows: 0.004, most: 0.012 } },
    /* Arrows left sticking in the world. */
    arrowsKept: 24,

    /* carcass: stays lying to be butchered with the knife, the others are picked up at once. meat: of an animal of
       size 1, at least one piece. */
    game: {
      deer: { life: 100, meat: 4, carcass: true },
      boar: { life: 120, meat: 3, carcass: true },
      iguana: { life: 40, meat: 1, carcass: true },
      monkey: { life: 45, meat: 1 },
      macaw: { life: 30, meat: 1 }
    },
    /* Any other animal. */
    others: { life: 45, meat: 0 },
    /* The ball a weapon has to meet, times the size of the animal; more: added for all; middle: over the ground. */
    body: { radius: 0.85, more: 0.25, middle: 0.75, horse: 1.25 },
    butcher: 2.2,
    /* Hunted herds are back to full strength after so many hours. */
    backHours: 72
  };
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
