/**
 * Insel Adventure - mining rock faces, and cutting branches.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      terrain, waterDepthAt, groundH, scene, tire, writeEntry, rockNear, raisedFloorAt, controlHeading, places, S, parts, noiseBurst, sfx, gainRare,
      toast, refreshHUD, bumpChip, absHours, chipBurst
    } = game;


    /* ================= Rare finds, rock mining, new tools =================
       Rare bonus materials drop from smashed boulders and mined rock
       faces (about 8% per hammer hit). Rock faces never deform: crack
       marks deepen per spot, a worked-out spot yields little until it
       regenerates over game days. Bow, spear, sickle, trowel and
       machete join the belt (7/8/9, then Q cycles to trowel/machete);
       tall grass slows walking until cut, branches prune off living
       trees without felling them. */
    var mineSpots = [];
    var crackMeshes = new Map();
    var mineCooldownUntil = 0;
    function crackGeometry(spot) {
      var hits = Math.max(1, Math.min(10, spot.hits || 1));
      var rnd = InselAdventure.SeededRandom.source(Math.floor((spot.seed || 0.5) * 1e6) + 7);
      var pos = [];
      var branches = 2 + hits;
      for (var b = 0; b < branches; b++) {
        var ang = (b / branches) * Math.PI * 2 + rnd() * 0.7;
        var len = 0.25 + hits * 0.09 + rnd() * 0.2;
        var x = 0, y = 0, steps = 3 + Math.floor(rnd() * 3);
        for (var i = 0; i < steps; i++) {
          var nx = x + Math.cos(ang) * len / steps;
          var ny = y + Math.sin(ang) * len / steps;
          pos.push(x, y, 0, nx, ny, 0);
          if (hits >= 4 && rnd() < 0.55) {
            var bang = ang + (rnd() < 0.5 ? 0.8 : -0.8);
            pos.push(nx, ny, 0, nx + Math.cos(bang) * len * 0.35,
              ny + Math.sin(bang) * len * 0.35, 0);
          }
          x = nx; y = ny;
          ang += (rnd() - 0.5) * 0.55;
        }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      return geo;
    }
    function refreshCrack(spot) {
      var old = crackMeshes.get(spot);
      if (old) {
        scene.remove(old);
        old.geometry.dispose();
        old.material.dispose();
      }
      var mesh = new THREE.LineSegments(crackGeometry(spot),
        new THREE.LineBasicMaterial({ color: 0x1e1a16, transparent: true, opacity: 0.88 }));
      mesh.position.set(spot.x + (spot.nx || 0) * 0.07, spot.y,
        spot.z + (spot.nz || 0) * 0.07);
      mesh.rotation.y = Math.atan2(spot.nx || 0, spot.nz || 1);
      scene.add(mesh);
      crackMeshes.set(spot, mesh);
    }
    function refreshAllCracks() {
      crackMeshes.forEach(function (mesh) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      });
      crackMeshes.clear();
      mineSpots.forEach(refreshCrack);
    }
    /**
     * Exposed steep rock face in front of the player, or null.
     * Buildings, caves, ruins, wrecks, decks and vine rocks are
     * excluded, as are gentle slopes; swimming/climbing never mine.
     */
    function rockFaceHere() {
      if (S.swimming || S.diving || game.climbing.climb || S.resting || !S.grounded) return null;
      if (!S.tools[S.tools.equipped] || S.tools.equipped !== "hammer" && S.tools.equipped !== "pickaxe") return null;
      /* Veins and the fall of rock underground. */
      var work = S.tools.equipped === "pickaxe" && places.workHere(S.px, S.py, S.pz, controlHeading());
      if (work) return work;
      if (places.floorAt(S.px, S.pz, S.py + 0.2) !== null ||
          raisedFloorAt(S.px, S.pz, S.py + 0.2) !== null) return null;
      if (places.caveAt(S.px, S.pz, S.py) || parts.near(S.px, S.pz, 2.2)) return null;
      if (rockNear(S.px, S.pz, 2.0)) return null;
      if (waterDepthAt(S.px, S.pz) > 0.25) return null;
      var heading = controlHeading(), fx = Math.sin(heading), fz = Math.cos(heading);
      var h0 = groundH(S.px, S.pz);
      var hNear = groundH(S.px + fx * 1.6, S.pz + fz * 1.6);
      var hFar = groundH(S.px + fx * 4.2, S.pz + fz * 4.2);
      var grad = terrain.slopeVectorAt(S.px + fx * 2.2, S.pz + fz * 2.2);
      var gl = Math.hypot(grad.x, grad.z) || 1;
      var sample = {
        slopeAhead: (hFar - hNear) / 2.6,
        rise: hFar - h0,
        facing: (grad.x * fx + grad.z * fz) / gl,
        blocked: false, swimming: false, climbing: false, hammer: true
      };
      if (!InselAdventure.MiningRules.isRockFace(sample)) return null;
      return {
        x: S.px + fx * 1.7, y: S.py + 1.25, z: S.pz + fz * 1.7,
        nx: -fx, nz: -fz
      };
    }
    /** A blow at a vein or at the fall of rock in the great mine. */
    function strikeVein(face) {
      var now = absHours(), rules = InselAdventure.MiningRules;
      tire(1.8);
      sfx.smash();
      chipBurst(face.x, face.y, face.z, face.ore === "coal" ? 0x2a2624 : 0x8d8a80, 16, 3.0, 2.4);
      if (face.fall) {
        S.inv.stone += 1; S.totals.stone += 1;
        bumpChip("stone");
        if (places.clearFall(1)) { sfx.fell(); sfx.fanfare(); toast("Der letzte Brocken rollt weg. Der Stollen ist frei, kalte Luft zieht heraus!"); }
        else toast("+1 Stein — noch " + (face.left - 1) + (face.left === 2 ? " Schlag" : " Schläge") + ", dann ist der Stollen frei.");
      } else {
        var tired = rules.exhausted(rules.spotNear(mineSpots, face.x, face.y, face.z), now);
        var got = InselAdventure.MinePlan.yieldOf(face.ore, tired, Math.random(), Math.random());
        refreshCrack(rules.recordHit(mineSpots, face, now));
        if (got.stone) { S.inv.stone += 1; S.totals.stone += 1; bumpChip("stone"); }
        if (got.ore) gainRare(face.ore);
        else if (tired) toast("Diese Ader ist fast leer. In ein paar Tagen legt der Berg wieder etwas frei.");
        else toast(got.stone ? "+1 Stein — nur taubes Gestein, schlag weiter." : "Nur Splitter, schlag weiter.");
      }
      refreshHUD();
      game.saving.saveGame("action");
    }
    function mineRock(face) {
      if (!face) return;
      if (performance.now() < mineCooldownUntil) return;
      if (S.stamina < 4) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      mineCooldownUntil = performance.now() + 900;
      game.work.beginAction("smash", { x: face.x, z: face.z, r: 0.4, stay: true }, function () {
        if (face.ore || face.fall) { strikeVein(face); return; }
        var now = absHours(), pickaxe = S.tools.equipped === "pickaxe";
        var spot = InselAdventure.MiningRules.spotNear(mineSpots, face.x, face.y, face.z);
        var result = InselAdventure.MiningRules.yieldFor(spot, now, Math.random(), Math.random());
        /* The point of a pickaxe breaks more loose than a hammer. */
        if (pickaxe && result.stone > 0) result.stone += 1;
        spot = InselAdventure.MiningRules.recordHit(mineSpots, face, now);
        refreshCrack(spot);
        tire(2.2);
        sfx.smash();
        chipBurst(face.x, face.y, face.z, 0x8d8a80, 16, 3.2, 2.6);
        chipBurst(face.x, face.y, face.z, 0xcbbfa8, 8, 1.6, 1.2);
        if (result.stone > 0) {
          S.inv.stone += result.stone;
          S.totals.stone += result.stone;
          bumpChip("stone");
        }
        var tired = InselAdventure.MiningRules.exhausted(spot, now);
        if (result.rare) {
          gainRare(result.rare);
          if (result.stone > 0) {
            setTimeout(function () {
              toast("Dazu +" + result.stone + " Stein aus der Felswand.");
            }, 2600);
          }
        } else if (result.exhausted || tired) {
          toast((result.stone > 0 ? "+" + result.stone + " Stein — " : "") +
            "diese Stelle ist ausgelaugt. Die Risse zeigen es: Hier gibt es " +
            "kaum noch etwas, bis sich der Fels in ein paar Tagen erholt. " +
            "Suche dir eine andere Felswand.");
        } else {
          toast("+" + result.stone + " Stein — Felsen abgebaut. " +
            "Die Risse an der Wand werden tiefer.");
        }
        refreshHUD();
        game.saving.saveGame("action");
      });
    }

    /* Tall grass itself lives in tall-grass.js (fields that can be
       mown, cut state and regrowth); sickle and machete are registered
       in TallGrass.TOOLS and yield grass tufts when cutting. */
    /* ---------- Pruning branches ---------- */
    var pruneCuts = {};
    function pruneLeft(tree) {
      return InselAdventure.GrowthRules.pruneLeft(pruneCuts[game.felling.felledKey(tree)], absHours());
    }
    function refreshPruneVisual(tree) {
      if (!tree || tree.streamed || !tree.entries) return;
      var active = InselAdventure.GrowthRules.PRUNE_MAX - pruneLeft(tree);
      var factor = 1 - 0.08 * active;
      tree.entries.forEach(function (e) {
        if (!/canopy|frond|pine/i.test(e.part)) return;
        if (!e._pruneOrig) e._pruneOrig = [e.sx, e.sy, e.sz];
        e.sx = e._pruneOrig[0] * factor;
        e.sy = e._pruneOrig[1] * (1 - 0.04 * active);
        e.sz = e._pruneOrig[2] * factor;
        if (e.mesh && !tree.felled) writeEntry(e, 1);
      });
    }
    function pruneBranches(tree) {
      if (!tree || tree.felled) return;
      if (pruneLeft(tree) < 1) {
        toast(tree.label + " ist schon ausgelichtet — die Äste wachsen in ein paar Tagen nach.");
        sfx.denied();
        return;
      }
      if (S.stamina < 3) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      game.work.beginAction("swing", { x: tree.x, z: tree.z, r: game.felling.trunkRadiusOf(tree) }, function () {
        if (tree.felled || pruneLeft(tree) < 1) return;
        var key = game.felling.felledKey(tree);
        (pruneCuts[key] = pruneCuts[key] || []).push(absHours());
        refreshPruneVisual(tree);
        tire(2);
        var branches = InselAdventure.GrowthRules.PRUNE_BRANCHES;
        S.inv.branch = (S.inv.branch || 0) + branches;
        bumpChip("branch");
        noiseBurst(0.18, 2400, 0.16);
        chipBurst(tree.x, groundH(tree.x, tree.z) + 2.2, tree.z, 0x6fae4e, 14, 2.0, 1.4);
        var left = pruneLeft(tree);
        toast("+" + branches + " Äste von " + tree.label + " abgeschnitten, ohne ihn zu fällen" +
          (left > 0 ? " — noch " + left + (left === 1 ? " Mal" : " Mal") + " möglich."
            : " — jetzt ist er ausgelichtet, die Äste wachsen nach."));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }

    return {
      get mineSpots() { return mineSpots; }, set mineSpots(value) { mineSpots = value; }, refreshAllCracks, rockFaceHere, mineRock,
      get pruneCuts() { return pruneCuts; }, set pruneCuts(value) { pruneCuts = value; }, pruneLeft, pruneBranches
    };
  }

  InselAdventure.RockWork = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.RockWork;
})(typeof window !== "undefined" ? window : globalThis);
