/**
 * Insel Adventure - the temple of fire on the volcano as plain numbers.
 *
 * Where the halls under the mountain, the lava and the three fire bowls are,
 * and in which order the bowls have to be lit. Interiors, the models
 * (temple-models.js) and the play (fire-temple.js) read it from here. Metres
 * in the frame of the place: x to the side, z out of the mountain, the mouth
 * at z = 0. No DOM, no Three.js.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  /* Halls as in Interiors.PLANS: [z, x, floor, half width, height]. */
  var PLAN = {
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
    /* Lakes of lava on both sides of the way: [z, x, level, radius]. */
    lava: [[-86, -6.9, -8.95, 4.1], [-86, 6.9, -8.95, 4.1]]
  };
  var DEEP = 120;

  /* Fire bowls in the order in which they have to be lit. */
  var BOWLS = [
    { id: "snake", title: phrase("templePlan.fireBowlSnake"), x: -6.2, z: -40.8 },
    { id: "bird", title: phrase("templePlan.fireBowlBird"), x: 6.2, z: -40.8 },
    { id: "jaguar", title: phrase("templePlan.fireBowlJaguar"), x: 0, z: -43.6 }
  ];
  var GATE = { x: 0, z: -60.2, r: 1.75, reach: 3.6 };

  /**
   * Lights a bowl: burning is the list of ids that burn already. Returns the
   * new list and what happened: "lit", "open" with the last one, "wrong" when
   * it was not its turn and all fires go out, "same" when it burns already.
   */
  function light(burning, id) {
    if (burning.indexOf(id) >= 0) return { burning: burning, result: "same" };
    if (!BOWLS[burning.length] || BOWLS[burning.length].id !== id) return { burning: [], result: "wrong" };
    var now = burning.concat([id]);
    return { burning: now, result: now.length === BOWLS.length ? "open" : "lit" };
  }

  /**
   * The heat on somebody in the hall of lava, in the frame of the
   * place (x to the side, z out of the mountain, up above the place):
   * { heat, touch, distance }. The way between the lakes stays
   * passable, but standing beside one hurts, and stepping in is death.
   */
  function heatAt(x, z, up) {
    var distance = 99, level = 0;
    PLAN.lava.forEach(function (l) {
      var d = Math.hypot(x - l[1], z - l[0]) - l[3];
      if (d < distance) { distance = d; level = l[2]; }
    });
    var above = up == null ? 0 : Math.max(0, up - level);
    var heat = InselAdventure.HeatRules.fromDistance(distance, 9) *
      Math.max(0, 1 - above / 10);
    /* The drawn surface reaches 0.15 m past the radius (fire-temple.js), and
       feet at or under it - a hand's breadth above counts - are touch, as
       at the crater lake. Standing on the rim above it is only heat. */
    var touch = distance < 0.15 && (up == null || up < level + 0.35);
    return { heat: touch ? 1 : heat, touch: touch, distance: distance };
  }

  InselAdventure.TemplePlan = { PLAN: PLAN, DEEP: DEEP, BOWLS: BOWLS, GATE: GATE, light: light, heatAt: heatAt };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.TemplePlan;
})(typeof window !== "undefined" ? window : globalThis);
