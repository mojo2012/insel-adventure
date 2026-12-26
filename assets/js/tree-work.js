/**
 * Insel Adventure - chopping, sawing, bark, regrowth and the sleeping mat.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(THREE, game) {
    var {
      clamp, groundH, palmHabitatAt, scene, tire, isBirch, forestStreamer, treeRegistry, reedBeds, nodes, setNodeScale, palmTrees, S, home, tone,
      noiseBurst, sfx, ICONS, recordDiscovery, equipTool, toast, refreshHUD, bumpChip, showNuts, apples, floorSpot, spotValid,
      beginAction, absHours, chipBurst, felling, showReeds, regrowTallGrass
    } = game;

    function clearForMat(spot) {
      felling.clearFelledTrees(spot.x, spot.z, InselAdventure.Catalogs.buildings.mat.radius + 0.4);
      forestStreamer.addExclusion(spot.x, spot.z, 3.0);
    }
    /** Unroll a mat from the inventory right in front of the player. */
    function layMat() {
      if (S.mode !== "playing" || S.sleeping || game.climbing.climb || S.skid || S.swimming || !(S.inv.sleepMat > 0)) return;
      var spot = floorSpot("mat") || { x: S.px + Math.sin(S.face) * 2.1, z: S.pz + Math.cos(S.face) * 2.1 };
      if (!spotValid(spot, "mat")) {
        toast(phrase("treeWork.noRoomMatFind"));
        sfx.denied();
        return;
      }
      game.resting.endResting();
      S.inv.sleepMat--;
      clearForMat(spot);
      home.buildMat(spot.x, spot.z, spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z), spot.y);
      sfx.build();
      toast(phrase("treeWork.matRolledOutCan"));
      refreshHUD();
      game.saving.saveGame("action");
    }
    /** Roll a mat up again and carry it along. */
    function takeMat(m) {
      if (game.mats.indexOf(m) < 0 || S.sleeping) return;
      beginAction("pick", { x: m.x, z: m.z, r: 0.35 }, function () {
        var at = game.mats.indexOf(m);
        if (at < 0) return;
        game.mats.splice(at, 1);
        scene.remove(m.group);
        m.group.geometry.dispose();
        S.inv.sleepMat = (S.inv.sleepMat || 0) + 1;
        bumpChip("sleepMat");
        sfx.pickup();
        toast(phrase("treeWork.matRolledUpPacked"));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function takeMatChoice(m) {
      return { icon: ICONS.sleepMat, title: phrase("treeWork.rollUpMat"), desc: phrase("treeWork.putsMatInventoryCan"), enabled: true, run: function () { takeMat(m); } };
    }
    /** Cut one strip of bark from a living birch with the knife. */
    function cutBark(tree) {
      if (!tree || tree.felled || !isBirch(tree)) return;
      if (!S.tools.knife) {
        toast(phrase("treeWork.needKnifeBirchBark"));
        sfx.denied();
        return;
      }
      if (S.stamina < 3) {
        toast(phrase("treeWork.exhaustedTakeRestSit"));
        sfx.denied();
        return;
      }
      if (felling.barkStripsLeft(tree) < 1) {
        toast(phrase("treeWork.labelAlreadyStrippedBark", { label: tree.label }));
        sfx.denied();
        return;
      }
      if (S.tools.equipped !== "knife") equipTool("knife", false);
      beginAction("cut", { x: tree.x, z: tree.z, r: felling.trunkRadiusOf(tree) }, function () {
        var key = felling.felledKey(tree);
        var state = felling.barkCuts[key] || (felling.barkCuts[key] = {
          cuts: [], x: tree.x, z: tree.z, r: felling.trunkRadiusOf(tree),
          angle: Math.atan2(S.px - tree.x, S.pz - tree.z)
        });
        var result = InselAdventure.BirchRules.cutBark({
          birch: isBirch(tree), felled: tree.felled,
          ageFactor: tree.ageFactor || 1, cuts: state.cuts
        }, { knife: S.tools.knife, stamina: S.stamina, now: absHours() });
        if (!result.ok) return;
        tire(result.stamina);
        S.inv.birchBark = (S.inv.birchBark || 0) + result.bark;
        bumpChip("birchBark");
        noiseBurst(0.16, 2400, 0.16);
        chipBurst(tree.x, groundH(tree.x, tree.z) + 1.3, tree.z, 0xf4efe2, 10, 1.4, 1.2);
        felling.refreshBarkPatch(key);
        toast((result.left > 0 ? phrase("treeWork.n1BirchBarkBirch", { left: result.left }) : phrase("treeWork.n1BirchBarkBirchStripped")));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function isGiantTree(tree) { return InselAdventure.GiantTreeRules.isGiant(tree); }
    function giantReject(tree) {
      toast(phrase("treeWork.labelAncientGiantTrunk", { label: tree.label }));
      sfx.denied();
    }
    /** Visible saw notch in a giant trunk, deepening with progress. */
    function refreshGiantNotch(tree) {
      if (!tree || tree.felled) return;
      var done = 1 - Math.max(0, tree.hp) / Math.max(1, tree.maxHp || tree.hp);
      if (!tree._notch) {
        tree._notch = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.3),
          new THREE.MeshLambertMaterial({ color: 0x2e2015 }));
        scene.add(tree._notch);
      }
      var fx = S.px - tree.x, fz = S.pz - tree.z;
      var fl = Math.hypot(fx, fz) || 1;
      var r = felling.trunkRadiusOf(tree);
      tree._notch.position.set(tree.x + fx / fl * r * 0.92,
        groundH(tree.x, tree.z) + 1.05, tree.z + fz / fl * r * 0.92);
      tree._notch.rotation.y = Math.atan2(fx, fz);
      tree._notch.scale.set(1 + done * 2.2, 1, 0.4 + done * 1.6);
    }
    function clearGiantNotch(tree) {
      if (tree && tree._notch) {
        scene.remove(tree._notch);
        tree._notch.geometry.dispose();
        tree._notch.material.dispose();
        tree._notch = null;
      }
    }
    function chopTree(tree) {
      if (tree && !tree.felled && !InselAdventure.GiantTreeRules.canFell(S.tools.equipped, tree)) { giantReject(tree); return; }
      if (tree && !tree.felled && S.tools.equipped === "bandsaw") {
        bandsawTree(tree);
        return;
      }
      if (!tree || tree.felled) return;
      if (tree.streamed) { chopStreamedTree(tree); return; }
      if (S.stamina < 4) {
        toast(phrase("treeWork.exhaustedTakeRestSit"));
        sfx.denied();
        return;
      }
      beginAction("chop", chopSpot(tree, tree.collider ? tree.collider.r : 0.3), function () {
        if (tree.felled) return;
        tire(2.2);
        sfx.chop();
        tree.hp--;
        tree.shake = 1;
        game.motion.shakingTrees.add(tree);
        chipBurst(game.playerAction.hitX, S.py + 1.08, game.playerAction.hitZ, 0xb08a64, 12, 2.4, 2.2);
        if (tree.hp <= 0) felling.fellTree(tree, false);
        else felling.toastBlowsLeft(tree);
      });
    }
    /** Target of an axe blow at a trunk of radius r. */
    function chopSpot(tree, r) { return { x: tree.x, z: tree.z, r: clamp(r, 0.08, 3.2) }; }
    function bandsawTree(tree) {
      if (!S.tools.bandsaw) { giantReject(tree); return; }
      if (S.stamina < 8) {
        toast(phrase("treeWork.exhaustedTakeRestSit"));
        sfx.denied();
        return;
      }
      var spot = chopSpot(tree, tree.streamed
        ? forestStreamer.trunkRadius(tree)
        : (tree.collider ? tree.collider.r : 0.3));
      beginAction("bandsaw", spot, function () {
        if (tree.felled) return;
        tire(4.5);
        noiseBurst(0.5, 2600, 0.16);
        tone(180, 0.4, "sawtooth", 140, 0.05);
        var gy = groundH(tree.x, tree.z);
        chipBurst(game.playerAction.hitX, gy + 1.05, game.playerAction.hitZ, 0xd8b878, 22, 2.0, 1.6);
        refreshGiantNotch(tree);
        if (tree.streamed) {
          tree.hp -= InselAdventure.GiantTreeRules.BANDSAW_DAMAGE - 1;
          if (forestStreamer.chop(tree, absHours())) {
            clearGiantNotch(tree);
            var dir = felling.fallDirection(tree);
            forestStreamer.felled.get(tree.id).dir = dir;
            felling.initLogSegments(tree);
            felling.layFelledTree(tree, dir, true);
            chipBurst(tree.x, gy + tree.height * 0.5, tree.z, 0x5da24e, 24, 5, 1.5);
            sfx.fell();
            toast(phrase("treeWork.labelFallingGiantTrunk", { label: tree.label }));
            recordDiscovery("milestone", "giant", phrase("logbook.milestones.giant"));
            refreshHUD();
            game.saving.saveGame("action");
          } else {
            toast(phrase("treeWork.bandSawEatsWay", { blows: Math.max(1, Math.ceil(tree.hp / InselAdventure.GiantTreeRules.BANDSAW_DAMAGE)) }));
          }
          return;
        }
        tree.hp -= InselAdventure.GiantTreeRules.BANDSAW_DAMAGE;
        tree.shake = 1;
        game.motion.shakingTrees.add(tree);
        if (tree.hp <= 0) {
          clearGiantNotch(tree);
          felling.fellTree(tree, false);
          toast(phrase("treeWork.labelFallingGiantTrunk", { label: tree.label }));
          recordDiscovery("milestone", "giant", phrase("logbook.milestones.giant"));
        } else {
          refreshGiantNotch(tree);
          toast(phrase("treeWork.bandSawEatsWayThrough", { blows: Math.max(1, Math.ceil(tree.hp / InselAdventure.GiantTreeRules.BANDSAW_DAMAGE)) }));
        }
      });
    }
    function chopStreamedTree(tree) {
      if (S.stamina < 4) {
        toast(phrase("treeWork.exhaustedTakeRestSit"));
        sfx.denied();
        return;
      }
      beginAction("chop", chopSpot(tree, forestStreamer.trunkRadius(tree)), function () {
        if (tree.felled || forestStreamer.felled.has(tree.id)) return;
        tire(2.2);
        sfx.chop();
        var gy = groundH(tree.x, tree.z);
        chipBurst(game.playerAction.hitX, S.py + 1.08, game.playerAction.hitZ, 0xb08a64, 12, 2.4, 2.2);
        if (forestStreamer.chop(tree, absHours())) {
          var dir = felling.fallDirection(tree);
          forestStreamer.felled.get(tree.id).dir = dir;
          felling.initLogSegments(tree);
          felling.layFelledTree(tree, dir, true);
          chipBurst(tree.x, gy + tree.height * 0.5, tree.z, 0x5da24e, 20, 5, 1.5);
          sfx.fell();
          felling.gainFelledWood(tree, "");
        } else felling.toastBlowsLeft(tree);
      });
    }
    /* Felled trees regrow after three game days. */
    function regrowCheck() {
      var now = absHours();
      felling.pruneBark();
      showReeds(reedBeds.regrown(absHours()));
      regrowTallGrass();
      forestStreamer.regrow(now);
      palmTrees.forEach(showNuts);
      treeRegistry.forEach(function (tree) {
        if (tree.felled && now - tree.felledAt >= 72) {
          tree.felled = false;
          tree.windfall = 0;
          /* A palm outside the beach band never regrows, whatever the save says. */
          if (tree.type === "palm" && !palmHabitatAt(tree.x, tree.z)) {
            tree.removed = true;
            felling.removeFelledTree(tree);
            return;
          }
          tree.hp = tree.maxHp;
          tree.logLeft = null;
          felling.setTreeVisible(tree, true);
          felling.removeFelledTree(tree);
          nodes.forEach(function (n) {
            if (n.tree === tree) { n.available = true; n.timer = 0; setNodeScale(n, 1, false); }
          });
        }
      });
      /* Picked apples ripen again one after another over the days. */
      apples.showAllWildApples();
    }

    return {
      layMat, takeMatChoice, cutBark, isGiantTree, giantReject, chopTree, chopSpot, regrowCheck
    };
  }

  InselAdventure.TreeWork = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.TreeWork;
})(typeof window !== "undefined" ? window : globalThis);
