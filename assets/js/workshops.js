/**
 * Insel Adventure - the places something is made at: furnace, charcoal kiln,
 * forge, smokehouse and salt pan.
 *
 * Numbers are in data/buildings.js, names in lang/, the look in assets/models. A new
 * place needs a line in both tables of data/buildings.js, its names and a model;
 * building, fire and smoke, finding, saving, loading and the map follow from that.
 *
 * Parts of a model known here (all may be missing): fire, light and smoke say where
 * those are; bellows pump and hanging sways while it is hot.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /* Three tongues of a fire of size 1: x, y, z of the middle, radius, height, colour. */
  var FLAMES = [[0, 0.425, 0, 0.34, 0.85, 0xf59a23], [-0.22, 0.32, 0.05, 0.22, 0.6, 0xff7a1e], [0.22, 0.35, 0.02, 0.24, 0.66, 0xffd23e]];
  var SEEN = 160;   // metres; further off no flames, smoke and light

  /**
   * game: { S, groundH, groundBaseY, models, isNight, raise(made, list, radius) }.
   * Returns the workshops of one game.
   */
  function create(THREE, game) {
    var TABLE = InselAdventure.Catalogs.workshops, KINDS = Object.keys(TABLE), Rules = InselAdventure.FurnaceRules;
    var S = game.S, groundH = game.groundH, groundBaseY = game.groundBaseY, models = game.models, isNight = game.isNight;
    var lists = {}, shapes = {};
    KINDS.forEach(function (kind) { lists[kind] = []; });

    function flames() {
      shapes.flames = shapes.flames || FLAMES.map(function (f) {
        return [new THREE.ConeGeometry(f[3], f[4], 9), new THREE.MeshStandardMaterial({ color: f[5], roughness: 1, emissive: f[5], emissiveIntensity: 1.6, transparent: true, opacity: 0.9 })];
      });
      var group = new THREE.Group();
      FLAMES.forEach(function (f, i) {
        var cone = new THREE.Mesh(shapes.flames[i][0], shapes.flames[i][1]);
        cone.position.set(f[0], f[1], f[2]);
        group.add(cone);
      });
      return group;
    }
    function clouds(smoke) {
      var group = new THREE.Group(), shape = new THREE.SphereGeometry(smoke.size, 10, 8);
      for (var i = 0; i < smoke.count; i++) {
        group.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: smoke.color, roughness: 1, transparent: true, opacity: smoke.dense })));
      }
      return group;
    }
    /** Hang something that only shows while it is hot on a part of the model, if there is one. */
    function hang(made, part, thing) {
      var at = made.part(part);
      if (!at) return null;
      thing.visible = false;
      at.add(thing);
      return thing;
    }
    /** The front (+z) faces the player who built it. heat: seconds it stays hot. */
    function model(kind, x, z, rotY, heat) {
      var row = TABLE[kind], y = groundH(x, z), made = models.make(kind, y - groundBaseY(x, z, row.collider + 0.2));
      made.group.position.set(x, y, z);
      made.group.rotation.y = rotY;
      var fire = made.part("fire"), burning = hang(made, "fire", flames()), smoke = row.smoke ? hang(made, "smoke", clouds(row.smoke)) : null;
      if (burning) burning.scale.setScalar(fire.userData.size || 1);
      var light = new THREE.PointLight(0xff8c3a, 0, row.fire.range, 1.7);
      (made.part("light") || made.group).add(light);
      /* Each place glows for itself. */
      var glowing = Object.keys(row.fire.glow).map(function (name) {
        var own = null;
        made.part(name).traverse(function (o) { if (o.isMesh) own = o.material = own || o.material.clone(); });
        return { material: own, hot: row.fire.glow[name][0], cold: row.fire.glow[name][1] };
      });
      var place = { x: x, z: z, rot: rotY, group: made.group, kind: kind, light: light, flames: burning, smoke: smoke, glowing: glowing,
        bellows: made.part("bellows"), hanging: made.part("hanging"), heatUntil: heat > 0 ? S.playTime + heat : 0 };
      glow(place);
      return place;
    }
    /** Glow, flames, smoke and moving parts of one place in step with its heat. */
    function glow(f) {
      var row = TABLE[f.kind], hot = S.playTime < f.heatUntil, seen = hot && Math.hypot(f.x - S.px, f.z - S.pz) <= SEEN;
      var flicker = 0.82 + 0.18 * Math.sin(S.playTime * 11 + f.x) * Math.sin(S.playTime * 7.3 + f.z);
      f.glowing.forEach(function (part) { part.material.emissiveIntensity = hot ? part.hot * flicker : part.cold; });
      f.light.intensity = seen ? row.fire.light[isNight() ? 1 : 0] * flicker : 0;
      if (f.flames) {
        f.flames.visible = seen;
        f.flames.scale.y = f.flames.scale.x * flicker;
      }
      if (f.bellows) f.bellows.scale.y = seen ? 1 + 0.28 * Math.sin(S.playTime * 3.4) : 1;
      if (f.hanging) f.hanging.rotation.z = seen ? 0.03 * Math.sin(S.playTime * 1.7 + f.x) : 0;
      if (!f.smoke) return;
      f.smoke.visible = seen;
      if (seen) f.smoke.children.forEach(function (cloud, i) {
        var phase = (S.playTime * 0.16 + i / row.smoke.count) % 1, scale = 0.7 + phase * 1.7, drift = row.smoke.drift * phase;
        cloud.position.set(Math.sin(phase * 5 + f.x) * drift, phase * row.smoke.rise, Math.cos(phase * 4 + f.z) * drift * 0.85);
        cloud.scale.set(scale, scale * 0.8, scale);
        cloud.material.opacity = row.smoke.dense * (1 - phase);
      });
    }

    function build(kind, x, z, rot, heat) {
      return game.raise(model(kind, x, z, rot, heat || 0), lists[kind], TABLE[kind].collider);
    }
    function each(work) {
      KINDS.forEach(function (kind) { lists[kind].forEach(function (place) { work(place, TABLE[kind], kind); }); });
    }
    /** The nearest place of a kind within reach of the player, or null. */
    function near(kind) {
      var best = null, bestD = TABLE[kind].reach;
      lists[kind].forEach(function (f) {
        var d = Math.hypot(f.x - S.px, f.z - S.pz);
        if (d < bestD) { bestD = d; best = f; }
      });
      return best;
    }
    return {
      KINDS: KINDS,
      TABLE: TABLE,
      lists: lists,
      model: function (kind, x, z, rot) { return model(kind, x, z, rot, 0); },
      build: build,
      each: each,
      near: near,
      all: function () { return /** @type {any[]} */ ([]).concat.apply([], KINDS.map(function (kind) { return lists[kind]; })); },
      count: function () { return KINDS.reduce(function (n, kind) { return n + lists[kind].length; }, 0); },
      /** Work heats the place it is done at; it stays hot a while after. */
      heat: function (product) {
        KINDS.forEach(function (kind) {
          var /** @type {any} */ place = TABLE[kind].makes.indexOf(product) >= 0 && near(kind);
          if (place) place.heatUntil = S.playTime + Rules.HEAT_SECONDS;
        });
      },
      /** Is a hot one that gives warmth this close to the player? */
      warms: function (reach) {
        return KINDS.some(function (kind) {
          return TABLE[kind].warms && lists[kind].some(function (f) {
            return S.playTime < f.heatUntil && Math.hypot(f.x - S.px, f.z - S.pz) < reach;
          });
        });
      },
      update: function () { KINDS.forEach(function (kind) { lists[kind].forEach(glow); }); },
      /** { furnaces: [[x, z, rotation, seconds of heat left]], kilns: ... } */
      serialize: function () {
        var saved = {};
        KINDS.forEach(function (kind) {
          saved[TABLE[kind].list] = lists[kind].map(function (f) {
            var entry = Rules.serializeFurnace(f, S.playTime);
            return [Math.round(entry[0] * 10) / 10, Math.round(entry[1] * 10) / 10, Math.round(entry[2] * 1000) / 1000, entry[3]];
          });
        });
        return saved;
      },
      /** Builds what a save holds; raiseOne(kind, x, z, rot, heat) decides about each. */
      restore: function (saved, raiseOne) {
        KINDS.forEach(function (kind) {
          Rules.normalizeFurnaces(saved[TABLE[kind].list]).forEach(function (f) { raiseOne(kind, f.x, f.z, f.rot, f.heat); });
        });
      },
      reset: function (remove) { each(remove); KINDS.forEach(function (kind) { lists[kind].length = 0; }); }
    };
  }

  InselAdventure.Workshops = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Workshops;
})(typeof window !== "undefined" ? window : globalThis);
