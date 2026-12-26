/**
 * Insel Adventure - the queue of hand crafting, building sites and cooking.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, scene, addCollider, softSprite, S, toolBelt, workshops, campfireModel, buildCampfire, hutModel, buildHut, matModel, buildMat, bedModel,
      buildBed, wellModel, buildWell, nearSea, craftContext, cabinetModel, buildCabinet, chestModel, buildChest, BUILDINGS, TOOLS, noiseBurst, sfx,
      ICONS, discoverItem, recordDiscovery, costText, canAfford, payCost, inDeepWater, equipTool, toast, buildCount, refreshHUD, bumpChip,
      vesselAction
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Hand crafting queue + construction =================
       Factorio-style: small items (tools, drinking vessel) can be queued
       one after another; materials are reserved (deducted) when queued
       and refunded on cancel. Tools are unique on the belt, so a tool
       that is owned or already queued cannot be queued again. Large
       placed builds cannot be queued: only one construction site at a
       time, shown transparent until it becomes usable on
       completion. Queue, progress and the active site persist in the
       autosave, so reloading neither loses nor duplicates work. */
    var craftQueue = [];
    var activeBuild = null;
    var craftPanelTimer = 0;
    function craftJobLabel(job) {
      return job.kind === "vessel" ? "Trinkgefäß"
        : job.kind === "item" ? InselAdventure.Catalogs.recipes[job.type].label
        : TOOLS[job.type].label;
    }
    function craftJobIcon(job) {
      return job.kind === "vessel" ? ICONS.vessel : ICONS[job.type];
    }
    /** Nearest campfire within reach, or null. Glue is made at the fire. */
    function nearCampfire() {
      var best = null, bestD = 4.4;
      game.campfires.forEach(function (f) {
        var d = Math.hypot(f.x - S.px, f.z - S.pz);
        if (d < bestD) { bestD = d; best = f; }
      });
      return best;
    }
    function queuedCraft(kind, type) {
      return craftQueue.some(function (job) {
        return job.kind === kind && job.type === type;
      });
    }
    function refundCost(cost) {
      Object.keys(cost || {}).forEach(function (type) {
        S.inv[type] = (S.inv[type] || 0) + (cost[type] || 0);
      });
    }
    function enqueueCraft(job) {
      craftQueue.push(job);
      refreshCraftPanel(true);
      if (S.buildOpen) game.buildMenu.refreshBuildPanel();
      refreshHUD();
      game.saving.saveGame("action");
    }
    function craftTool(type) {
      if (S.mode !== "playing" || S.sleeping) return;
      var t = TOOLS[type];
      if (S.tools[type]) { equipTool(type, true); return; }
      if (queuedCraft("tool", type)) {
        toast(t.label + " ist schon in der Warteschlange links.");
        sfx.denied();
        return;
      }
      if (!canAfford(t.cost)) {
        toast("Dir fehlt Material: " + t.label + " kostet " + costText(t.cost) + ".");
        sfx.denied();
        return;
      }
      payCost(t.cost);
      enqueueCraft({
        kind: "tool", type: type, duration: t.craftTime, progress: 0,
        cost: Object.assign({}, t.cost)
      });
      toast(craftQueue.length > 1
        ? t.label + " eingereiht — wird nach dem aktuellen Stück hergestellt."
        : t.label + " wird hergestellt … Fortschritt links über dem Werkzeuggürtel.");
    }
    function craftVessel() {
      if (S.mode !== "playing" || S.sleeping) return;
      if (S.vessel.owned) { vesselAction(); return; }
      if (queuedCraft("vessel", "vessel")) {
        toast("Das Trinkgefäß ist schon in der Warteschlange links.");
        sfx.denied();
        return;
      }
      if (S.inv.coconut < 1) {
        toast("Für das Trinkgefäß brauchst du 1 Kokosnuss — ganz ohne Werkzeuge.");
        sfx.denied();
        return;
      }
      S.inv.coconut -= 1;
      enqueueCraft({
        kind: "vessel", type: "vessel",
        duration: InselAdventure.Catalogs.vesselCraftTime, progress: 0,
        cost: { coconut: 1 }
      });
      toast(craftQueue.length > 1
        ? "Trinkgefäß eingereiht — wird nach dem aktuellen Stück gebastelt."
        : "Trinkgefäß wird gebastelt … Fortschritt links über dem Werkzeuggürtel.");
    }
    /** Queue a material recipe (clay pot, birch glue, torches). */
    function craftItem(type) {
      if (S.mode !== "playing" || S.sleeping) return;
      var option = InselAdventure.BirchRules.recipeOption(type, craftContext());
      var recipe = option.recipe;
      if (!option.enabled) {
        toast(option.reason === "fire"
          ? recipe.label + (type === "bread" ? " bäckst" : InselAdventure.CookRules.isCooked(type) ? " machst" : " stellst") + " du am Lagerfeuer" + (type === "bread" || InselAdventure.CookRules.isCooked(type) ? "" : " her") + " — geh zu einem Feuer."
          : option.reason === "pan"
            ? PAN_NEEDED
          : option.reason === "furnace"
            ? "Ziegel brennst du im Schmelzofen — geh zu einem Ofen (bauen: Taste B, Versorgung, 10 Stein und 2 Lehm)."
            : option.reason === "kiln"
              ? "Holzkohle machst du in der Köhlerei — geh zu einem Kohlenmeiler (bauen: Taste B, Versorgung, 8 Holz, 4 Stein und 2 Lehm)."
              : option.reason === "forge"
                ? "Das geht nur in der Schmiede — geh zu einer Schmiede (bauen: Taste B, Versorgung, 8 Stein, 6 Holz und 4 Lehm)."
                : option.reason === "smokehouse"
                  ? "Räuchern geht nur im Räucherofen — geh zu einer Räucherkammer (bauen: Taste B, Versorgung, 6 Stein, 6 Holz und 3 Lehm)."
                : option.reason === "saltPan"
                  ? "Salz siedest du in der Salzsiedepfanne — geh zu einer Pfanne (bauen: Taste B, Versorgung, 6 Stein, 4 Lehm und 2 Holz, nahe am Meer)."
                : option.reason === "sea"
                  ? "Für Salz brauchst du Meerwasser — diese Pfanne steht zu weit weg vom Meer. Baue eine Salzsiedepfanne nahe an der Küste."
                : option.reason === "fuel"
                  ? "Dafür brauchst du Brennstoff: " +
                    (type === "brick" ? "1 Holz, 1 Holzkohle oder 1 Kohle"
                      : InselAdventure.SmokeRules.isSmoked(type) ? "1 Holz oder 1 Holzkohle für den Rauch"
                      : type === "salt" ? "1 Holz oder 1 Holzkohle zum Einkochen"
                      : "1 Holzkohle oder 1 Kohle — Holz wird nicht heiß genug") + "."
                  : option.reason === "vessel"
                    ? "Für Birkenkleber brauchst du ein Tongefäß (3 Lehm, Taste B)."
                    : "Dir fehlt Material: " + recipe.label + " kostet " +
                      costText(recipe.cost) + (recipe.altCost ? " oder " + costText(recipe.altCost) : "") + ".");
        sfx.denied();
        return;
      }
      payCost(option.cost || recipe.cost);
      enqueueCraft({
        kind: "item", type: type, duration: recipe.craftTime, progress: 0,
        cost: Object.assign({}, option.cost || recipe.cost)
      });
      toast(type === "birchGlue"
        ? "Birkenkleber wird im Tongefäß über dem Feuer ausgeschmolzen … Bleib in der Nähe des Feuers."
        : type === "brick"
          ? (craftQueue.length > 1
            ? "Ziegel eingereiht — aus 2 Lehm und " +
              (option.fuel === "coal" ? "1 Kohle" : option.fuel === "charcoal" ? "1 Holzkohle (ergibt 3)" : "1 Holz") + "."
            : "Ziegel werden im Schmelzofen gebrannt — aus 2 Lehm und " +
              (option.fuel === "coal" ? "1 Kohle" : option.fuel === "charcoal" ? "1 Holzkohle, das wird heißer und ergibt 3" : "1 Holz") + ". Bleib in der Nähe des Ofens.")
        : type === "charcoal"
          ? "Holzkohle wird im Meiler verkohlt — 3 Holz ergeben 2 Holzkohle. Bleib in der Nähe der Köhlerei, es dauert."
        : type === "ironBar" || type === "copperBar"
          ? recipe.label + " wird in der Schmiede geschmolzen … Bleib in der Nähe der Schmiede."
        : type === "metalParts"
          ? "Metallteile werden am Amboss geschmiedet — 1 Eisen- und 1 Kupferbarren ergeben 4 Stück."
        : InselAdventure.SmokeRules.isSmoked(type)
          ? recipe.label + " hängt im Rauch — 2 rohe Stück mit " +
            (option.fuel === "charcoal" ? "1 Holzkohle" : "1 Holz") +
            " ergeben 2 geräucherte. Bleib in der Nähe des Räucherofens, es dauert."
        : type === "salt"
          ? "Meerwasser kocht in der Pfanne ein — bleib in der Nähe, daraus wird Salz (ergibt 2)."
        : type === "fishTrap"
          ? "Die Fischreuse wird aus Ästen und Schilf geflochten … Danach im Flachwasser auslegen."
        : InselAdventure.SaltRules.isSalted(type)
          ? recipe.label + " wird mit Salz eingerieben — ergibt 2 haltbare Stück für den Vorrat."
        : InselAdventure.CookRules.isCooked(type)
          ? recipe.label + (InselAdventure.CookRules.needsPan(type) ? " brutzelt in der Pfanne" : " grillt über dem Feuer") + " … Bleib in der Nähe."
        : type === "bread" ? "Brot bäckt über dem Feuer … Bleib in der Nähe."
        : type === "flour" ? "Körner werden zwischen zwei Steinen zu Mehl gemahlen …"
        : type === "torch"
          ? (craftQueue.length > 1
            ? "Fackeln eingereiht — 2 Stück aus 1 Birkenkleber und 1 Holz."
            : "Fackeln werden hergestellt — 2 Stück aus 1 Birkenkleber und 1 Holz …")
        : craftQueue.length > 1
          ? recipe.label + " eingereiht — wird nach dem aktuellen Stück hergestellt."
          : recipe.label + " wird hergestellt … Fortschritt links über dem Werkzeuggürtel.");
    }
    function cancelCraftJob(index) {
      var job = craftQueue[index];
      if (!job) return;
      craftQueue.splice(index, 1);
      refundCost(job.cost);
      toast(craftJobLabel(job) + " abgebrochen — Material zurückbekommen.");
      refreshCraftPanel(true);
      if (S.buildOpen) game.buildMenu.refreshBuildPanel();
      refreshHUD();
      game.saving.saveGame("action");
    }
    function completeCraftJob(job) {
      sfx.build();
      if (job.kind === "vessel") {
        recordDiscovery("recipe", "vessel", "Trinkgefäß gebastelt");
        S.vessel.owned = true;
        S.vessel.water = 0;
        toast("Trinkgefäß fertig! Fülle es an Fluss, See oder Brunnen (Taste R).");
      } else if (job.kind === "item") {
        recordDiscovery("recipe", job.type,
          job.type === "torch" ? "Fackeln hergestellt"
          : job.type === "birchGlue" ? "Birkenkleber ausgeschmolzen"
          : job.type === "arrow" ? "Pfeile hergestellt"
          : job.type === "brick" ? "Ziegel gebrannt"
          : job.type === "charcoal" ? "Holzkohle geköhlert"
          : job.type === "ironBar" ? "Eisenbarren geschmolzen"
          : job.type === "copperBar" ? "Kupferbarren geschmolzen"
          : job.type === "metalParts" ? "Metallteile geschmiedet"
          : job.type === "smokedFish" ? "Fisch geräuchert"
          : job.type === "smokedMeat" ? "Fleisch geräuchert"
          : job.type === "smokedCrab" ? "Krebs geräuchert"
          : job.type === "fishTrap" ? "Fischreuse geflochten"
          : job.type === "salt" ? "Salz gesiedet"
          : job.type === "saltedFish" ? "Fisch gesalzen"
          : job.type === "saltedMeat" ? "Fleisch gesalzen"
          : job.type === "flour" ? "Mehl gemahlen"
          : InselAdventure.CookRules.isCooked(job.type) ? InselAdventure.CookRules.DISHES[job.type].done
          : job.type === "rope" ? "Seil gedreht"
          : job.type === "ladder" ? "Leiter gebaut"
          : job.type === "pan" ? "Pfanne geschmiedet"
          : job.type === "bread" ? "Brot gebacken"
          : "Tongefäß geformt");
        var made = (InselAdventure.Catalogs.recipes[job.type] || {}).yield || 1;
        /* Charcoal burns hotter: one more brick from the batch. */
        if (job.type === "brick" && job.cost.charcoal) made += 1;
        S.inv[job.type] = (S.inv[job.type] || 0) + made;
        if (["brick", "charcoal", "ironBar", "copperBar", "metalParts",
            "smokedFish", "smokedMeat", "smokedCrab",
            "salt", "saltedFish", "saltedMeat"]
            .indexOf(job.type) >= 0 || InselAdventure.CookRules.isCooked(job.type)) discoverItem(job.type);
        bumpChip(job.type);
        toast(job.type === "birchGlue"
          ? "Birkenkleber fertig! Das Tongefäß bleibt dir erhalten."
          : job.type === "torch"
            ? "2 Fackeln fertig! Mit T zündest du eine an — jede brennt fünf Minuten."
            : job.type === "arrow"
              ? "3 Pfeile fertig! Mit dem Bogen (Taste 7) hältst du E gedrückt: Die Kamera rückt zur Seite, weiße Punkte zeigen, wo der Pfeil einschlägt, Loslassen schießt."
              : job.type === "brick"
                ? made + " Ziegel fertig! Baustoff für Fundamente und Wände aus Stein (Taste B, Bauen)."
                : job.type === "charcoal"
                  ? "2 Holzkohle fertig! Heißer Brennstoff für Schmelzofen und Schmiede."
                  : job.type === "ironBar"
                    ? "Eisenbarren fertig! Mit einem Kupferbarren schmiedest du daraus Metallteile."
                    : job.type === "copperBar"
                      ? "Kupferbarren fertig! Mit einem Eisenbarren schmiedest du daraus Metallteile."
                      : job.type === "metalParts"
                        ? "4 Metallteile fertig! Für Türen, Böden und Treppen aus Stein (Taste B, Bauen)."
                        : job.type === "flour" ? "Mehl fertig" + (S.inv.flour >= 2 ? "! Am Lagerfeuer kannst du jetzt Brot backen." : ". Für ein Brot brauchst du 2.")
                        : InselAdventure.CookRules.isCooked(job.type)
                          ? (made > 1 ? made + "× " : "") + InselAdventure.Catalogs.recipes[job.type].label + " fertig! Iss es warm (Taste I) oder lagere es im Schrank ein."
                        : job.type === "rope" ? "Seil fertig! Binde es oben in einer Baumkrone fest (dort G) oder baue damit."
                        : job.type === "ladder" ? "Leiter fertig! Geh zu einem Baum oder einer Felswand und lehne sie mit G an."
                        : job.type === "pan" ? "Pfanne fertig! Am Lagerfeuer brätst du damit Fisch, Fleisch, Krebse und Froschschenkel."
                        : job.type === "bread" ? "Brot fertig! Es macht richtig satt."
                        : job.type === "fishTrap"
                          ? "Fischreuse fertig! Lege sie im Flachwasser von Meer, Fluss oder See aus (Inventar oder leere Hand und E) — sie fängt dann von selbst."
                          : job.type === "salt"
                            ? "2 Salz fertig! Damit salzt du Fisch und Fleisch (Taste B, Versorgung) — haltbar und sättigend."
                            : InselAdventure.SaltRules.isSalted(job.type)
                              ? "2× " + InselAdventure.Catalogs.recipes[job.type].label + " fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
                        : InselAdventure.SmokeRules.isSmoked(job.type)
                          ? "2× " + InselAdventure.Catalogs.recipes[job.type].label + " fertig! Macht deutlich satter als roh — iss es mit Taste I oder lagere es im Schrank als Vorrat ein."
                          : "Tongefäß fertig! Damit kannst du am Lagerfeuer Birkenkleber herstellen.");
      } else {
        if (job.type === "rod") recordDiscovery("recipe", "rod", "Angel hergestellt");
        if (job.type === "knife") recordDiscovery("recipe", "knife", "Messer hergestellt");
        toolBelt.grant(job.type, false);
        equipTool(job.type, false);
        toast(TOOLS[job.type].label + (inDeepWater()
          ? " fertig! An Land wird das Werkzeug ausgerüstet. "
          : " fertig und ausgerüstet! ") + TOOLS[job.type].desc + ".");
      }
      refreshHUD();
      /* The queue may be empty now: refresh at once, or the panel
         keeps showing the last progress before completion (a rope
         stuck at 97 % / noch 1 s) because updateCrafting only
         refreshes while work remains. */
      refreshCraftPanel(true);
      if (S.buildOpen) game.buildMenu.refreshBuildPanel();
      game.saving.saveGame("action");
    }
    /** The finished look of a large building as something to see through. */
    function buildingGhost(key, x, z, rotY, floor) {
      var made = key === "fire" ? campfireModel(x, z)
        : key === "mat" ? matModel(x, z, rotY, floor)
        : key === "bed" ? bedModel(x, z, rotY, floor)
        : key === "cabinet" ? cabinetModel(x, z, rotY, null, floor)
        : key === "chest" ? chestModel(x, z, rotY, null, floor)
        : key === "well" ? wellModel(x, z, rotY)
        : workshops.lists[key] ? workshops.model(key, x, z, rotY)
        : hutModel(x, z, rotY, key);
      var ghost = new InselAdventure.BuildGhost(THREE, made.group);
      scene.add(ghost.group);
      return ghost;
    }
    /** The site gets more solid as the work goes on. */
    function updateConstructionVisual() {
      if (!activeBuild || !activeBuild.site) return;
      activeBuild.site.show(0.35 + 0.5 * clamp(activeBuild.progress / activeBuild.duration, 0, 1), false);
    }
    function startLargeBuild(key, spot, rotY) {
      var b = BUILDINGS[key];
      var site = buildingGhost(key, spot.x, spot.z, rotY, spot.y);
      activeBuild = {
        key: key, x: spot.x, z: spot.z, y: spot.y, rot: rotY,
        duration: b.buildTime, progress: 0,
        cost: Object.assign({}, b.cost),
        site: site,
        collider: spot.y != null ? null : addCollider(spot.x, spot.z,
          Math.max(0.9, (game.BUILD_RADIUS[key] || 2) * 0.82), true)
      };
      updateConstructionVisual();
      refreshCraftPanel(true);
    }
    function removeConstructionSite() {
      if (!activeBuild) return;
      activeBuild.site.dispose();
      if (activeBuild.collider) activeBuild.collider.dead = true;
    }
    function cancelLargeBuild() {
      if (!activeBuild) return;
      var label = BUILDINGS[activeBuild.key].label;
      refundCost(activeBuild.cost);
      removeConstructionSite();
      activeBuild = null;
      toast("Bau abgebrochen: " + label + " — Material zurückbekommen.");
      refreshCraftPanel(true);
      if (S.buildOpen) game.buildMenu.refreshBuildPanel();
      refreshHUD();
      game.saving.saveGame("action");
    }
    function completeLargeBuild() {
      var done = activeBuild;
      removeConstructionSite();
      activeBuild = null;
      var key = done.key;
      recordDiscovery("milestone", key, BUILDINGS[key].built);
      if (key === "fire") buildCampfire(done.x, done.z);
      else if (key === "mat") buildMat(done.x, done.z, done.rot, done.y);
      else if (key === "bed") buildBed(done.x, done.z, done.rot, done.y);
      else if (key === "cabinet") buildCabinet(done.x, done.z, done.rot, null, done.y);
      else if (key === "chest") buildChest(done.x, done.z, done.rot, null, done.y);
      else if (key === "well") buildWell(done.x, done.z, done.rot);
      else if (workshops.lists[key]) workshops.build(key, done.x, done.z, done.rot);
      else buildHut(done.x, done.z, done.rot, key);
      sfx.build();
      toast(key === "fire"
        ? (game.campfires.length > 1 ? "Noch ein Lagerfeuer! So kommst du auch weit weg vom Strand durch die Nacht."
          : "Lagerfeuer brennt! Bleibe in der Nacht in der Nähe.")
        : key === "mat" ? "Matte liegt bereit. Schlafen mit E, einrollen und mitnehmen mit G."
        : key === "bed" ? "Bett steht! Hier schläfst du besonders gut."
        : key === "chest" ? "Deine Kiste steht! Öffne sie mit Taste E, um Vorräte einzulagern."
        : key === "cabinet" ? "Dein Schrank steht! Gehe hin und öffne ihn mit Taste E, um Vorräte einzulagern."
        : key === "well" ? "Dein Brunnen steht! Hier kannst du jederzeit trinken und dein Trinkgefäß füllen."
        : key === "furnace" ? "Dein Schmelzofen steht! Mit E brennst du hier Ziegel aus 2 Lehm und 1 Holz, 1 Holzkohle oder 1 Kohle."
        : key === "kiln" ? "Deine Köhlerei steht! Mit E verkohlst du hier 3 Holz zu 2 Holzkohle."
        : key === "forge" ? "Deine Schmiede steht! Mit E schmilzt du hier Erz zu Barren und schmiedest Metallteile."
        : key === "smokehouse" ? "Dein Räucherofen steht! Mit E hängst du hier Fisch, Fleisch und Krebse in den Rauch — geräuchert macht es deutlich satter und hält als Vorrat im Schrank."
        : key === "saltPan" ? (nearSea()
            ? "Deine Salzsiedepfanne steht! Mit E kochst du hier Meerwasser mit Holz oder Holzkohle zu Salz ein."
            : "Deine Salzsiedepfanne steht — aber hier gibt es kein Meerwasser. Salz sieden geht nur nahe am Meer; baue dort eine weitere Pfanne.")
        : key === "hut"
          ? (buildCount("hut") > 1 ? "Noch eine Hütte! Dein Stützpunkt-Netz wächst."
            : "Deine Hütte steht! Gehe hinein und schlafe dich aus.")
          : (buildCount("house") > 1 ? "Noch ein Haus! Die Insel wird zur Heimat."
            : "Dein Haus steht! Gehe durch die Tür hinein — drinnen ist es warm und sicher."));
      refreshCraftPanel(true);
      refreshHUD();
      game.saving.saveGame("action");
    }
    /** The dish in work lies over the fire it was begun at. */
    var PAN_NEEDED = "Dafür brauchst du eine Pfanne (1 Eisenbarren und 1 Ast, in der Schmiede).";
    var cookView = null, cookFire = null, cookSizzle = 0;
    function updateCooking(dt) {
      var job = craftQueue[0], cooking = job && job.kind === "item" && InselAdventure.CookRules.isCooked(job.type), near = cooking && nearCampfire();
      if (!cooking || cookFire && game.campfires.indexOf(cookFire) < 0) cookFire = null;
      if (near && near !== cookFire) {
        cookFire = near;
        if (!cookView) cookView = InselAdventure.CookingModel.create(THREE, { softTexture: softSprite });
        near.group.add(cookView.group);
        /* The handle of the pan points to the cook. */
        cookView.group.rotation.y = Math.atan2(S.px - near.x, S.pz - near.z);
      }
      if (!cookFire) { if (cookView) cookView.hide(); return; }
      var inPan = InselAdventure.CookRules.needsPan(job.type);
      cookView.show(InselAdventure.CookRules.ingredients(job.type), inPan, job.progress / job.duration, S.playTime);
      cookSizzle -= dt;
      if (near && cookSizzle <= 0) {
        cookSizzle = 0.16 + Math.random() * 0.22;
        noiseBurst(0.22, 4200 + Math.random() * 1800, inPan ? 0.05 : 0.022);
      }
    }
    /* Advance hand crafting and construction; called only while playing. */
    function updateCrafting(dt) {
      var changed = false;
      if (craftQueue.length) {
        var job = craftQueue[0];
        /* Birch glue only renders at the fire, in the clay pot: away
           from either, the job waits instead of finishing by itself. */
        var canProgress = job.kind !== "item" || InselAdventure.BirchRules.jobCanProgress(
          job.type, craftContext());
        if (canProgress) {
          job.progress += dt;
          /* Work heats its workplace; it stays hot a while after. */
          workshops.heat(job.type);
        }
        changed = true;
        if (job.progress >= job.duration) {
          craftQueue.shift();
          completeCraftJob(job);
        }
      }
      if (activeBuild) {
        activeBuild.progress += dt;
        changed = true;
        updateConstructionVisual();
        if (activeBuild.progress >= activeBuild.duration) {
          completeLargeBuild();
        }
      }
      if (changed) {
        craftPanelTimer -= dt;
        if (craftPanelTimer <= 0) {
          craftPanelTimer = 0.12;
          refreshCraftPanel(false);
        }
      }
    }
    /** Why the current job waits instead of progressing, or "". */
    function craftWaitLabel(job) {
      if (job.kind !== "item" || InselAdventure.BirchRules.jobCanProgress(job.type,
          craftContext())) return "";
      return job.type === "brick" ? "wartet am Schmelzofen"
        : job.type === "charcoal" ? "wartet an der Köhlerei"
        : ["ironBar", "copperBar", "metalParts"].indexOf(job.type) >= 0
          ? "wartet an der Schmiede"
          : "wartet am Lagerfeuer";
    }
    function craftJobRow(job, index, isCurrent) {
      var row = document.createElement("div");
      row.className = isCurrent ? "craftJob" : "craftQueued";
      var pct = isCurrent
        ? Math.min(100, Math.floor(job.progress / job.duration * 100)) : 0;
      var remain = Math.max(0, Math.ceil(job.duration - job.progress));
      var head = document.createElement("div");
      head.className = "craftHead";
      head.style.flex = "1";
      head.innerHTML = craftJobIcon(job) +
        '<span class="craftName">' + craftJobLabel(job) +
        (isCurrent ? '<span class="craftRemain">' +
          (craftWaitLabel(job) ? craftWaitLabel(job) + " · noch " : "noch ") + remain + " s</span>"
          : "<span>Warteschlange</span>") + "</span>" +
        (isCurrent ? '<span class="craftPct">' + pct + " %</span>" : "");
      row.appendChild(head);
      var cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "craftCancel";
      cancel.textContent = "✕";
      cancel.setAttribute("aria-label", craftJobLabel(job) + " abbrechen");
      cancel.title = "Abbrechen (Material zurück)";
      cancel.addEventListener("click", function () { cancelCraftJob(index); });
      if (isCurrent) head.appendChild(cancel);
      else row.appendChild(cancel);
      if (isCurrent) {
        var bar = document.createElement("div");
        bar.className = "craftBar";
        bar.innerHTML = '<div class="craftFill" style="width:' + pct + '%"></div>';
        row.appendChild(bar);
      }
      return row;
    }
    var craftPanelSignature = "";
    function refreshCraftPanel(rebuild) {
      var panel = $("craftPanel");
      if (!panel) return;
      var show = craftQueue.length > 0 || !!activeBuild;
      panel.classList.toggle("open", show && S.mode === "playing");
      if (!show) { panel.innerHTML = ""; craftPanelSignature = ""; return; }
      /* Rebuild only when the queue/site structure changes; progress
         values update in place so cancel buttons stay stable. */
      var sig = craftQueue.map(function (j) { return j.kind + ":" + j.type; }).join(",") +
        "|" + (activeBuild ? activeBuild.key : "");
      if (!rebuild && sig === craftPanelSignature) {
        var fills = panel.querySelectorAll(".craftFill");
        var pcts = panel.querySelectorAll(".craftPct");
        var remains = panel.querySelectorAll(".craftRemain");
        var rows = [];
        if (craftQueue.length) {
          rows.push({ pct: Math.min(100, Math.floor(craftQueue[0].progress / craftQueue[0].duration * 100)),
            remain: Math.max(0, Math.ceil(craftQueue[0].duration - craftQueue[0].progress)),
            label: craftWaitLabel(craftQueue[0]) });
        }
        if (activeBuild) {
          rows.push({ pct: Math.min(100, Math.floor(activeBuild.progress / activeBuild.duration * 100)),
            remain: Math.max(0, Math.ceil(activeBuild.duration - activeBuild.progress)),
            label: "Baustelle" });
        }
        rows.forEach(function (r, i) {
          if (fills[i]) fills[i].style.width = r.pct + "%";
          if (pcts[i]) pcts[i].textContent = r.pct + " %";
          if (remains[i]) remains[i].textContent = (r.label ? r.label + " · noch " : "noch ") + r.remain + " s";
        });
        return;
      }
      craftPanelSignature = sig;
      panel.innerHTML = "";
      if (craftQueue.length) {
        panel.appendChild(craftJobRow(craftQueue[0], 0, true));
        if (craftQueue.length > 1) {
          var queue = document.createElement("div");
          queue.className = "craftQueue";
          for (var i = 1; i < craftQueue.length; i++) {
            queue.appendChild(craftJobRow(craftQueue[i], i, false));
          }
          panel.appendChild(queue);
        }
      }
      if (activeBuild) {
        var b = BUILDINGS[activeBuild.key];
        var pct = Math.min(100,
          Math.floor(activeBuild.progress / activeBuild.duration * 100));
        var remain = Math.max(0,
          Math.ceil(activeBuild.duration - activeBuild.progress));
        var job = document.createElement("div");
        job.className = "craftJob";
        var head = document.createElement("div");
        head.className = "craftHead";
        head.innerHTML = ICONS[activeBuild.key] +
          '<span class="craftName">' + b.label +
          '<span class="craftRemain">Baustelle · noch ' + remain + " s</span></span>" +
          '<span class="craftPct">' + pct + " %</span>";
        var cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "craftCancel";
        cancel.textContent = "✕";
        cancel.setAttribute("aria-label", "Bau abbrechen: " + b.label);
        cancel.title = "Bau abbrechen (Material zurück)";
        cancel.addEventListener("click", function () { cancelLargeBuild(); });
        head.appendChild(cancel);
        job.appendChild(head);
        var bar = document.createElement("div");
        bar.className = "craftBar";
        bar.innerHTML = '<div class="craftFill build" style="width:' + pct + '%"></div>';
        job.appendChild(bar);
        panel.appendChild(job);
      }
    }

    return {
      get craftQueue() { return craftQueue; }, set craftQueue(value) { craftQueue = value; },
      get activeBuild() { return activeBuild; }, set activeBuild(value) { activeBuild = value; }, nearCampfire, queuedCraft, refundCost, craftTool,
      craftVessel, craftItem, buildingGhost, updateConstructionVisual, startLargeBuild, removeConstructionSite, PAN_NEEDED, updateCooking,
      updateCrafting, refreshCraftPanel
    };
  }

  InselAdventure.Crafting = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Crafting;
})(typeof window !== "undefined" ? window : globalThis);
