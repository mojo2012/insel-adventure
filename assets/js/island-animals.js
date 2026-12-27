/**
 * Insel Adventure - the animals of this island: where they live, drink and may walk.
 *
 * Deer, boars, monkeys, iguanas, macaws and wild horse herds on the meadows by the
 * rivers, sharks, mantas and turtles in the sea (wildlife.js). The horses are only there
 * to be met: very shy, they graze, trot to the bank to drink and gallop off when startled.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(THREE, game) {
    var {
      scene, models, S, terrain, groundH, instancing, rockNear, places, cliffs, quality
    } = game;

    var animalVoices = {
      deerAlarm: function (v) { game.sound.tone(520, 0.22, "sawtooth", 260, 0.10 * v); game.sound.noiseBurst(0.12, 900, 0.10 * v); },
      boar: function (v) { [0, 160, 300].forEach(function (at) { setTimeout(function () { game.sound.noiseBurst(0.10, 240, 0.35 * v); game.sound.tone(95, 0.09, "sawtooth", 70, 0.09 * v); }, at); }); },
      boarAlarm: function (v) { game.sound.tone(420, 0.35, "sawtooth", 180, 0.09 * v); game.sound.noiseBurst(0.3, 500, 0.2 * v); },
      monkey: function (v) { [0, 130, 250].forEach(function (at) { setTimeout(function () { game.sound.tone(880, 0.10, "sine", 1250, 0.07 * v); }, at); }); },
      monkeyAlarm: function (v) { [0, 90, 180, 270, 360].forEach(function (at) { setTimeout(function () { game.sound.tone(1300, 0.08, "triangle", 900, 0.09 * v); }, at); }); },
      iguanaAlarm: function (v) { game.sound.noiseBurst(0.25, 2600, 0.12 * v); },
      macaw: function (v) { [0, 260].forEach(function (at) { setTimeout(function () { game.sound.tone(760, 0.2, "sawtooth", 540, 0.045 * v); game.sound.noiseBurst(0.18, 1700, 0.12 * v); }, at); }); },
      /* A soft blow through the nostrils now and then. */
      horse: function (v) { game.sound.noiseBurst(0.28, 700, 0.16 * v); game.sound.tone(140, 0.2, "triangle", 90, 0.05 * v); },
      /* The alarm whinny when the herd bolts. */
      horseAlarm: function (v) {
        [0, 90, 180, 270, 360, 460].forEach(function (at, i) {
          setTimeout(function () { game.sound.tone(980 - i * 85, 0.11, "sawtooth", 820 - i * 85, 0.055 * v); }, at);
        });
        game.sound.noiseBurst(0.3, 900, 0.10 * v);
      },
      hoof: function (v) { game.sound.noiseBurst(0.07, 320, 0.30 * v); game.sound.tone(72, 0.07, "sine", 48, 0.16 * v); }
    };
    var hunt = new InselAdventure.Hunt();
    var wildlife = InselAdventure.Wildlife.create(THREE, {
      models,
      ground: groundH,
      depth: function (x, z) {
        var ship = terrain.places.find("ship")[0];
        if (ship && Math.hypot(x - ship.x, z - ship.z) < 15 || instancing.rockWithin(x, z, 1.4)) return 0;
        return terrain.waterDepthAt(x, z);
      },
      spot: function (x, z) {
        var river = terrain.riverInfo(x, z);
        return {
          height: groundH(x, z), slope: terrain.slopeAt(x, z), shore: terrain.shoreDistance(x, z), forest: terrain.forestMaskAt(x, z),
          water: terrain.waterDepthAt(x, z) > 0.05,
          /* Metres from the river bank, and how damp the ground is: together
             they say whether a meadow suits a horse herd. */
          river: river && !river.dry ? Math.max(0, river.dist - 6 * river.width) : 999,
          moisture: terrain.moistureAt(x, z)
        };
      },
      /* The place at the bank where a herd drinks: shallow edge, gentle
         ground, no rock in the way, facing the deeper water. */
      drinkSpot: function (pasture) {
        var best = null, bestScore = Infinity;
        /* Shallow and gentle first; if the bank offers nothing like that, a
           second, wider pass takes deeper water further away, so a meadow
           does not stay without its herd over a steep bank. */
        for (var pass = 0; pass < 2 && !best; pass++) {
          var mostRing = pass ? 135 : 100, mostDepth = pass ? 0.55 : 0.30, leastGround = pass ? 0.15 : 0.4;
          for (var ring = 6; ring <= mostRing; ring += 5) {
            for (var i = 0; i < 28; i++) {
              var a = i / 28 * Math.PI * 2 + ring * 0.37, x = pasture.x + Math.cos(a) * ring, z = pasture.z + Math.sin(a) * ring;
              var depth = terrain.waterDepthAt(x, z);
              if (depth < 0.02 || depth > mostDepth || groundH(x, z) < leastGround) continue;
              var slope = terrain.slopeAt(x, z);
              if (slope > 0.55 || rockNear(x, z, 0.9)) continue;
              var score = ring + depth * 45 + slope * 22;
              if (score < bestScore) { bestScore = score; best = { x: x, z: z, depth: depth, face: 0 }; }
            }
            if (best && ring > bestScore + 12) break;
          }
        }
        if (!best) return null;
        var gx = terrain.waterDepthAt(best.x + 2.5, best.z) - terrain.waterDepthAt(best.x - 2.5, best.z);
        var gz = terrain.waterDepthAt(best.x, best.z + 2.5) - terrain.waterDepthAt(best.x, best.z - 2.5);
        best.face = Math.atan2(gx, gz);
        return best;
      },
      onSee: function (kind) {
        if (kind !== "horse" || S.mode !== "playing") return;
        game.logbook.recordDiscovery("milestone", "horses", phrase("logbook.milestones.horses"));
        game.hud.toast(phrase("game.wildHorsesMeadowThey"));
      },
      passable: function (x, z, animal) {
        var rules = animal.rules, free = true, h = groundH(x, z);
        if (h < 0.5 || terrain.waterDepthAt(x, z) > 0.25 || terrain.slopeAt(x, z) > rules.slope && Math.abs(h - groundH(animal.x, animal.z)) > 0.02) return false;
        if (!places.boxes.open(x, h + 0.75, z, rules.radius) || rockNear(x, z, rules.radius) || cliffs.crags.covers(x, z, h, rules.radius)) return false;
        if (game.huts.some(function (hut) { return Math.hypot(hut.x - x, hut.z - z) < 5.5; })) return false;
        /* Something solid is only in the way when the step leads further into it. */
        instancing.collisionGrid.near(x, z, function (c) {
          if (c.soft || !free) return;
          var d = InselAdventure.CollisionGrid.distance(c, x, z);
          if (d < rules.radius && d < InselAdventure.CollisionGrid.distance(c, animal.x, animal.z)) free = false;
        });
        return free;
      },
      homes: animalHomes(),
      missing: function (key) { return hunt.missing(key, game.absHours()); },
      quality: quality,
      sound: function (voice, distance) {
        if (S.mode === "playing" && distance < 70 && animalVoices[voice]) animalVoices[voice](Math.pow(1 - distance / 70, 1.6));
      }
    });
    scene.add(wildlife.group);
    wildlife.prepare();
    /** Some places are never without their animals. */
    function animalHomes() {
      var list = [];
      function add(kind, site, x, z, count) {
        var place = terrain.places.find(site)[0];
        if (place) list.push({ kind: kind, x: place.x + x * place.uz + z * place.ux, z: place.z - x * place.ux + z * place.uz, count: count });
      }
      add("monkey", "temple", 14, 24, 5); add("macaw", "temple", -10, 8, 4); add("iguana", "village", 15, 12, 3); add("deer", "temple", -30, 34, 4);
      add("shark", "ship", 26, 24, 3); add("turtle", "village", -34, 78, 2); add("manta", "ship", -46, 38, 2);
      return list;
    }
    return {
      wildlife, hunt
    };
  }

  InselAdventure.IslandAnimals = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
