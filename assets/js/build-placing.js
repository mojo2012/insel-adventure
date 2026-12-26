/**
 * Insel Adventure - where a building may stand.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      riverInfo, waterLevelAt, coastDist, groundH, groundSlope, tire, collisionGrid, forestStreamer, boulders, wrecks, rockArches, rockNear,
      bridgeNear, places, S, workshops, parts, BUILDINGS, TOOLS, sfx, costText, canAfford, payCost, equipTool, crafting, toast, buildMenu,
      stopPlacing, refreshHUD
    } = game;


    var BUILD_DIST = { fire: 4.6, mat: 3.4, bed: 4.4, cabinet: 4.2, chest: 2.8, well: 5.4, furnace: 5.0, kiln: 5.6, forge: 5.8, smokehouse: 5.4, saltPan: 5.2 };
    var BUILD_RADIUS = { fire: 1.6, mat: 1.7, bed: 2.0, cabinet: 1.6, chest: 1.0, hut: 5.6, house: 7.2, well: 2.1, furnace: 1.9, kiln: 2.2, forge: 2.4, smokehouse: 2.1, saltPan: 2.0 };
    function buildSpot(key) {
      var inside = InselAdventure.Catalogs.buildings[key] && ["mat", "bed", "chest", "cabinet"].indexOf(key) >= 0 && floorSpot(key);
      if (inside) return inside;
      var fx = Math.sin(S.face), fz = Math.cos(S.face);
      var dist = BUILD_DIST[key] || 4.6;
      return { x: S.px + fx * dist, z: S.pz + fz * dist };
    }
    /** Place for furniture on the floor of a base, in line with its walls; null outside. */
    function floorSpot(key) {
      var deck = parts.deckAt(S.px, S.pz, S.py);
      if (!deck) return null;
      var quarter = Math.PI / 2, size = key === "mat" ? [0.7, 1.25] : key === "bed" ? [0.9, 1.5] : key === "chest" ? [0.65, 0.42] : [1.0, 0.5];
      var rot = deck.base.rot + Math.round((S.face + Math.PI - deck.base.rot) / quarter) * quarter, c = Math.cos(rot), sn = Math.sin(rot), spot = null, walled = null;
      function fits(spot) {
        for (var n = 0; n < 9; n++) {
          var lx = (n % 3 - 1) * size[0], lz = (Math.floor(n / 3) - 1) * size[1], x = spot.x + lx * c + lz * sn, z = spot.z - lx * sn + lz * c, there = parts.deckAt(x, z, deck.y);
          if (!there || there.base !== deck.base || !places.boxes.open(x, deck.y + 0.3, z, 0.02) || !places.boxes.open(x, deck.y + 1.2, z, 0.02)) return false;
        }
        return !game.pits.anyNear(game.mats.concat(game.beds, game.cabinets).filter(function (f) { return f.y != null && Math.abs(f.y - deck.y) < 1; }), spot, key === "chest" ? 1.35 : key === "cabinet" ? 1.5 : 1.8);
      }
      for (var d = 2.2; d >= (key === "cabinet" || key === "chest" ? 1.1 : 0); d -= 0.2) {
        spot = { x: S.px + Math.sin(S.face) * d, z: S.pz + Math.cos(S.face) * d, y: deck.y, rot: rot };
        spot.free = fits(spot);
        var place = key === "bed" ? withFreeSide(spot, fits) : spot.free && spot;
        if (place) return place;
        if (spot.walled) walled = walled || spot;
      }
      return walled || spot;
    }
    /** The place for a bed, moved up to the wall beside it if only then one can get out on the other side; else null. */
    function withFreeSide(spot, fits) {
      for (var n = 0; n < 9; n++) {
        var move = Math.ceil(n / 2) * 0.12 * (n % 2 ? 1 : -1);
        var at = Object.assign({}, spot, { free: true, x: spot.x + Math.cos(spot.rot) * move, z: spot.z - Math.sin(spot.rot) * move });
        if (!(move ? fits(at) : spot.free)) continue;
        if (game.resting.canGetOut(at, "bed")) return at;
        spot.walled = true; spot.free = false;
      }
      return null;
    }
    function spotValid(spot, key) {
      if (spot.y != null) return spot.free;
      if (parts.near(spot.x, spot.z, (BUILD_RADIUS[key] || 2) + 0.3)) return false;
      if (coastDist(spot.x, spot.z) > 0.995) return false;
      var radius = BUILD_RADIUS[key] || 2;
      var h = groundH(spot.x, spot.z);
      if (h < waterLevelAt(spot.x, spot.z) + 0.45) return false;
      var ri = riverInfo(spot.x, spot.z);
      if (ri && !ri.dry && ri.dist < radius + 4) return false;
      /* Footprint: level enough and on land everywhere. */
      var minH = h, maxH = h;
      for (var a = 0; a < 8; a++) {
        var sx = spot.x + Math.cos(a * Math.PI / 4) * radius * 0.85;
        var sz = spot.z + Math.sin(a * Math.PI / 4) * radius * 0.85;
        var sh = groundH(sx, sz);
        if (sh < waterLevelAt(sx, sz) + 0.4) return false;
        if (sh < minH) minH = sh;
        if (sh > maxH) maxH = sh;
      }
      if (maxH - minH > 1.5) return false;
      if (groundSlope(spot.x, spot.z) > 0.72) return false;
      if (forestStreamer.hasTreeWithin(spot.x, spot.z, radius + 1.1)) return false;
      /* Do not build into other buildings, holes, rocks or trees. */
      if (rockNear(spot.x, spot.z, radius + 0.6) || game.crags.near(spot.x, spot.z, radius + 0.6) || rockArches.at(spot.x, spot.z, radius) || bridgeNear(spot.x, spot.z, radius)) return false;
      var i;
      if (game.pits.anyNear(game.campfires, spot, radius + 2.2)) return false;
      for (i = 0; i < game.huts.length; i++) {
        if (Math.hypot(spot.x - game.huts[i].x, spot.z - game.huts[i].z) < radius + Math.max(game.huts[i].w, game.huts[i].d) * 0.62) return false;
      }
      if (game.pits.anyNear(game.mats, spot, radius + 1.8)) return false;
      if (game.pits.anyNear(game.beds, spot, radius + 2.2)) return false;
      /* A filled-in patch is just loose earth, no obstacle to build on. */
      if (game.pits.anyNear(game.holes.filter(function (h) {
        return !InselAdventure.PitRules.isPatch(h);
      }), spot, radius + 1.6)) return false;
      if (game.pits.anyNear(game.wells, spot, radius + 2.1)) return false;
      if (workshops.KINDS.some(function (kind) { return game.pits.anyNear(workshops.lists[kind], spot, radius + workshops.TABLE[kind].room); })) return false;
      if (game.pits.anyNear(game.cabinets, spot, radius + 1.9)) return false;
      for (i = 0; i < boulders.length; i++) {
        if (boulders[i].hitsLeft > 0 &&
            Math.hypot(spot.x - boulders[i].x, spot.z - boulders[i].z) <
              radius + boulders[i].s + 0.6) return false;
      }
      if (crafting.activeBuild &&
          Math.hypot(spot.x - crafting.activeBuild.x, spot.z - crafting.activeBuild.z) <
            radius + (BUILD_RADIUS[crafting.activeBuild.key] || 2)) return false;
      /* Lying trees do not count: building clears them away. */
      var blocked = wrecks.some(function (w) { return Math.hypot(spot.x - w.x, spot.z - w.z) < radius + 4.8; });
      collisionGrid.near(spot.x, spot.z, function (c) {
        if (!c.built && !c.soft && !c.fallen &&
            InselAdventure.CollisionGrid.distance(c, spot.x, spot.z) < radius - c.r * 0.3) blocked = true;
      });
      return !blocked;
    }
    function tryBuild(key) {
      if (S.mode !== "playing" || S.sleeping) return;
      var b = BUILDINGS[key];
      if (crafting.activeBuild) {
        toast("Es wird schon gebaut: " + BUILDINGS[crafting.activeBuild.key].label +
          ". Große Bauten gehen nur einzeln — warte, bis die Baustelle fertig ist, oder brich sie links ab.");
        sfx.denied();
        return;
      }
      var missingTools = [];
      if (b.hammer && !S.tools.hammer) missingTools.push("Hammer (" + costText(TOOLS.hammer.cost) + ")");
      if (b.shovel && !S.tools.shovel) missingTools.push("Schaufel (" + costText(TOOLS.shovel.cost) + ")");
      if (missingTools.length) {
        toast("Für " + b.one +
          " brauchst du noch: " + missingTools.join(" und ") +
          ". Stelle die Werkzeuge im Reiter „Werkzeuge“ her.");
        sfx.denied();
        buildMenu.refreshBuildPanel();
        return;
      }
      if (!canAfford(b.cost)) {
        toast("Dir fehlt noch Material für " + b.label + " (" + costText(b.cost) + ").");
        sfx.denied();
        return;
      }
      var spot = buildSpot(key);
      if (!spotValid(spot, key)) {
        toast(spot.walled ? "Neben dem Bett muss eine Längsseite zum Aussteigen frei bleiben." : spot.y != null ? "Hier ist zu wenig Platz auf dem Boden. Ein Bett braucht zwei Felder." : "Hier geht es nicht — suche dir einen ebeneren Platz an Land, ohne Kliffwand und ohne Bäume im Weg.");
        sfx.denied();
        return;
      }
      payCost(b.cost);
      game.felling.clearFelledTrees(spot.x, spot.z, (BUILD_RADIUS[key] || 2) + 0.4);
      forestStreamer.addExclusion(spot.x, spot.z,
        b.clear);
      var rotToPlayer = spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z);
      crafting.startLargeBuild(key, spot, rotToPlayer);
      if (b.hammer) {
        equipTool("hammer", false);
        game.work.beginAction("build", { x: spot.x, z: spot.z, r: Math.max(0.9, (BUILD_RADIUS[key] || 2) * 0.82) });
        tire(4);
      }
      sfx.build();
      toast("Baustelle begonnen: " + b.label + " (" + b.buildTime +
        " Sekunden). Fortschritt links über dem Werkzeuggürtel — abbrechen geht dort auch.");
      stopPlacing();
      refreshHUD();
      game.saving.saveGame("action");
    }

    return {
      BUILD_RADIUS, buildSpot, floorSpot, spotValid, tryBuild
    };
  }

  InselAdventure.BuildPlacing = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.BuildPlacing;
})(typeof window !== "undefined" ? window : globalThis);
