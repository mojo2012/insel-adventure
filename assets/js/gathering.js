/**
 * Insel Adventure - picking up, collecting, eating, frogs, butterflies and digging with the trowel.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      clamp, waterLevelAt, waterDepthAt, groundH, tire, RIPE_NUT, writeEntry, isTreeFruit, reedBeds, seaLife, pondLife, forage, ITEMS, setNodeScale,
      S, noiseBurst, sfx, recordDiscovery, discoverItem, butterflyLife, toast, refreshHUD, bumpChip, absHours, chipBurst
    } = game;


    /* ---------- Sickle, trowel ---------- */
    function cutReedWith(clump, tool) {
      if (tool === "sickle") {
        if (!clump || reedBeds.isCut(clump.id)) return;
        if (S.stamina < 2) {
          toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
          sfx.denied();
          return;
        }
        game.work.beginAction("swing", { x: clump.x, z: clump.z, r: 0.2 }, function () {
          var got = reedBeds.cut(clump.id, absHours());
          if (!got) return;
          game.fields.showReeds([clump]);
          tire(1);
          S.inv.reed = (S.inv.reed || 0) + got + 1;
          S.inv.grassTuft = (S.inv.grassTuft || 0) + 1;
          bumpChip("reed");
          bumpChip("grassTuft");
          noiseBurst(0.18, 3200, 0.14);
          chipBurst(clump.x, groundH(clump.x, clump.z) + 0.7, clump.z, 0xa8b060, 10, 1.4, 1.4);
          toast("+" + (got + 1) + " Schilf und +1 Grasbüschel — die Sichel schneidet schneller und gibt mehr.");
          refreshHUD();
          game.saving.saveGame("action");
        });
        return;
      }
      game.fields.cutReed(clump);
    }
    function trowelDig() {
      if (!S.tools.trowel || S.tools.equipped !== "trowel") return;
      if (S.swimming || game.climbing.climb) {
        toast("Hier kannst du nicht graben.");
        sfx.denied();
        return;
      }
      if (S.stamina < 2) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      var spot = game.pits.digSpot("trowel");
      game.work.beginAction("trowel", { x: spot.x, z: spot.z, r: 0 }, function () {
        tire(1.2);
        chipBurst(spot.x, groundH(spot.x, spot.z) + 0.3, spot.z, 0x5d4226, 12, 2.0, 1.8);
        var clay = game.pits.findClay(spot.x, spot.z, false);
        var worms = game.pits.findWorms(spot.x, spot.z);
        if (worms.count > 0 && !worms.isNew) {
          toast(game.pits.wormWords(worms) + " (" + S.inv.worm + " dabei)" +
            (clay > 0 ? " · +" + clay + " Lehm." : " — mit der Handschaufel ganz ohne großes Loch."));
        } else if (clay > 0) {
          toast("Lehm gefunden! +" + clay + " Lehm — mit der Handschaufel ganz ohne großes Loch.");
        } else if (worms.count > 0) {
          /* The discovery toast already spoke. */
        } else if (Math.random() < 0.3) {
          S.inv.grassTuft = (S.inv.grassTuft || 0) + 1;
          bumpChip("grassTuft");
          toast("+1 Grasbüschel ausgegraben.");
        } else {
          toast("Nur Erde. Für ein richtiges Loch oder einen Brunnen brauchst du die große Schaufel (Taste 2).");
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
        var item = ITEMS[node.type];
        node.available = false;
        node.timer = item.respawn;
        setNodeScale(node, 0.0001, node.type === "berry" || isTreeFruit(node.type));
        gainItem(node.type, item.give);
      });
    }
    /** A stone pile under the hammer: smashed apart, a little more stone. */
    function smashStonePile(node) {
      if (!node || node.type !== "stone" || !node.available) return;
      if (S.stamina < 3) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      game.work.beginAction("smash", { x: node.x, z: node.z, r: 0.35 }, function () {
        if (!node.available) return;
        node.available = false;
        node.timer = ITEMS.stone.respawn;
        setNodeScale(node, 0.0001, false);
        tire(2);
        sfx.smash();
        chipBurst(game.work.playerAction.hitX, S.py + 0.6, game.work.playerAction.hitZ, 0x8d8a80, 12, 2.6, 2.2);
        gainItem("stone", ITEMS.stone.give + (Math.random() < 0.5 ? 1 : 0));
      });
    }
    /** Gathered: into the inventory, with sound and message. */
    function gainItem(type, give) {
      var item = ITEMS[type];
      S.inv[type] += give;
      if (type === "coconut" || type === "berry" || isTreeFruit(type)) S.totals.food += give;
      if (type === "wood") S.totals.wood += give;
      if (type === "stone") S.totals.stone += give;
      sfx.pickup();
      bumpChip(type);
      toast("+" + give + " " + (give > 1 ? item.plural : item.label));
      if (S.totals.food >= 3 && !S.announced.food) {
        S.announced.food = true;
        setTimeout(function () { toast("Gut! Jetzt Holz und Stein für das Lagerfeuer — Bäume mit der Axt (1), Felsen in den Steinfeldern mit dem Hammer (3)."); }, 1300);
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
      gainItem("coconut", ITEMS.coconut.give);
      return true;
    }


    function eat(type) {
      if (S.mode !== "playing" || S.sleeping) return;
      if (type && !InselAdventure.ForageRules.isEdible(type) && !isTreeFruit(type) && !InselAdventure.CookRules.isCooked(type) &&
          ["coconut", "berry", "fish", "crab", "meat", "roast", "bread",
           "smokedFish", "smokedMeat", "smokedCrab",
           "saltedFish", "saltedMeat", "frog"].indexOf(type) < 0) {
        toast("Den Fliegenpilz isst du lieber nicht — er ist giftig!");
        sfx.denied();
        return;
      }
      if (!type) type = S.inv.smokedMeat > 0 ? "smokedMeat" : S.inv.saltedMeat > 0 ? "saltedMeat" : InselAdventure.CookRules.best(S.inv) ? InselAdventure.CookRules.best(S.inv) : S.inv.smokedFish > 0 ? "smokedFish"
        : S.inv.saltedFish > 0 ? "saltedFish" : S.inv.smokedCrab > 0 ? "smokedCrab"
        : S.inv.meat > 0 ? "meat" : S.inv.fish > 0 ? "fish" : S.inv.coconut > 0 ? "coconut"
        : S.inv.crab > 0 ? "crab" : S.inv.porcini > 0 ? "porcini"
        : S.inv.parasol > 0 ? "parasol" : S.inv.chanterelle > 0 ? "chanterelle"
        : S.inv.russula > 0 ? "russula" : InselAdventure.FruitTrees.NAMES.filter(function (kind) { return S.inv[kind] > 0; })[0] || (S.inv.berry > 0 ? "berry" : S.inv.bread > 0 ? "bread" : S.inv.frog > 0 ? "frog" : null);
      if (!type || S.inv[type] <= 0) { toast("Du hast nichts zu essen. Sammle Kokosnüsse, Obst, Nüsse oder Beeren — oder fange einen Fisch!"); sfx.denied(); return; }
      if (S.hunger > 96) { toast("Du bist pappsatt."); return; }
      S.inv[type]--;
      S.totals.eaten++;
      var fruit = InselAdventure.Catalogs.treeFruit[type];
      /* Smoked and salted food is far more filling than the same piece raw. */
      var gain = fruit ? fruit.hunger : InselAdventure.CookRules.hunger(type) || InselAdventure.SmokeRules.hunger(type) || InselAdventure.SaltRules.hunger(type) || (type === "bread" ? 45 : type === "coconut" ? 30
        : type === "porcini" ? 22
        : type === "parasol" ? 20 : type === "chanterelle" ? 18
        : type === "russula" ? 14 : 16);
      S.hunger = clamp(S.hunger + gain, 0, 100);
      S.thirst = clamp(S.thirst + (fruit ? fruit.thirst : InselAdventure.SaltRules.isSalted(type) ? -6 : type === "bread" || InselAdventure.CookRules.isCooked(type) ? 0 : type === "coconut" ? 14 : 5), 0, 100);
      S.health = clamp(S.health + (fruit ? fruit.health : InselAdventure.CookRules.health(type) ? InselAdventure.CookRules.health(type) : InselAdventure.SmokeRules.isSmoked(type) || InselAdventure.SaltRules.isSalted(type) ? 12
        : type === "fish" || type === "bread" ? 8 : type === "coconut" ? 7
        : type === "crab" ? 6 : 4), 0, 100);
      sfx.eat();
      game.work.beginAction("eat");
      toast(fruit ? fruit.eaten
        : type === "bread" ? "Brot gegessen. Frisch gebacken und richtig sättigend!"
        : type === "smokedMeat" ? "Geräuchertes Fleisch gegessen. Deutlich sättigender als roh!"
        : type === "smokedFish" ? "Geräucherter Fisch gegessen. Deutlich sättigender als roh!"
        : type === "smokedCrab" ? "Geräucherter Krebs gegessen. Deutlich sättigender als roh!"
        : type === "saltedMeat" ? "Gesalzenes Fleisch gegessen. Kräftig und sättigend — das macht durstig!"
        : type === "saltedFish" ? "Gesalzener Fisch gegessen. Sättigend und haltbar — das macht durstig!"
        : InselAdventure.CookRules.isCooked(type) ? InselAdventure.CookRules.DISHES[type].eaten
        : type === "meat" ? "Rohes Fleisch gegessen. Kräftig und gut — gebraten wäre es besser!"
        : type === "fish" ? "Fisch gegessen. Frisch aus dem Meer!"
        : type === "crab" ? "Krebs gegessen. Knackig und gut."
        : type === "frog" ? "Froschschenkel gegessen. Zart, aber nicht viel dran."
        : type === "coconut" ? "Kokosnuss gegessen. Schmeckt nach Urlaub."
        : InselAdventure.ForageRules.isMushroom(type)
          ? ITEMS[type].label + " gegessen. Waldfrisch und gut."
          : "Beeren gegessen. Süß!");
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
      if (type === "fish" || type === "crab") S.totals.food += 1;
      sfx.pickup();
      bumpChip(type);
      if (!quiet) {
        toast(type === "fish" ? "+1 Fisch — frisch gefangen!"
          : type === "crab" ? "+1 Krebs aufgenommen. Vorsicht, die Scheren!"
          : type === "starfish" ? "+1 Seestern aufgenommen."
          : "+1 Muschel aufgenommen.");
      }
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
      if (S.tools.net && S.tools.equipped === "net") {
        return { kind: "catchFrog", frog: frog, label: "Frosch fangen", prompt: "<b>E</b> — Frosch mit dem Kescher fangen", x: frog.x, z: frog.z, markerScale: 0.45 };
      }
      if (act && act.kind !== "fill" && act.kind !== "drink") return null;
      if (act) { act.prompt += S.tools.net ? " · <b>Q</b> — Kescher wählen und Frosch fangen" : " · Frosch: zum Fangen brauchst du einen Kescher (Taste <b>B</b>)"; return act; }
      return { kind: S.tools.net ? "equipNet" : "craftKnife", label: S.tools.net ? "Kescher nehmen" : "Kescher herstellen",
        prompt: S.tools.net ? "<b>E</b> — Kescher nehmen und Frosch fangen" : "Frosch: zum Fangen brauchst du einen Kescher (Taste <b>B</b>)", x: frog.x, z: frog.z, markerScale: 0.45 };
    }
    function catchFrog(frog) {
      if (S.stamina < 2) { toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X)."); sfx.denied(); return; }
      /* The net comes down where the frog sat when the stroke began. */
      var x = frog.x, z = frog.z;
      game.work.beginAction("net", { x: x, z: z, r: 0 }, function () {
        var got = pondLife.pond.net(x, z), wet = waterDepthAt(x, z) > 0.05;
        tire(2);
        noiseBurst(0.12, wet ? 1300 : 2400, 0.2);
        if (wet) chipBurst(x, waterLevelAt(x, z) + 0.05, z, 0xd8ecf2, 12, 1.1, 1.6);
        pondLife.pond.startle(x, z, 3.5);
        if (!got) {
          toast("Daneben — der Frosch war schneller. Schleich dich geduckt an (C).");
          refreshHUD();
          return;
        }
        S.inv.frog = (S.inv.frog || 0) + 1;
        S.totals.food += 1;
        sfx.pickup();
        sfx.croak(0.8, got.home.tone);
        bumpChip("frog");
        toast("+1 Frosch gefangen!");
        recordDiscovery("milestone", "frog", "Ersten Frosch gefangen");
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
      if (S.tools.net && S.tools.equipped === "net") {
        return { kind: "catchButterfly", label: "Schmetterling fangen",
          prompt: fly.rest
            ? "<b>E</b> — Schmetterling mit dem Kescher fangen, er sitzt auf einer Blüte"
            : "<b>E</b> — Schmetterling mit dem Kescher fangen",
          x: fly.x, y: fly.y, z: fly.z, markerScale: 0.4 };
      }
      /* Without the net in hand it only speaks up when nothing else does. */
      if (act) return null;
      return { kind: S.tools.net ? "equipNet" : "craftKnife", label: S.tools.net ? "Kescher nehmen" : "Kescher herstellen",
        prompt: S.tools.net ? "<b>E</b> — Kescher nehmen und Schmetterling fangen" : "Schmetterling: zum Fangen brauchst du einen Kescher (Taste <b>B</b>)",
        x: fly.x, y: fly.y, z: fly.z, markerScale: 0.4 };
    }
    function catchButterfly(fly) {
      if (S.stamina < 2) { toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X)."); sfx.denied(); return; }
      /* The net comes down where the butterfly was when the stroke began. */
      var x = fly.x, z = fly.z;
      game.work.beginAction("net", { x: x, z: z, r: 0 }, function () {
        var got = butterflyLife.netButterfly(x, z);
        tire(2);
        noiseBurst(0.12, 2400, 0.2);
        if (!got) {
          butterflyLife.startleButterflies(x, z, 4);
          toast("Daneben — der Schmetterling war schneller. Warte, bis er sich auf eine Blüte setzt.");
          refreshHUD();
          return;
        }
        S.inv.butterfly = (S.inv.butterfly || 0) + 1;
        sfx.pickup();
        bumpChip("butterfly");
        /* The discovery toast already spoke when it is the first one. */
        if (!discoverItem("butterfly")) {
          toast("+1 Schmetterling gefangen! (" + S.inv.butterfly + " in deiner Sammlung)");
        }
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /** Let one from the collection go again, right here. */
    function releaseButterfly() {
      if (!(S.inv.butterfly > 0)) return;
      S.inv.butterfly--;
      var x = S.px + Math.sin(S.face || 0) * 1.2, z = S.pz + Math.cos(S.face || 0) * 1.2;
      butterflyLife.releaseButterfly(x, z);
      toast("Du lässt einen Schmetterling frei — er flattert davon. (" +
        S.inv.butterfly + " noch in deiner Sammlung)");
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
          ? "+1 " + ITEMS[type].label + " gepflückt — giftig, nicht essen!"
          : "+1 " + ITEMS[type].label + " gepflückt.");
        refreshHUD();
        game.saving.saveGame("action");
      });
    }

    return {
      cutReedWith, trowelDig, collect, smashStonePile, gainItem, palmNuts, nutsLeft, showNuts, pickNut, eat, collectSea, pickupSea, frogAction,
      catchFrog, butterflyAction, catchButterfly, releaseButterfly, pickupForage
    };
  }

  InselAdventure.Gathering = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Gathering;
})(typeof window !== "undefined" ? window : globalThis);
