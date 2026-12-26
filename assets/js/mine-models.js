/**
 * Insel Adventure - what the miners of "Sankt Barbara" left that moves: the lorry
 * one rides (mine-cart.js) and the pickaxe. All else of the mine and its settlement
 * is in assets/scenes. Drawn with a Kit (place-parts.js). Metres.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var PINE = [0.62, 0.52, 0.41], DARK = [0.40, 0.33, 0.27], IRON = [0.32, 0.21, 0.15], TIN = [0.42, 0.36, 0.32];

  /** Tipping lorry of riveted sheet iron on a wooden frame, wheels at height 0. */
  function lorry(kit, F) {
    var wood = kit.of("wood"), iron = kit.of("iron"), side, end, i;
    for (side = -1; side <= 1; side += 2) {
      wood.beam(F(side * 0.30, 0.34, -0.86), F(side * 0.30, 0.34, 0.86), 0.11, 0.13, DARK);
      for (end = -1; end <= 1; end += 2) {
        iron.pole([F(side * 0.33, 0.17, end * 0.46), F(side * 0.40, 0.17, end * 0.46)], 0.17, 14, IRON);
        iron.pole([F(side * 0.30, 0.17, end * 0.46), F(side * 0.33, 0.17, end * 0.46)], 0.21, 14, [0.46, 0.33, 0.26]);
      }
      /* Slanted walls with an upright band at each rib. */
      iron.quad([F(side * 0.40, 0.44, -0.72), F(side * 0.40, 0.44, 0.72), F(side * 0.58, 1.06, 0.80), F(side * 0.58, 1.06, -0.80)], [[0, 0], [1.2, 0], [1.2, 0.6], [0, 0.6]], TIN);
      iron.quad([F(side * 0.38, 0.44, 0.72), F(side * 0.38, 0.44, -0.72), F(side * 0.56, 1.06, -0.80), F(side * 0.56, 1.06, 0.80)], [[0, 0], [1.2, 0], [1.2, 0.6], [0, 0.6]], [0.30, 0.24, 0.20]);
      iron.quad([F(-0.40, 0.44, side * 0.72), F(0.40, 0.44, side * 0.72), F(0.58, 1.06, side * 0.80), F(-0.58, 1.06, side * 0.80)], [[0, 0], [0.7, 0], [0.7, 0.6], [0, 0.6]], [0.38, 0.32, 0.28]);
      iron.quad([F(0.40, 0.44, side * 0.70), F(-0.40, 0.44, side * 0.70), F(-0.58, 1.06, side * 0.78), F(0.58, 1.06, side * 0.78)], [[0, 0], [0.7, 0], [0.7, 0.6], [0, 0.6]], [0.28, 0.22, 0.18]);
      iron.pole([F(side * 0.58, 1.07, -0.82), F(side * 0.58, 1.07, 0.82)], 0.026, 6, IRON);
      iron.pole([F(-0.58, 1.07, side * 0.82), F(0.58, 1.07, side * 0.82)], 0.026, 6, IRON);
      for (i = -1; i <= 1; i++) iron.beam(F(side * 0.415, 0.44, i * 0.5), F(side * 0.595, 1.06, i * 0.55), 0.05, 0.018, IRON);
      iron.pole([F(0, 0.36, side * 0.86), F(0, 0.36, side * 1.02)], 0.05, 7, IRON);
    }
    for (end = -1; end <= 1; end += 2) { iron.pole([F(-0.36, 0.17, end * 0.46), F(0.36, 0.17, end * 0.46)], 0.032, 7, IRON); wood.beam(F(-0.34, 0.34, end * 0.80), F(0.34, 0.34, end * 0.80), 0.12, 0.12, DARK); }
    wood.beam(F(0, 0.43, -0.72), F(0, 0.43, 0.72), 0.80, 0.03, DARK);
  }
  function pickaxe(kit, F) {
    kit.of("wood").pole([F(0, 0, 0), F(0, 0.86, 0)], 0.022, 7, PINE);
    kit.of("iron").pole([F(-0.36, 0.72, 0), F(-0.16, 0.84, 0), F(0, 0.87, 0), F(0.16, 0.84, 0), F(0.36, 0.72, 0)], [0.006, 0.024, 0.034, 0.024, 0.006], 7, [0.42, 0.34, 0.29]);
  }

  InselAdventure.MineModels = { lorry: lorry, pickaxe: pickaxe };
})(typeof window !== "undefined" ? window : globalThis);
