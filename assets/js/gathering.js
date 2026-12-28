/**
 * Insel Adventure - picking up, collecting, eating, frogs, butterflies and digging with the trowel.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(game) {
    var {
      waterLevelAt, waterDepthAt, groundH, tire, RIPE_NUT, writeEntry, isTreeFruit, seaLife, pondLife, forage, ITEMS, setNodeScale,
      S, noiseBurst, sfx, recordDiscovery, discoverItem, butterflyLife, toast, refreshHUD, bumpChip, absHours, chipBurst
    } = game;


    var Tools = InselAdventure.Tools, { DigsLittle, Nets } = InselAdventure.ToolAbilities;
    var Items = InselAdventure.Items, { Counts, Food, Gathered, Poisonous } = InselAdventure.ItemAbilities;

    /* ---------- Digging a little ---------- */
    function trowelDig() {
      var digs = Tools.held(S, DigsLittle);
      if (!digs) return;
      if (S.swimming || game.climbing.climb) {
        toast(phrase("gathering.cantDig"));
        sfx.denied();
        return;
      }
      if (S.stamina < digs.settings.needs) {
        toast(phrase("gathering.exhaustedRestSitDown"));
        sfx.denied();
        return;
      }
      var spot = game.pits.digSpot("trowel");
      game.work.beginAction("trowel", { x: spot.x, z: spot.z, r: 0 }, function () {
        tire(digs.settings.stamina);
        chipBurst(spot.x, groundH(spot.x, spot.z) + 0.3, spot.z, 0x5d4226, 12, 2.0, 1.8);
        var clay = game.pits.findClay(spot.x, spot.z, false);
        var worms = game.pits.findWorms(spot.x, spot.z);
        if (worms.count > 0 && !worms.isNew) {
          toast(InselAdventure.sentences(game.pits.wormWords(worms), clay > 0 ? phrase("gathering.plusClayClay", { clay }) : phrase("gathering.allWithoutBigHole")));
        } else if (clay > 0) {
          toast(phrase("gathering.foundClayClayClay", { clay }));
        } else if (worms.count > 0) {
          /* The discovery toast already spoke. */
        } else if (Math.random() < 0.3) {
          S.inv.grassTuft = (S.inv.grassTuft || 0) + 1;
          bumpChip("grassTuft");
          toast(phrase("gathering.dugUp1Grass"));
        } else {
          toast(phrase("gathering.justDirtProperHole"));
        }
        refreshHUD();
        game.saving.saveGame("action");
      });
    }


    /** Height above the feet at which something is picked. */
    function nodeHeight(node) {
      var ground = groundH(node.x, node.z) - S.py;
      return ground + (isTreeFruit(node.type) ? 1.75 : node.type === "berry" ? 0.75 : 0.08);
    }
    function collect(node) {
      /* Apples are never picked wholesale from the ground: shaking the
         trunk drops a few, climbing harvests the rest. */
      if (node.type === "apple") { game.apples.shakeAppleTree(node.tree); return; }
      game.work.beginAction("pick", { x: node.x, z: node.z, r: isTreeFruit(node.type) ? 0.3 : 0, height: nodeHeight(node) }, function () {
        if (!node.available) return;
        var found = Items.trait(node.type, Gathered).settings;
        node.available = false;
        node.timer = found.respawn;
        setNodeScale(node, 0.0001, node.type === "berry" || isTreeFruit(node.type));
        gainItem(node.type, found.give);
      });
    }
    /** A stone pile under the hammer: smashed apart, a little more stone. */
    function smashStonePile(node) {
      if (!node || node.type !== "stone" || !node.available) return;
      if (S.stamina < 3) {
        toast(phrase("gathering.exhaustedRestSitDown"));
        sfx.denied();
        return;
      }
      game.work.beginAction("smash", { x: node.x, z: node.z, r: 0.35 }, function () {
        if (!node.available) return;
        node.available = false;
        node.timer = Items.trait(node.type, Gathered).settings.respawn;
        setNodeScale(node, 0.0001, false);
        tire(2);
        sfx.smash();
        chipBurst(game.work.playerAction.hitX, S.py + 0.6, game.work.playerAction.hitZ, 0x8d8a80, 12, 2.6, 2.2);
        gainItem(node.type, Items.trait(node.type, Gathered).settings.give + (Math.random() < 0.5 ? 1 : 0));
      });
    }
    /** Gathered: into the inventory, with sound and message. */
    function gainItem(type, give) {
      var item = ITEMS[type], counts = Items.trait(type, Counts);
      S.inv[type] += give;
      if (Items.trait(type, Food)) S.totals.food += give;
      if (counts) S.totals[counts.settings.as] += give;
      sfx.pickup();
      bumpChip(type);
      toast("+" + give + " " + (give > 1 ? item.plural : item.label));
      if (S.totals.food >= 3 && !S.announced.food) {
        S.announced.food = true;
        setTimeout(function () { toast(phrase("gathering.goodNowWoodStone")); }, 1300);
      }
      refreshHUD();
      game.saving.saveGame("action");
    }

    /* Ripe (brown) coconuts in the crowns, for those who climb up there. */
    var palmNuts = new InselAdventure.PalmNuts();
    function ripeNutsOf(palm) { return palm.entries.filter(function (e) { return e.part === "coconut" && e.color === RIPE_NUT; }); }
    function nutsLeft(palm) { return palm.type === "palm" ? palmNuts.left(palm.id, ripeNutsOf(palm).length, absHours()) : 0; }
    /** Shows only the nuts that have not been picked. */
    function showNuts(palm) {
      var missing = palmNuts.missing(palm.id, absHours());
      ripeNutsOf(palm).forEach(function (e, i) {
        var gone = i < missing;
        if (!!e.gone === gone) return;
        e.gone = gone;
        if (e.mesh && !palm.felled) writeEntry(e, 1);
      });
    }
    function pickNut(palm) {
      if (!palmNuts.take(palm.id, ripeNutsOf(palm).length, absHours())) return false;
      showNuts(palm);
      gainItem("coconut", Items.trait("coconut", Gathered).settings.give);
      return true;
    }


    function eat(type) {
      if (S.mode !== "playing" || S.sleeping) return;
      if (type && !Items.trait(type, Food)) {
        if (Items.trait(type, Poisonous)) toast(ITEMS[type].eaten);
        sfx.denied();
        return;
      }
      if (!type) type = InselAdventure.Catalogs.eatOrder.find(function (food) { return S.inv[food] > 0; });
      if (!type || S.inv[type] <= 0) { toast(phrase("gathering.haveNothingEatGather")); sfx.denied(); return; }
      if (S.hunger > 96) { toast(phrase("gathering.completelyFull")); return; }
      S.inv[type]--;
      S.totals.eaten++;
      Items.trait(type, Food).nourish(S);
      sfx.eat();
      game.work.beginAction("eat");
      toast(ITEMS[type].eaten);
      refreshHUD();
      game.saving.saveGame();
    }

    /* ================= Sea finds, fishing and diving search =================
       Beach and seabed finds are picked up with the normal action (E).
       Fishing: cast from a shore, rock or wreck edge facing water; the
       bite chance per waiting window comes from SeaLifeRules and depends
       on the fish actually visible near the bobber - a visible school
       makes a bite much more likely, empty water keeps a small chance.
       Diving search: a visible find in reach is very likely collected,
       searching bare seabed only rarely turns something up. */
    function collectSea(type, quiet) {
      S.inv[type] = (S.inv[type] || 0) + 1;
      S.totals.sea = (S.totals.sea || 0) + 1;
      if (Items.trait(type, Food)) S.totals.food += 1;
      sfx.pickup();
      bumpChip(type);
      if (!quiet) toast(ITEMS[type].got);
      refreshHUD();
      game.saving.saveGame("action");
    }
    function pickupSea(pickup) {
      function take() {
        var type = seaLife.collect(pickup, absHours(), performance.now() / 1000);
        if (type) collectSea(type);
      }
      /* Swimming hands need no bending down, and fast animals do not wait. */
      if (S.swimming) { take(); return; }
      game.work.beginAction("pick", { x: pickup.x, z: pickup.z, r: 0, height: pickup.y - S.py }, take);
    }
    /* ================= Frogs ================= */
    /** Catch a frog within reach of the net, or a hint what one needs for it. */
    function frogAction(act, forward) {
      if (S.swimming || S.diving || game.climbing.climb) return null;
      var frog = pondLife.pond.nearest(S.px, S.pz, InselAdventure.PondLife.REACH, forward);
      if (!frog) return null;
      var nets = Tools.held(S, Nets), stowed = nets || Tools.choose(S, Nets);
      if (nets) {
        return { kind: "catchFrog", frog: frog, label: phrase("gathering.catchFrog"), prompt: nets.says("frogPrompt"), x: frog.x, z: frog.z, markerScale: 0.45 };
      }
      if (act && act.kind !== "fill" && act.kind !== "drink") return null;
      if (act) { act.prompt = InselAdventure.hints(act.prompt, stowed ? stowed.says("frogSwitch") : phrase("gathering.frogCatchNeedNet")); return act; }
      return Object.assign({ x: frog.x, z: frog.z, markerScale: 0.45 }, stowed
        ? { kind: "equip", tool: stowed.tool, label: stowed.says("take"), prompt: stowed.says("frogTake") }
        : { kind: "craft", label: phrase("gathering.makeNet"), prompt: phrase("gathering.frogCatchNeedNet") });
    }
    function catchFrog(frog) {
      var nets = Tools.held(S, Nets);
      if (!nets) return;
      if (S.stamina < nets.settings.stamina) { toast(phrase("gathering.exhaustedRestSitDown")); sfx.denied(); return; }
      /* The net comes down where the frog sat when the stroke began. */
      var x = frog.x, z = frog.z;
      game.work.beginAction("net", { x: x, z: z, r: 0 }, function () {
        var got = pondLife.pond.net(x, z), wet = waterDepthAt(x, z) > 0.05;
        tire(nets.settings.stamina);
        noiseBurst(0.12, wet ? 1300 : 2400, 0.2);
        if (wet) chipBurst(x, waterLevelAt(x, z) + 0.05, z, 0xd8ecf2, 12, 1.1, 1.6);
        pondLife.pond.startle(x, z, 3.5);
        if (!got) {
          toast(phrase("gathering.missedFrogWasFaster"));
          refreshHUD();
          return;
        }
        S.inv.frog = (S.inv.frog || 0) + 1;
        S.totals.food += 1;
        sfx.pickup();
        sfx.croak(0.8, got.home.tone);
        bumpChip("frog");
        toast(phrase("gathering.n1FrogCaught"));
        recordDiscovery("milestone", "frog", phrase("logbook.milestones.frog"));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }


    /* ================= Butterflies ================= */
    /** Catch a butterfly within reach of the net, or a hint what one needs for it. */
    function butterflyAction(act, forward) {
      if (S.swimming || S.diving || game.climbing.climb) return null;
      var fly = butterflyLife.nearestButterfly(S.px, S.pz, butterflyLife.NET_REACH, forward);
      if (!fly) return null;
      var nets = Tools.held(S, Nets), stowed = nets || Tools.choose(S, Nets);
      if (nets) {
        return { kind: "catchButterfly", label: phrase("gathering.catchButterfly"), prompt: nets.says(fly.rest ? "flySits" : "flyPrompt"),
          x: fly.x, y: fly.y, z: fly.z, markerScale: 0.4 };
      }
      /* Without the net in hand it only speaks up when nothing else does. */
      if (act) return null;
      return Object.assign({ x: fly.x, y: fly.y, z: fly.z, markerScale: 0.4 }, stowed
        ? { kind: "equip", tool: stowed.tool, label: stowed.says("take"), prompt: stowed.says("flyTake") }
        : { kind: "craft", label: phrase("gathering.makeNet"), prompt: phrase("gathering.butterflyCatchNeedNet") });
    }
    function catchButterfly(fly) {
      var nets = Tools.held(S, Nets);
      if (!nets) return;
      if (S.stamina < nets.settings.stamina) { toast(phrase("gathering.exhaustedRestSitDown")); sfx.denied(); return; }
      /* The net comes down where the butterfly was when the stroke began. */
      var x = fly.x, z = fly.z;
      game.work.beginAction("net", { x: x, z: z, r: 0 }, function () {
        var got = butterflyLife.netButterfly(x, z);
        tire(nets.settings.stamina);
        noiseBurst(0.12, 2400, 0.2);
        if (!got) {
          butterflyLife.startleButterflies(x, z, 4);
          toast(phrase("gathering.missedButterflyWasFaster"));
          refreshHUD();
          return;
        }
        S.inv.butterfly = (S.inv.butterfly || 0) + 1;
        sfx.pickup();
        bumpChip("butterfly");
        /* The discovery toast already spoke when it is the first one. */
        if (!discoverItem("butterfly")) {
          toast(phrase("gathering.n1ButterflyCaughtButterfly", { butterfly: S.inv.butterfly }));
        }
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /** Let one from the collection go again, right here. @param {string} item the butterfly in the inventory */
    function releaseButterfly(item) {
      if (!(S.inv[item] > 0)) return;
      S.inv[item]--;
      var x = S.px + Math.sin(S.face || 0) * 1.2, z = S.pz + Math.cos(S.face || 0) * 1.2;
      butterflyLife.releaseButterfly(x, z);
      toast(phrase("gathering.letButterflyGoFlutters", { butterfly: S.inv[item] }));
      refreshHUD();
      game.saving.saveGame("action");
    }


    function pickupForage(pickup) {
      game.work.beginAction("pick", { x: pickup.x, z: pickup.z, r: 0, height: groundH(pickup.x, pickup.z) - S.py + 0.05 }, function () {
        var type = forage.collect(pickup, absHours());
        if (!type) return;
        S.inv[type] = (S.inv[type] || 0) + 1;
        S.totals.forage = (S.totals.forage || 0) + 1;
        if (InselAdventure.ForageRules.isEdible(type)) S.totals.food += 1;
        sfx.pickup();
        bumpChip(type);
        toast(InselAdventure.ForageRules.isPoisonous(type)
          ? phrase("gathering.n1LabelPickedPoisonous", { label: ITEMS[type].label })
          : phrase("gathering.n1LabelPicked", { label: ITEMS[type].label }));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }

    return {
      trowelDig, collect, smashStonePile, gainItem, palmNuts, nutsLeft, showNuts, pickNut, eat, collectSea, pickupSea, frogAction,
      catchFrog, butterflyAction, catchButterfly, releaseButterfly, pickupForage
    };
  }

  InselAdventure.Gathering = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Gathering;
})(typeof window !== "undefined" ? window : globalThis);
