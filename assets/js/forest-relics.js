/**
 * Insel Adventure - what the people of the sun left in the woods.
 *
 * Single pillars, statues, carved stones and altars, half sunk and overgrown,
 * each at a spot of data/world.js. One builder per form works in the
 * frame of its place like the great sites in site-models.js. Metres.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var tools = InselAdventure.SiteModels.tools, Figures = InselAdventure.StoneFigures;
  var CLAY = [0.36, 0.17, 0.09], CLAY2 = [0.42, 0.27, 0.15], PALE = [0.86, 0.85, 0.80], ROOT = [0.34, 0.28, 0.20];
  var DRUM = [[0.001, 0], [0.40, 0], [0.45, 0.04], [0.455, 0.40], [0.45, 0.78], [0.40, 0.82], [0.001, 0.82]];

  /** Figure standing on the ground, sunk by `deep`, with what one bumps into. */
  function statue(site, name, x, z, o) {
    var y = site.ground(x, z) - (o.deep || 0), s = o.scale || 1, c = Math.cos(o.rot || 0), q = Math.sin(o.rot || 0);
    var place = Figures.put(site.kit, name, [x, y, z], Object.assign({ coarse: site.low, mat: "mossy" }, o));
    Figures.FIGURES[name].body.forEach(function (b) {
      if (!o.free) site.solid(x + (b[0] * c + b[1] * q) * s, z + (b[1] * c - b[0] * q) * s, b[2] * s, b[3] * s, o.rot || 0, y - 0.5, y + b[4] * s);
    });
    return place;
  }
  /** Roots that have grown over a figure, from its top down to the ground. */
  function roots(site, name, place, count, seed) {
    var field = Figures.FIGURES[name].field, wood = site.kit.of("wood");
    for (var i = 0; i < count; i++) {
      var a = seed + i * 3.9 / (count - 1) + site.kit.r() * 0.4, pts = [], radii = [];
      for (var k = 0; k <= 20; k++) {
        var y = 2.42 - k * 0.13, turn = a + 0.16 * Math.sin(k * 0.45 + i * 2), d = 1.7;
        while (d > 0.12 && field(Math.sin(turn) * d, y, Math.cos(turn) * d) > 0.03) d -= 0.03;
        pts.push(place(Math.sin(turn) * d, y, Math.cos(turn) * d)); radii.push(0.07 - k * 0.002);
      }
      wood.pole(pts, radii, 6, ROOT);
    }
  }
  /** Round column of drums, `count` high; what is missing lies beside it. */
  function column(site, x, z, count, lean) {
    var kit = site.kit, y = site.ground(x, z) - 0.25;
    kit.block(x, y + 0.24, z, 0.66, 0.24, 0.66, kit.r() * 0.3, 0.06, { wild: 0.06 });
    for (var i = 0; i < count; i++) kit.pot(x + (kit.r() - 0.5) * 0.05 + lean * i * 0.82, y + 0.46 + i * 0.815, z + (kit.r() - 0.5) * 0.05, 1 - i * 0.012, shade(kit), { mat: "mossy", bands: false, profile: DRUM });
    if (count > 3) kit.block(x + lean * count * 0.82, y + 0.62 + count * 0.815, z, 0.60, 0.17, 0.60, 0.1, 0.06, { wild: 0.05 });
    site.solid(x, z, 0.50, 0.50, 0, y - 0.5, y + 0.46 + count * 0.815);
  }
  function shade(kit) { var t = 0.72 + kit.r() * 0.3; return [PALE[0] * t, PALE[1] * t, PALE[2] * t]; }
  /** Fallen drum of a column. */
  function drum(site, x, z, turn) {
    var y = site.ground(x, z);
    site.kit.pot(x - Math.sin(turn) * 0.41, y + 0.30, z - Math.cos(turn) * 0.41, 1, shade(site.kit), { mat: "mossy", bands: false, tilt: 1.5708, turn: turn, profile: DRUM });
    site.solid(x, z, 0.42, 0.42, turn, y - 0.5, y + 0.66);
  }
  /** Worn paving that shows through the earth here and there. */
  function paving(site, x, z, nx, nz, keep) {
    var kit = site.kit;
    for (var i = 0; i < nx; i++) for (var k = 0; k < nz; k++) {
      var px = x + (i - (nx - 1) / 2) * 1.02, pz = z + (k - (nz - 1) / 2) * 1.02;
      if (kit.r() > keep) continue;
      kit.block(px, site.ground(px, pz) - 0.04, pz, 0.49, 0.12, 0.49, (kit.r() - 0.5) * 0.08, 0.04, { wild: 0.07, tiltX: (kit.r() - 0.5) * 0.10, tiltZ: (kit.r() - 0.5) * 0.10, tone: 0.86 });
    }
  }
  function offerings(site, x, z, y) {
    site.kit.pot(x, y == null ? site.ground(x, z) - 0.03 : y, z, 0.8, CLAY); site.kit.pot(x + 0.5, site.ground(x + 0.5, z + 0.3) - 0.03, z + 0.3, 0.7, CLAY2, { broken: true });
  }

  var FORMS = {
    pillars: function (site) {
      paving(site, 0, 0, 5, 6, 0.55);
      column(site, -1.9, 2.2, 4, 0); column(site, 1.9, 2.1, 2, 0.02); column(site, -1.9, -1.9, 1, 0); column(site, 1.9, -2.0, 5, 0.035);
      drum(site, 3.3, 3.2, 0.7); drum(site, -3.4, -0.6, 2.1); drum(site, 0.3, -3.2, 1.3);
      site.kit.vine(-1.44, site.ground(-1.9, 2.2) + 3.4, 2.2, 2.6, Math.PI / 2); site.kit.vine(1.9, site.ground(1.9, -2) + 4.0, -1.54, 2.9, 0);
    },
    head: function (site) {
      var lean = site.kit.r() - 0.5, place = statue(site, "head", 0, 0, { deep: 0.45, scale: 1.25, tiltX: -0.10, tiltZ: lean * 0.28 });
      roots(site, "head", place, 6, 1.0);
      paving(site, 0, 3.0, 4, 2, 0.6); offerings(site, 1.0, 2.5);
    },
    stelae: function (site) {
      tools.stele(site, 0, 0, 3.2, 0.1); tools.stele(site, -2.8, 0.8, 2.3, 0.45, 0.24); tools.stele(site, 2.7, 0.9, 2.6, -0.4);
      var y = site.ground(1.3, 3.2), kit = site.kit;
      kit.block(1.3, y + 0.16, 3.2, 0.60, 0.25, 1.35, 0.9, 0.08, { wild: 0.06, tiltX: 0.05 }); site.solid(1.3, 3.2, 0.6, 1.35, 0.9, y - 0.5, y + 0.4);
      paving(site, 0, 2.0, 4, 3, 0.4);
    },
    guardian: function (site) {
      var place = statue(site, "guardian", 0, 0, { deep: 0.08, scale: 1.2, tiltZ: (site.kit.r() - 0.5) * 0.08 }), a = place(0.1, 1.1, 0.9);
      paving(site, 0, 3.0, 3, 4, 0.7); offerings(site, -0.9, 2.0);
      site.kit.shrub(a[0] - 1.5, site.ground(-1.5, 0.6) + 0.25, 0.6, 0.9);
      [-1, 1].forEach(function (d) { var x = d * 2.6; site.kit.block(x, site.ground(x, 2.4) + 0.35, 2.4, 0.34, 0.55, 0.34, 0.2, 0.06, { wild: 0.08 }); site.solid(x, 2.4, 0.34, 0.34, 0.2, -1, site.ground(x, 2.4) + 0.9); });
    },
    gate: function (site) {
      var kit = site.kit, g = site.ground(0, 0), low = Math.min(site.ground(-2, 0), site.ground(2, 0)) - 0.35, i;
      [-1, 1].forEach(function (d) {
        for (i = 0; i < 6; i++) kit.block(d * (1.45 - i * 0.045), low + 0.32 + i * 0.60, 0, 0.62, 0.297, 0.62, 0, 0.07, { wild: 0.05 });
        site.solid(d * 1.4, 0, 0.62, 0.62, 0, low - 1, low + 3.6);
        kit.relief(d * 1.36, low + 2.0, 0.66, 0.9, 1.5, 0, 1); kit.relief(d * 1.36, low + 2.0, -0.66, 0.9, 1.5, Math.PI, 1);
      });
      kit.block(0, low + 3.90, 0, 2.35, 0.31, 0.72, 0, 0.09, { wild: 0.03, tiltZ: 0.02 }); kit.relief(0, low + 3.90, 0.745, 3.2, 0.46, 0, 4);
      kit.block(-0.5, low + 4.42, 0, 1.25, 0.22, 0.55, 0, 0.08, { wild: 0.06 });
      site.solid(0, 0, 2.35, 0.72, 0, low + 3.6, low + 4.2);
      tools.wall(site, -5.4, 0, -2.1, 0, { y: g - 0.4, h: 2.3, thick: 0.7, ruin: 0.75 }); tools.wall(site, 2.1, 0, 4.6, 0, { y: g - 0.4, h: 1.7, thick: 0.7, ruin: 0.8 });
      paving(site, 0, 0, 2, 8, 0.75);
      kit.vine(1.7, low + 3.6, 0.72, 2.7, 0); kit.vine(-0.9, low + 3.6, 0.72, 1.3, 0); kit.vine(0.4, low + 3.6, 0.72, 0.9, 0);
    },
    snake: function (site) { statue(site, "snake", 0, 1.6, { deep: 0.10, scale: 1.1 }); paving(site, 0, 4.6, 3, 2, 0.6); },
    altar: function (site) {
      var kit = site.kit, g = site.ground(0, 0), i, a;
      /* Round stone with the sun, on three steps. */
      for (i = 0; i < 2; i++) kit.block(0, g - 0.10 + i * 0.30, 0, 2.5 - i * 0.55, 0.22, 2.5 - i * 0.55, 0, 0.07, { wild: 0.02, tone: 0.9 });
      site.solid(0, 0, 2.5, 2.5, 0, g - 1, g + 0.12); site.solid(0, 0, 1.95, 1.95, 0, g - 1, g + 0.42); site.solid(0, 0, 0.95, 0.95, 0.785, g - 1, g + 1.12);
      kit.pot(0, g + 0.40, 0, 1, [0.85, 0.82, 0.76], { mat: "mossy", bands: false, profile: [[0.001, 0], [1.12, 0], [1.16, 0.06], [1.16, 0.60], [1.10, 0.68], [0.92, 0.68], [0.90, 0.62], [0.55, 0.62], [0.52, 0.68], [0.34, 0.68], [0.30, 0.58], [0.001, 0.56]] });
      for (i = 0; i < 12; i++) { a = i * 0.5236; kit.block(Math.cos(a) * 0.73, g + 1.04, Math.sin(a) * 0.73, 0.13, 0.035, 0.05, -a, 0.02, { tone: 1.1 }); kit.relief(Math.sin(a) * 1.165, g + 0.73, Math.cos(a) * 1.165, 0.52, 0.46, a, 1); }
      [[-3.2, -1.2, 1.9], [3.1, -1.6, 1.2], [-2.9, 2.6, 0.8], [3.2, 2.4, 2.2]].forEach(function (p) {
        var y = site.ground(p[0], p[1]); kit.block(p[0], y + p[2] / 2 - 0.2, p[1], 0.32, p[2] / 2 + 0.2, 0.32, 0.3, 0.07, { wild: 0.06, lean: 0.1, tiltZ: (kit.r() - 0.5) * 0.16 }); site.solid(p[0], p[1], 0.32, 0.32, 0.3, y - 1, y + p[2]);
      });
      kit.pot(-1.5, g + 0.42, 1.1, 0.7, CLAY); kit.pot(1.4, g + 0.42, 1.3, 0.6, CLAY2, { broken: true });
    },
    /* Only the feet still stand; the statue lies before them. */
    fallen: function (site) {
      var y = site.ground(0.3, 1.6), s = 1.2;
      statue(site, "feet", 0, -1.6, { scale: s });
      Figures.put(site.kit, "torso", [0.25, y + 0.52, -1.35], { coarse: site.low, mat: "mossy", scale: s, rot: 0.14, tiltX: Math.PI / 2 - 0.02 - (site.ground(0.5, 3) - site.ground(0.2, 0)) * 0.3, tiltZ: 0.10 });
      site.solid(0.55, 1.35, 0.60, 1.55, 0.14, y - 1, y + 0.85);
      tools.rubble(site, 0, -0.3, 1.2, 5, 0.22);
    },
    pointer: function (site) { statue(site, "pointer", 0, 0, { deep: 0.05, scale: 1.2 }); paving(site, 0, 2.2, 3, 3, 0.6); offerings(site, -0.9, 1.5); },
    house: function (site) {
      var g = site.ground(0, 0) - 0.4, o = { y: g, h: 3.2, thick: 0.75, ruin: 0.55 };
      tools.wall(site, -3.2, -2.4, 3.2, -2.4, Object.assign({}, o, { ruin: 0.25, gaps: [{ at: 3.2, half: 0.5, h: 2.1 }] }));
      tools.wall(site, -3.2, 2.4, -3.2, -2.0, o); tools.wall(site, 3.2, -2.0, 3.2, 1.6, Object.assign({}, o, { ruin: 0.8 }));
      tools.wall(site, -3.2, 2.4, -1.0, 2.4, Object.assign({}, o, { ruin: 0.75 }));
      paving(site, 0, 0, 5, 4, 0.5); offerings(site, -2.2, -1.5);
      site.kit.vine(-1.8, g + 2.6, -2.0, 1.8, 0); site.kit.vine(1.7, g + 2.4, -2.0, 1.6, 0);
    }
  };

  function relic(site) {
    site.kit.stone = "mossy";
    FORMS[site.place.form](site);
    var r = site.place.clear;
    tools.rubble(site, 0, 0, r * 0.95, 5, 0.24);
    /* Growth comes in from the edge. */
    for (var i = 0; i < 9; i++) { var a = i * 0.7 + site.kit.r() * 0.5; tools.growth(site, Math.sin(a) * r * 0.85, Math.cos(a) * r * 0.85, 0.9, a % 6.283 < 0.7 || a % 6.283 > 5.6 ? 0 : 2, 0.62); }
  }

  InselAdventure.ForestRelics = { FORMS: FORMS };
  InselAdventure.SiteModels.relic = relic;
})(typeof window !== "undefined" ? window : globalThis);
