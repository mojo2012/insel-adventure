/**
 * Insel Adventure - data: the day, hunger, thirst, strength, cold, heat and sleep.
 *
 * Health, hunger, thirst and stamina run from 0 to 100, where 100 is good. Losses and
 * gains are per second, in sleep per hour of the game.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var data = InselAdventure.GameData || (InselAdventure.GameData = {});

  data.needs = {
    /* seconds: length of a day; night: [from, to]; survived: hour at which a night counts as survived; season: days, the
       first is spring; warm: nights of the year that never get cold, [from, before], counted from 0. */
    day: { seconds: 1200, night: [19.2, 6.2], survived: 6.5, season: 15, warm: [10, 35] },
    /* Share of all hunger and thirst, and of all strain, that counts: they stay in the background of the adventure. */
    share: { needs: 0.3, effort: 0.35 },

    hunger: { always: 0.045, walking: 0.024, sprinting: 0.085, climbing: 0.06, hanging: 0.02, jump: 0.25 },
    thirst: { always: 0.052, midday: { hours: [10, 16.5], more: 0.022 }, walking: 0.02, sprinting: 0.032 },
    /* Health lost while one of them is empty; again: above this the warning may come once more. */
    empty: { hunger: 1.1, thirst: 0.9, again: 35 },
    /* Stamina while standing still; thirsty: below this times so much. */
    standing: { stamina: 4.6, thirsty: { below: 20, times: 0.5 } },
    /* Sitting or lying down; soft: on a bed or mat; fed: health comes back above this hunger and thirst. */
    resting: { stamina: 11, health: 0.35, soft: { stamina: 17, health: 0.6 }, thirsty: { below: 20, times: 0.55 }, fed: 40 },
    /* Health comes back by itself above these and below so much heat. */
    healing: { health: 0.8, hunger: 68, thirst: 55, heat: 0.25 },
    /* A cold night without fire or shelter; metres at which they warm. */
    cold: { health: 0.42, campfire: 9, workshop: 7 },
    /* Near lava, 0 to 1: health lost at its edge; warns above, again below.
       Between warms and hurts lies the pleasant band: the lava keeps the
       night cold away and does not hurt yet. */
    heat: { health: 2.4, warms: 0.06, hurts: 0.405, warns: 0.45, again: 0.2 },
    /* Below these a line on the screen warns. */
    low: { breath: 38, thirst: 18, hunger: 18, stamina: 15 },

    sleep: {
      /* hour: until then; hours: so long. nap: so near to the hour it means the next day. Names are in lang/. */
      choices: [{ id: "evening", hour: 19 }, { id: "morning", hour: 7 }, { id: "noon", hour: 12 }, { id: "hours3", hours: 3 }, { id: "hours8", hours: 8 }, { id: "hours12", hours: 12 }],
      nap: 0.25,
      on: {
        mat: { hunger: 1.1, thirst: 1.45, stamina: 11, health: 1.3 },
        bed: { hunger: 1.35, thirst: 1.45, stamina: 15, health: 2.9 },
        hut: { hunger: 1.35, thirst: 1.45, stamina: 13, health: 2.0 },
        house: { hunger: 1.35, thirst: 1.45, stamina: 14, health: 2.7 }
      },
      /* Hunger and thirst never fall lower. */
      least: 4,
      /* Share of the rest that is gained when the emptier of the two is at least or below: at the least, [below, share]. */
      stamina: { least: 0.35, below: [[20, 0.65], [40, 0.85]] },
      health: { least: 0, below: [[20, 0.25], [40, 0.6]], cold: 0.35 },
      /* Health lost per hour at the least, and in the cold, which alone takes no more than coldMost. */
      harm: { least: 0.2, cold: 0.12, coldMost: 3, most: 4 }
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = data;
})(typeof window !== "undefined" ? window : globalThis);
