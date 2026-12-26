/**
 * Insel Adventure - what lies about to be gathered, and where it is strewn.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      mulberry, config, terrain, D, H, LAKES, VOLCANO, SPAWN, LANDMARKS, coastRadius, islandPoint, moisture, riverInfo, coastDist, inLake, groundH,
      groundSlope, groundBaseY, siteTaken, qEuler, addInstance, writeEntry, LEAF_COLS, ROCK_COLS, pick, treeRegistry, pruneInlandPalms, thinTrees,
      fruitTrees, boulders, stoneFields, stoneStats, stoneRng, stoneFieldPoint, withStoneRng, trailDist, landmarkDist
    } = game;

    /* ================= Resource nodes =================
       Spread over the whole island so food, wood and stone can be found inland too. */
    var ITEMS = InselAdventure.Catalogs.items;
    var nodes = [], nodeCells = {};
    function addNode(type, x, z) {
      if (terrain.waterDepthAt(x, z) > 0.2 || siteTaken(x, z)) return;
      var refs = [], bushes = [];
      var k, ref;
      /* Sizes are close to life; grass keeps off the piles (see nodeCovers). */
      if (type === "coconut") {
        for (k = 0; k < 3; k++) {
          ref = { kind: "all" }; refs.push(ref);
          var cx2 = x + (game.rng() - 0.5) * 0.9, cz2 = z + (game.rng() - 0.5) * 0.9;
          addInstance("coconut", cx2, groundH(cx2, cz2) + 0.10, cz2,
            qEuler(1.35, game.rng() * 6.283, 0.3 * k), 1.05, 1.05, 1.05, k ? 0x8a6a42 : 0x86a044, ref);
        }
      } else if (type === "berry") {
        for (k = 0; k < 2; k++) {
          ref = { kind: "bush", entry: null }; refs.push(ref); bushes.push(ref);
          var rad = 0.78 + game.rng() * 0.3;
          var bx2 = x + (game.rng() - 0.5) * 0.8, bz2 = z + (game.rng() - 0.5) * 0.8;
          addInstance("shrub", bx2, groundH(bx2, bz2) + rad * 0.62, bz2,
            qEuler(game.rng() * 0.2 - 0.1, game.rng() * 3, game.rng() * 0.2 - 0.1), rad, rad * 0.85, rad, pick(LEAF_COLS), ref);
        }
        for (k = 0; k < 10; k++) {
          ref = { kind: "berries" }; refs.push(ref);
          var a = game.rng() * Math.PI * 2, rr = 0.55 + game.rng() * 0.5;
          /* On the outside of the foliage, in the upper half. */
          var bush = bushes[k % 2].entry, high = game.rng() * 0.75, flat = Math.sqrt(1 - high * high) * bush.sx * (0.86 + (rr - 0.55) * 0.24);
          addInstance("berry", bush.x + Math.cos(a) * flat, bush.y + high * bush.sy * 0.95, bush.z + Math.sin(a) * flat,
            qEuler(0, a, 0), 1.25, 1.25, 1.25, null, ref);
        }
      } else if (type === "wood") {
        var baseRot = game.rng() * Math.PI * 2;
        [[0, 0.06, -0.17, 0.10, 1.25], [0.10, 0.06, 0.03, -0.12, 1.2], [-0.05, 0.06, 0.21, 0.16, 1.1], [0.03, 0.15, -0.07, -0.20, 1.2], [0, 0.15, 0.12, 0.24, 1.05], [0.04, 0.23, 0.02, 0.02, 1]].forEach(function (cfg) {
          ref = { kind: "all" }; refs.push(ref);
          var ca = Math.cos(baseRot), sa = Math.sin(baseRot);
          var lx2 = x + cfg[0] * ca - cfg[2] * sa, lz2 = z + cfg[0] * sa + cfg[2] * ca;
          addInstance("log", lx2, groundH(lx2, lz2) + cfg[1], lz2,
            qEuler(cfg[3] * 1.2 + (cfg[4] === 1.2 ? Math.PI : 0), -baseRot - cfg[3], 0), cfg[4], cfg[4], cfg[4], null, ref);
        });
      } else {
        for (k = 0; k < 4; k++) {
          ref = { kind: "all" }; refs.push(ref);
          var s = 0.11 + game.rng() * 0.11;
          var rx2 = x + (game.rng() - 0.5) * 0.75, rz2 = z + (game.rng() - 0.5) * 0.75;
          addInstance("rock", rx2, groundBaseY(rx2, rz2, s * 0.6) + s * 0.34, rz2,
            qEuler(game.rng() * 3, game.rng() * 3, game.rng() * 3), s, s * 0.8, s, pick(ROCK_COLS), ref);
        }
      }
      var cell = Math.floor(x / 4) + "," + Math.floor(z / 4);
      (nodeCells[cell] = nodeCells[cell] || []).push(x, z);
      nodes.push({ type: type, x: x, z: z, refs: refs, available: true, timer: 0 });
    }
    /** Is this spot covered by a pile of things to gather? */
    function nodeCovers(x, z) {
      for (var gx = Math.floor((x - 0.8) / 4); gx <= Math.floor((x + 0.8) / 4); gx++) {
        for (var gz = Math.floor((z - 0.8) / 4); gz <= Math.floor((z + 0.8) / 4); gz++) {
          var cell = nodeCells[gx + "," + gz];
          for (var i = 0; cell && i < cell.length; i += 2) {
            if (Math.hypot(cell[i] - x, cell[i + 1] - z) < 0.75) return true;
          }
        }
      }
      return false;
    }
    function setNodeScale(node, factor, fruitOnly) {
      node.refs.forEach(function (ref) {
        if (fruitOnly && ref.kind !== "berries" && ref.kind !== "fruit") return;
        if (ref.entry && ref.entry.mesh) writeEntry(ref.entry, factor);
      });
    }
    /* Thin crowded trees before placing gatherables, so coconuts and
       wood can anchor to trees that really stand. Node indices and the
       addNode order below are unchanged, so old saves keep their
       depleted nodes - only the positions move to where they belong:
       coconuts directly under palm crowns, loose wood beside trees on
       the forest floor instead of in the middle of meadows. */
    pruneInlandPalms();
    thinTrees();
    var placementRng = mulberry(20261224);
    var palmTrees = treeRegistry.filter(function (t) {
      return t.type === "palm" && !t.removed;
    });
    var looseWoodTrees = treeRegistry.filter(function (t) {
      return t.type !== "palm" && !t.removed;
    });
    function nearestTreeOf(list, x, z) {
      var best = null, bestD = Infinity;
      list.forEach(function (t) {
        var d = Math.hypot(t.x - x, t.z - z);
        if (d < bestD) { bestD = d; best = t; }
      });
      return best;
    }
    function nodeSpotOk(x, z) {
      var h = groundH(x, z);
      if (h < 0.45 || inLake(x, z) || groundSlope(x, z) > 0.85) return false;
      var ri = riverInfo(x, z);
      return !(ri && !ri.dry && ri.dist < 8);
    }
    /* A fallen coconut: under one palm's crown, within its drip radius. */
    function coconutSpot(palm) {
      var drip = InselAdventure.ForageRules.coconutDripRadius(palm.s);
      for (var i = 0; i < 14; i++) {
        var a = placementRng() * Math.PI * 2;
        var d = 0.65 + placementRng() * Math.max(0.3, drip - 0.65);
        var x = palm.x + Math.cos(a) * d, z = palm.z + Math.sin(a) * d;
        if (nodeSpotOk(x, z)) return { x: x, z: z };
      }
      return { x: palm.x + 0.8, z: palm.z };
    }
    function addCoconutNodeNear(x, z) {
      var palm = nearestTreeOf(palmTrees, x, z);
      var spot = coconutSpot(palm);
      addNode("coconut", spot.x, spot.z);
    }
    /* Loose wood: beside a standing tree, on the forest floor. */
    function woodSpot(tree) {
      for (var i = 0; i < 16; i++) {
        var a = placementRng() * Math.PI * 2;
        var d = 1.1 + placementRng() * 2.4;
        var x = tree.x + Math.cos(a) * d, z = tree.z + Math.sin(a) * d;
        if (!nodeSpotOk(x, z)) continue;
        if (InselAdventure.ForageRules.isWoodSpot(d, terrain.forestMaskAt(x, z))) {
          return { x: x, z: z };
        }
      }
      return { x: tree.x + 1.4, z: tree.z };
    }
    function addWoodNodeNear(x, z) {
      var tree = nearestTreeOf(looseWoodTrees, x, z);
      var spot = woodSpot(tree);
      addNode("wood", spot.x, spot.z);
    }
    function scatterCoconutNodes(count) {
      for (var i = 0; i < count; i++) {
        var palm = palmTrees[Math.floor(placementRng() * palmTrees.length)];
        var spot = coconutSpot(palm);
        addNode("coconut", spot.x, spot.z);
      }
    }
    function scatterWoodNodes(count) {
      /* Weighted by forest density: dense forest floor gets most of the
         loose wood, lone meadow trees only rarely. */
      var placed = 0, guard = count * 40;
      while (placed < count && guard-- > 0) {
        var tree = looseWoodTrees[
          Math.floor(placementRng() * looseWoodTrees.length)];
        var forest = terrain.forestMaskAt(tree.x, tree.z);
        if (placementRng() > 0.12 + forest * 0.88) continue;
        var spot = woodSpot(tree);
        addNode("wood", spot.x, spot.z);
        placed++;
      }
      while (placed < count) {
        var anyTree = looseWoodTrees[
          Math.floor(placementRng() * looseWoodTrees.length)];
        var anySpot = woodSpot(anyTree);
        addNode("wood", anySpot.x, anySpot.z);
        placed++;
      }
    }
    function scatterNode(type, count, test) {
      var placed = 0, guard = count * 60;
      while (placed < count && guard-- > 0) {
        var at = islandPoint(0, 0.99), x = at.x, z = at.z;
        var h = groundH(x, z);
        if (inLake(x, z)) continue;
        var nri = riverInfo(x, z);
        if (nri && nri.dist < 15) continue;
        if (type !== "stone" && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < D(380)) continue;
        if (groundSlope(x, z) > 0.95) continue;
        if (!test(x, z, h, at.d)) continue;
        addNode(type, x, z);
        placed++;
      }
    }
    /* Starting area on the south beach: something to gather right away.
       Coconuts under the starting palms, wood beside the nearest trees. */
    addCoconutNodeNear(SPAWN.x + 1.5, SPAWN.z - 7);
    addNode("berry", SPAWN.x - 6, SPAWN.z - 14);
    addWoodNodeNear(SPAWN.x + 7.5, SPAWN.z - 17);
    addNode("stone", SPAWN.x - 9.5, SPAWN.z - 4);
    addCoconutNodeNear(SPAWN.x - 14, SPAWN.z - 24);
    addNode("berry", SPAWN.x + 13, SPAWN.z - 31);
    addWoodNodeNear(SPAWN.x - 19, SPAWN.z - 36);
    addNode("stone", SPAWN.x + 17, SPAWN.z - 44);
    addCoconutNodeNear(SPAWN.x + 24, SPAWN.z - 12);
    addNode("berry", SPAWN.x - 27, SPAWN.z - 52);
    /* Then spread over the whole huge island: every fallen coconut
       under a palm crown, loose wood beside trees in the forest. */
    scatterCoconutNodes(config.areaCount(430));
    scatterNode("berry", config.areaCount(620), function (x, z, h) { return h > 2.4 && h < H(108) && moisture(x, z) > -0.45; });
    scatterWoodNodes(config.areaCount(500));
    scatterNode("stone", config.areaCount(460), function (x, z, h, d) { return h > 0.5 && (h > H(50) || d > 0.92 || game.rng() < 0.45); });
    /* Extra supplies at landmarks and lake shores. */
    LANDMARKS.forEach(function (lm) {
      addNode("berry", lm.x + D(26), lm.z + D(14));
      addWoodNodeNear(lm.x - D(30), lm.z + D(20));
      addNode("stone", lm.x + D(18), lm.z - D(28));
    });
    /* No coconut at the lake: palms (and their fallen nuts) only grow
       at the sea coast, so the lake shore gets loose wood instead. */
    addWoodNodeNear(LAKES[0].x + LAKES[0].r * 0.85, LAKES[0].z + LAKES[0].r * 0.33);
    addNode("berry", LAKES[0].x - LAKES[0].r * 0.91, LAKES[0].z - LAKES[0].r * 0.22);
    addNode("berry", LAKES[1].x + LAKES[1].r * 0.87, LAKES[1].z - LAKES[1].r * 0.37);
    /* Every fruit tree is a node: picking removes only the fruit. An apple
       tree is shaken instead, and which apples still hang on it lives in
       the AppleCrop state, not in the node timer. */
    fruitTrees.forEach(function (t) {
      nodes.push({
        type: t.tree.fruit, x: t.x, z: t.z, tree: t.tree,
        refs: t.entries.map(function (e) { return { kind: "fruit", entry: e }; }),
        available: true, timer: 0
      });
    });

    /* Extra gatherable stone, appended after every original node so old
       save indices stay valid: dense piles inside the stone fields plus
       a geologically weighted scatter over the whole island (cliff feet,
       mountain slopes, river banks, rocky coast, dry ground - hardly
       any in moist flat meadows, none on trails or at the spawn). */
    withStoneRng(function () {
      var rand = stoneRng;
      var placedHere = [];
      /* Spatial grids keep the spacing checks fast on huge islands. */
      var placedGrid = {}, boulderGrid = {};
      boulders.forEach(function (b) {
        var key = Math.floor(b.x / 24) + "," + Math.floor(b.z / 24);
        if (!boulderGrid[key]) boulderGrid[key] = [];
        boulderGrid[key].push(b);
      });
      function stoneNodeSpot(x, z) {
        var h = groundH(x, z);
        if (h < 0.6 || inLake(x, z) || groundSlope(x, z) > 0.92) return false;
        if (coastDist(x, z) > 0.99) return false;
        if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 40) return false;
        if (trailDist(x, z) < 11) return false;
        if (landmarkDist(x, z) < 28) return false;
        var ri = riverInfo(x, z);
        if (ri && !ri.dry && ri.dist < 12) return false;
        var cx = Math.floor(x / 24), cz = Math.floor(z / 24);
        for (var gx = cx - 1; gx <= cx + 1; gx++) {
          for (var gz = cz - 1; gz <= cz + 1; gz++) {
            var cell = placedGrid[gx + "," + gz];
            if (cell) {
              for (var i = 0; i < cell.length; i++) {
                if (Math.hypot(x - cell[i].x, z - cell[i].z) < 6.5) return false;
              }
            }
            var bcell = boulderGrid[gx + "," + gz];
            if (bcell) {
              for (var b = 0; b < bcell.length; b++) {
                if (Math.hypot(x - bcell[b].x, z - bcell[b].z) <
                    bcell[b].s + 2.0) return false;
              }
            }
          }
        }
        return true;
      }
      function addStoneNode(x, z, inField) {
        addNode("stone", x, z);
        var placed = { x: x, z: z };
        placedHere.push(placed);
        var key = Math.floor(x / 24) + "," + Math.floor(z / 24);
        if (!placedGrid[key]) placedGrid[key] = [];
        placedGrid[key].push(placed);
        if (inField) stoneStats.fieldNodes++; else stoneStats.scatterNodes++;
      }
      stoneFields.forEach(function (field) {
        var want = 5 + Math.floor(rand() * 6);
        for (var i = 0; i < want * 14 && want > 0; i++) {
          var p = stoneFieldPoint(field);
          if (stoneNodeSpot(p.x, p.z)) { addStoneNode(p.x, p.z, true); want--; }
        }
      });
      /* A few extra piles on the way inland from the starting beach. */
      [[-25, -32], [27, -60], [-40, -78], [46, -100], [-16, -116],
       [62, -142], [-58, -150]].forEach(function (o) {
        var x = SPAWN.x + o[0], z = SPAWN.z + o[1];
        if (stoneNodeSpot(x, z)) addStoneNode(x, z, false);
      });
      var scatterTarget = config.areaCount(650);
      var placed = 0;
      for (var j = 0; j < scatterTarget * 32 && placed < scatterTarget; j++) {
        var a2 = rand() * Math.PI * 2;
        var d2 = Math.sqrt(rand()) * 0.99;
        var x2 = Math.cos(a2) * coastRadius(a2) * d2;
        var z2 = Math.sin(a2) * coastRadius(a2) * d2;
        var h2 = groundH(x2, z2), slope2 = groundSlope(x2, z2);
        var ri2 = riverInfo(x2, z2);
        var accept = 0.14 + slope2 * 0.60 + (h2 > H(45) ? 0.26 : 0) +
          (d2 > 0.92 && slope2 > 0.15 ? 0.30 : 0) +
          (ri2 && ri2.dist >= 14 && ri2.dist < 105 ? 0.30 : 0) +
          (moisture(x2, z2) < -0.2 ? 0.16 : 0);
        if (moisture(x2, z2) > 0.22 && slope2 < 0.16 && h2 < H(38)) {
          accept -= 0.55;   // flower meadows stay meadows
        }
        if (rand() > Math.max(0.02, Math.min(0.96, accept))) continue;
        if (stoneNodeSpot(x2, z2)) { addStoneNode(x2, z2, false); placed++; }
      }
    });

    return {
      ITEMS, nodes, nodeCells, addNode, nodeCovers, setNodeScale, palmTrees, looseWoodTrees, nearestTreeOf
    };
  }

  InselAdventure.ResourceNodes = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.ResourceNodes;
})(typeof window !== "undefined" ? window : globalThis);
