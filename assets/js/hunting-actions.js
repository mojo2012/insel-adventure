/**
 * Insel Adventure - bow and spear: aiming, projectiles, game and its meat.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, lerp, smooth, waterLevelAt, groundH, scene, camera, mat, tire, forestStreamer, treeRegistry, boulders, refreshToolVisibility, seaLife,
      ITEMS, controlHeading, S, hunt, wildlife, noiseBurst, sfx, discoverItem, recordDiscovery, equipTool, toast, refreshHUD, bumpChip, beginAction,
      absHours, chipBurst
    } = game;

    /* ---------- Hunting: bow, spear, projectiles ---------- */
    var projectiles = [];
    var thrownSpear = null;
    function projectileMesh(kind) {
      var g = new THREE.Group();
      var shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, kind === "spear" ? 1.7 : 0.72, 6),
        mat(0x9a6b3f, 0.85, true));
      shaft.rotation.x = Math.PI / 2;
      var tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6),
        mat(0xb9c2c9, 0.4, true));
      tip.rotation.x = Math.PI / 2;
      tip.position.z = kind === "spear" ? 0.9 : 0.42;
      g.add(shaft, tip);
      scene.add(g);
      return g;
    }
    function aimDirection() {
      var flat = Math.cos(S.pitch);
      return {
        x: -Math.sin(S.yaw) * flat,
        y: -Math.sin(S.pitch) + 0.06,
        z: -Math.cos(S.yaw) * flat
      };
    }
    function launchProjectile(kind, speed, velocity, from, remote) {
      var dir = aimDirection();
      var len = Math.hypot(dir.x, dir.y, dir.z) || 1;
      if (!remote) S.face = Math.atan2(dir.x, dir.z);
      var p = {
        kind: kind,
        x: from ? from.x : S.px + dir.x * 0.6,
        y: from ? from.y : S.py + 1.45,
        z: from ? from.z : S.pz + dir.z * 0.6,
        vx: velocity ? velocity.x : dir.x / len * speed,
        vy: velocity ? velocity.y : dir.y / len * speed,
        vz: velocity ? velocity.z : dir.z / len * speed,
        mesh: projectileMesh(kind), life: 6, stuck: false, remote: !!remote
      };
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      projectiles.push(p);
      return p;
    }
    /* ---------- Bow aiming through the figure's own eyes ----------
       Holding the action with the bow equipped draws the string and
       moves the camera into first person: a small marker in the middle
       of the picture (the mouse-steering dot, with a ring that fills
       while drawing) is exactly where the arrow goes. Mouse, touch
       drag, keys and the gamepad's right stick aim; letting go looses
       the arrow along the marker with gravity drop, Esc / right mouse
       / tool switch lowers the bow without spending an arrow. After
       the shot or a cancel the camera blends back behind the figure.
       share runs 0 (behind) to 1 (own eyes), like ownEyes in tight
       rooms; pitchBefore is the outside view to return to. */
    var bowAim = {
      draw: new InselAdventure.BowAim.Draw(), share: 0, source: null,
      pitchBefore: null, pitchFrom: 0, looked: false, nocked: false,
      releasedAt: 0
    };
    function bowDrawing() { return bowAim.draw.drawing; }
    function canBowAim() {
      return S.mode === "playing" && !S.sleeping && S.tools.bow &&
        S.tools.equipped === "bow" && !S.swimming && !S.diving && !game.climbing.climb &&
        !S.resting && S.grounded && game.input.stance.want < 2 &&
        !document.body.classList.contains("dialogOpen") && !game.menus.choiceMenuOpen() &&
        !game.openCabinet && !S.inventoryOpen && !S.logbookOpen;
    }
    /** Begin drawing; source: "key" | "mouse" | "touch" | "pad". */
    function startBowDraw(source) {
      if (bowDrawing() || !canBowAim()) return false;
      if ((S.inv.arrow || 0) < 1) {
        toast("Keine Pfeile mehr. Stelle Pfeile aus 1 Ast, 1 Stein und 1 Grasbüschel her (Taste B, Versorgung) — das ergibt 3 Stück.");
        sfx.denied();
        return false;
      }
      if (S.stamina < 2) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return false;
      }
      if (game.playerAction && !game.MOVES[game.playerAction.type].upper) game.playerAction = null;
      bowAim.pitchBefore = S.pitch;
      bowAim.looked = false;
      /* Keys, touch and gamepad aim where the figure faces; the mouse
         already aims with the view, so its direction stays. */
      if (game.inputMode !== "mouse") S.yaw = S.face + Math.PI;
      S.pitch = clamp(S.pitch, -0.35, 0.35) * 0.25;
      bowAim.source = source;
      bowAim.nocked = true;
      bowAim.draw.start();
      noiseBurst(0.10, 1500, 0.05);
      return true;
    }
    /** Lower the bow without a shot; no arrow is spent. */
    function cancelBowDraw(quiet) {
      if (!bowAim.draw.cancel()) return false;
      bowAim.source = null;
      bowAim.nocked = false;
      bowAim.pitchFrom = S.pitch;
      if (!quiet) noiseBurst(0.08, 900, 0.04);
      return true;
    }
    /** Loose the arrow along the centre marker. */
    function releaseBowDraw() {
      if (!bowDrawing()) return false;
      var sway = bowAim.draw.sway();
      var shot = bowAim.draw.release();
      bowAim.source = null;
      bowAim.nocked = false;
      bowAim.pitchFrom = S.pitch;
      bowAim.releasedAt = performance.now();
      if ((S.inv.arrow || 0) < 1) return false;
      S.inv.arrow -= 1;
      /* A long hold sways a little; the marker shows the middle. */
      var yaw = S.yaw + Math.sin(performance.now() / 640) * sway;
      var pitch = S.pitch + Math.cos(performance.now() / 530) * sway * 0.7;
      var velocity = InselAdventure.BowAim.velocity(yaw, pitch, shot.power);
      var dir = InselAdventure.BowAim.direction(yaw, pitch);
      var eyeY = S.py - game.footing.sink + game.input.stance.eye - 0.07;
      var from = { x: S.px + dir.x * 0.45, y: eyeY + dir.y * 0.45,
        z: S.pz + dir.z * 0.45 };
      S.face = Math.atan2(dir.x, dir.z);
      noiseBurst(0.12, 1800, 0.14);
      var p = launchProjectile("arrow", shot.speed, velocity, from);
      if (game.session.mp.role) {
        var msg = { t: "shot", id: game.session.mp.myId,
          shot: { x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz } };
        if (game.session.mp.role === "host") game.session.mpBroadcast(msg);
        else game.session.mpSend(game.session.mp.hostConn, msg);
      }
      refreshHUD();
      game.saving.saveGame("action");
      return true;
    }
    /** A shot from another player: show the flight, resolve nothing. */
    function remoteShot(shot) {
      if (!shot) return;
      launchProjectile("arrow", 0,
        { x: shot.vx, y: shot.vy, z: shot.vz },
        { x: shot.x, y: shot.y, z: shot.z }, true);
    }
    /* The bow in first person, low in the picture so the marker stays
       free; the string and nocked arrow pull back with the draw. */
    var bowView = null, bowString = null, bowArrowView = null;
    function buildBowView() {
      var g = new THREE.Group();
      var limbMat = new THREE.MeshStandardMaterial({ color: 0x6d4c2f, roughness: 0.75 });
      var wrap = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.9 });
      [[1], [-1]].forEach(function (side) {
        var seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.010, 0.015, 0.58, 7), limbMat);
        seg.position.set(0, side[0] * 0.29, -0.035);
        seg.rotation.x = -side[0] * 0.15;
        g.add(seg);
        var tip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 7, 6), wrap);
        tip.position.set(0, side[0] * 0.575, -0.078);
        g.add(tip);
      });
      var grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.12, 8), wrap);
      g.add(grip);
      bowString = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, -0.575, -0.078), new THREE.Vector3(0, 0, -0.02),
          new THREE.Vector3(0, 0.575, -0.078)]),
        new THREE.LineBasicMaterial({ color: 0xe8e4d4 }));
      g.add(bowString);
      bowArrowView = new THREE.Group();
      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.66, 6),
        new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.85 }));
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = -0.30;
      var tipMesh = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 6),
        new THREE.MeshStandardMaterial({ color: 0xb9c2c9, roughness: 0.4 }));
      tipMesh.rotation.x = -Math.PI / 2;
      tipMesh.position.z = -0.65;
      bowArrowView.add(shaft, tipMesh);
      bowArrowView.position.set(0.035, 0.012, 0);
      g.add(bowArrowView);
      g.position.set(-0.21, -0.16, -0.52);
      g.rotation.z = 0.06;
      g.visible = false;
      camera.add(g);
      scene.add(camera);
      return g;
    }
    /** Advance the draw, the camera blend and the bow view. */
    function updateBowAim(dt, tNow) {
      if (bowDrawing()) {
        if (!canBowAim()) cancelBowDraw(true);
        else {
          var cost = bowAim.draw.step(dt);
          tire(cost);
          S.face = S.yaw + Math.PI;
          if (S.stamina <= 0) {
            cancelBowDraw(true);
            toast("Die Arme zittern — du senkst den Bogen. Ruhe dich aus (Taste X).");
          }
        }
      }
      var goal = bowDrawing() ? 1 : 0;
      bowAim.share = clamp(bowAim.share +
        (goal ? dt / 0.32 : -dt / 0.42), 0, 1);
      /* Blend the view back to the outside pitch while leaving, unless
         the player is already looking around again. */
      if (!bowDrawing() && bowAim.share > 0 && bowAim.pitchBefore != null &&
          !bowAim.looked) {
        S.pitch = lerp(bowAim.pitchBefore, bowAim.pitchFrom,
          smooth(0, 1, bowAim.share));
      }
      if (!bowDrawing() && bowAim.share === 0) bowAim.pitchBefore = null;
      if (!bowView) bowView = buildBowView();
      var show = bowAim.share > 0.45 && (bowDrawing() || bowAim.nocked);
      bowView.visible = show;
      if (show) {
        var power = bowDrawing() ? bowAim.draw.power : 0;
        var pull = power * 0.16;
        var pos = bowString.geometry.attributes.position;
        pos.setZ(1, -0.02 + pull);
        pos.needsUpdate = true;
        bowArrowView.visible = bowAim.nocked;
        bowArrowView.position.z = pull * 0.9;
        bowView.position.y = -0.16 + Math.sin(tNow * 1.7) * 0.0025 -
          bowAim.draw.sway() * 1.4 * Math.sin(tNow * 2.4);
      }
    }
    function nearestAnimal(maxDist, frontOnly) {
      var best = null, bestD = maxDist;
      wildlife.list().forEach(function (a) {
        if (a.dead || a.flight) return;
        var at = a.brain || a;
        var d = Math.hypot(at.x - S.px, at.z - S.pz);
        if (d >= bestD) return;
        if (frontOnly && !InselAdventure.ActionSector.inForward(S.px, S.pz, controlHeading(), at.x, at.z)) return;
        bestD = d;
        best = a;
      });
      return best;
    }
    function animalCentre(a) {
      var at = a.brain || a;
      var y = a.y != null ? a.y : groundH(at.x, at.z);
      return { x: at.x, y: y + 0.75 * (a.size || 1), z: at.z };
    }
    var GAME_NAMES = { deer: "Hirsch", boar: "Wildschwein", iguana: "Leguan" };
    /** Game animals as the hunting rules see them. */
    function gameAround() {
      return wildlife.list().filter(function (a) { return a.brain && InselAdventure.Hunt.isGame(a.kind); }).map(function (a) {
        return { ref: a, kind: a.kind, size: a.size, dead: a.dead, x: a.brain.x,
          y: a.y == null ? groundH(a.brain.x, a.brain.z) : a.y, z: a.brain.z,
          heading: a.brain.heading, speed: a.brain.speed };
      });
    }
    /** A carcass at the feet comes first: butcher it with the knife. */
    function huntAction(act) {
      if (S.swimming || game.climbing.climb || S.resting || !S.grounded) return null;
      var near = null, least = 2.2;
      gameAround().forEach(function (a) {
        var d = Math.hypot(a.x - S.px, a.z - S.pz);
        if (a.dead && d < least && Math.abs(a.y - S.py) < 2) { least = d; near = a; }
      });
      if (!near) return null;
      var name = GAME_NAMES[near.kind], can = S.tools.knife;
      return { kind: can ? "butcher" : "info", animal: near.ref,
        label: name + (can ? " zerlegen" : ""), x: near.x, z: near.z, markerScale: 1.2,
        prompt: can ? "<b>E</b> — " + name + " zerlegen"
          : name + ": zum Zerlegen brauchst du ein Messer (Taste <b>B</b>)",
        info: "Zum Zerlegen brauchst du ein Messer (1 Holz, 1 Stein — Taste B)." };
    }
    function butcher(animal) {
      beginAction("pick", { x: animal.brain.x, z: animal.brain.z, r: 0.35 }, function () {
        if (!animal.dead || animal.gone) return;
        animal.gone = true;
        var meat = InselAdventure.Hunt.meatOf(animal);
        hunt.take(animal.herd, absHours());
        wildlife.remove(animal);
        S.inv.meat = (S.inv.meat || 0) + meat;
        discoverItem("meat");
        bumpChip("meat");
        sfx.pickup();
        toast("+" + meat + " rohes Fleisch — brate es am Lagerfeuer oder räuchere es im Räucherofen.");
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function hitAnimal(a, damage, from, weapon) {
      if (!a || a.dead) return;
      if (InselAdventure.Hunt.isGame(a.kind)) {
        /* Deer, boar and iguana: a hit on a calm animal counts more, and
           the body stays lying there to be butchered with the knife. */
        var calm = a.brain && a.brain.state !== "flee" && a.brain.state !== "alert";
        var down = weapon ? InselAdventure.Hunt.wound(a, weapon, calm)
          : (a.life = (a.life == null ? InselAdventure.Hunt.GAME[a.kind].life : a.life) - 30) <= 0;
        var centre0 = animalCentre(a);
        chipBurst(centre0.x, centre0.y, centre0.z, 0xb8433a, 10, 1.6, 1.4);
        noiseBurst(0.12, 300, 0.3);
        if (down) {
          wildlife.fell(a);
          recordDiscovery("milestone", "hunt", "Erstes Tier erlegt");
          toast(GAME_NAMES[a.kind] + " erlegt. " + (S.tools.knife
            ? "Mit E zerlegst du die Beute."
            : "Zum Zerlegen brauchst du ein Messer (Taste B)."));
        } else {
          if (a.brain && a.brain.startle) a.brain.startle(from || { x: S.px, z: S.pz });
          toast("Getroffen! " + (a.kind === "boar"
            ? "Das Wildschwein flieht verletzt."
            : "Der " + GAME_NAMES[a.kind] + " flieht verletzt."));
        }
        wildlife.scare(a.brain.x, a.brain.z, 14);
        refreshHUD();
        game.saving.saveGame("action");
        return;
      }
      if (a.hp == null) a.hp = InselAdventure.HuntingRules.HEALTH[a.kind] || 2;
      a.hp -= damage;
      if (a.brain && a.brain.startle) a.brain.startle(from || { x: S.px, z: S.pz });
      var centre = animalCentre(a);
      chipBurst(centre.x, centre.y, centre.z, 0xb8433a, 10, 1.6, 1.4);
      if (a.hp > 0) {
        toast("Getroffen! Das Tier flieht — noch ein Treffer wäre nötig.");
        return;
      }
      a.dead = true;
      if (a.model && a.model.root) a.model.root.visible = false;
      var loot = InselAdventure.HuntingRules.lootFor(a.kind);
      var names = { deer: "Reh", boar: "Wildschwein", monkey: "Affe",
        iguana: "Leguan", macaw: "Ara", fish: "Fisch" };
      Object.keys(loot).forEach(function (type) {
        S.inv[type] = (S.inv[type] || 0) + loot[type];
        bumpChip(type);
        if (type === "meat") discoverItem("meat");
      });
      sfx.pickup();
      toast((names[a.kind] || "Tier") + " erlegt: +" +
        Object.keys(loot).map(function (t) {
          return loot[t] + " " + ITEMS[t].label;
        }).join(", ") + ".");
      recordDiscovery("milestone", "hunt", "Erstes Tier erlegt");
      refreshHUD();
      game.saving.saveGame("action");
    }
    function throwSpear() {
      if (!S.tools.spear || S.tools.equipped !== "spear" || thrownSpear) return;
      if (S.stamina < 3) {
        toast("Du bist erschöpft. Ruhe dich aus oder setze dich hin (Taste X).");
        sfx.denied();
        return;
      }
      beginAction("throw", { x: S.px + Math.sin(S.face), z: S.pz + Math.cos(S.face), r: 0.4, stay: true }, function () {
        tire(2);
        noiseBurst(0.14, 1400, 0.12);
        /* Looking at game in reach: the throw is aimed at it, leading a
           running animal; nobody throws exactly the same twice. */
        var dir = aimDirection(), len = Math.hypot(dir.x, dir.y, dir.z) || 1;
        var from = { x: S.px + dir.x / len * 0.6, y: S.py + 1.45, z: S.pz + dir.z / len * 0.6 };
        var prey = InselAdventure.Hunt.pick({ x: S.px, y: S.py, z: S.pz }, controlHeading(), "spear", gameAround());
        var velocity = prey && InselAdventure.Hunt.aim(from, prey, "spear");
        if (velocity) {
          var off = (Math.random() + Math.random() - 1) * 0.018;
          velocity = { x: velocity.x + velocity.z * off,
            y: velocity.y + (Math.random() - 0.5) * 0.3,
            z: velocity.z - velocity.x * off };
        }
        thrownSpear = launchProjectile("spear", 26, velocity);
        refreshToolVisibility();
        game.saving.saveGame("action");
      });
    }
    function thrustSpear(a) {
      if (!a || thrownSpear) return;
      beginAction("thrust", { x: (a.brain || a).x, z: (a.brain || a).z, r: 0.5 }, function () {
        tire(1.6);
        noiseBurst(0.12, 1200, 0.14);
        if (!a.dead && Math.hypot((a.brain || a).x - S.px, (a.brain || a).z - S.pz) < 3.2) {
          hitAnimal(a, InselAdventure.HuntingRules.DAMAGE.spearMelee);
        } else {
          toast("Daneben — das Tier ist schon weg.");
        }
        refreshHUD();
      });
    }
    /** Nearest stuck arrow of one's own, for picking it back up. */
    function stuckArrowNear() {
      var best = null, least = 2.0;
      projectiles.forEach(function (p) {
        if (p.kind !== "arrow" || !p.stuck || p.remote) return;
        var d = Math.hypot(p.x - S.px, p.z - S.pz);
        if (d < least && Math.abs(p.y - S.py) < 2.4) { least = d; best = p; }
      });
      return best;
    }
    function retrieveArrow(p) {
      if (!p || !p.stuck) return;
      beginAction("pick", { x: p.x, z: p.z, r: 0.2 }, function () {
        scene.remove(p.mesh);
        projectiles = projectiles.filter(function (q) { return q !== p; });
        S.inv.arrow = (S.inv.arrow || 0) + 1;
        bumpChip("arrow");
        sfx.pickup();
        toast("Pfeil wieder aufgehoben (" + S.inv.arrow + " Pfeile dabei).");
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    /** Trunk or boulder at a point, or null: arrows stick in both. */
    function projectileSolid(x, y, z) {
      var entries = forestStreamer.entriesNear(x, z, 1.2);
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i], gy = groundH(e.x, e.z);
        if (Math.hypot(x - e.x, z - e.z) < Math.max(0.20, e.r || 0.3) &&
            y > gy && y < gy + Math.min(e.height || 8, 14) * 0.8) return "tree";
      }
      for (var k = 0; k < treeRegistry.length; k++) {
        var t = treeRegistry[k];
        if (t.felled || Math.abs(t.x - x) > 1.2 || Math.abs(t.z - z) > 1.2) continue;
        var tg = groundH(t.x, t.z);
        if (Math.hypot(x - t.x, z - t.z) <
              Math.max(0.20, t.collider ? t.collider.r : 0.3) &&
            y > tg && y < tg + Math.min(t.height || 8, 14) * 0.8) return "tree";
      }
      for (var b = 0; b < boulders.length; b++) {
        var rock = boulders[b];
        if (rock.gone || Math.abs(rock.x - x) > 2 || Math.abs(rock.z - z) > 2) continue;
        if (Math.hypot(x - rock.x, z - rock.z) < rock.s * 0.92 &&
            y < groundH(rock.x, rock.z) + rock.s * 1.15) return "rock";
      }
      return null;
    }
    function retrieveSpear() {
      if (!thrownSpear || !thrownSpear.stuck) return;
      var p = thrownSpear;
      beginAction("pick", { x: p.x, z: p.z, r: 0.2 }, function () {
        scene.remove(p.mesh);
        projectiles = projectiles.filter(function (q) { return q !== p; });
        thrownSpear = null;
        equipTool("spear", false);
        refreshToolVisibility();
        sfx.pickup();
        toast("Speer wieder aufgehoben.");
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function updateProjectiles(dt) {
      for (var i = projectiles.length - 1; i >= 0; i--) {
        var p = projectiles[i];
        if (p.stuck) continue;
        p.life -= dt;
        /* Substeps keep a fast arrow from tunnelling through a trunk
           or an animal between two frames. */
        var speed = Math.hypot(p.vx, p.vy, p.vz);
        var steps = Math.max(3, Math.min(16, Math.ceil(speed * dt / 0.16)));
        var done = false, stuckIn = null;
        for (var step = 0; step < steps && !done; step++) {
          InselAdventure.HuntingRules.stepProjectile(p, dt / steps);
          if (!p.remote) {
            var hit = null;
            wildlife.list().forEach(function (a) {
              if (hit || a.dead) return;
              var centre = animalCentre(a);
              if (InselAdventure.HuntingRules.hitsSphere(p, centre, 0.85 * (a.size || 1) + 0.25)) hit = a;
            });
            if (hit) {
              hitAnimal(hit, p.kind === "spear"
                ? InselAdventure.HuntingRules.DAMAGE.spearThrow : InselAdventure.HuntingRules.DAMAGE.bow,
                { x: S.px, z: S.pz }, p.kind === "spear" ? "spear" : "bow");
              done = true;
              break;
            }
          }
          var solid = projectileSolid(p.x, p.y, p.z);
          if (solid) {
            if (!p.remote) {
              chipBurst(p.x, p.y, p.z, solid === "tree" ? 0x8a6544 : 0x9a8a72,
                6, 1.2, 1.0);
              noiseBurst(0.08, solid === "tree" ? 700 : 420, 0.10);
              if (p.kind === "arrow") {
                toast(solid === "tree"
                  ? "Der Pfeil steckt im Baum — mit E holst du ihn zurück."
                  : "Der Pfeil prallt am Felsen ab und bleibt liegen — mit E holst du ihn zurück.");
              }
            }
            stuckIn = solid;
            done = true;
            break;
          }
          var wl = waterLevelAt(p.x, p.z);
          if (p.y <= wl && wl > groundH(p.x, p.z)) {
            if (!p.remote) {
              var seen = seaLife.visibleFishNear(p.x, p.z, 1.5);
              if (seen.count > 0) {
                S.inv.fish = (S.inv.fish || 0) + 1;
                S.totals.sea = (S.totals.sea || 0) + 1;
                bumpChip("fish");
                seaLife.scatterFish(p.x, p.z, 4, true, performance.now() / 1000);
                sfx.splash();
                toast("+1 Fisch getroffen!");
                refreshHUD();
                game.saving.saveGame("action");
              } else {
                sfx.splash();
                chipBurst(p.x, wl + 0.1, p.z, 0x9fd4e8, 8, 1.4, 1.6);
                if (p.kind === "arrow") toast("Der Pfeil versinkt im Wasser.");
              }
            }
            done = true;
            break;
          }
          if (p.y <= groundH(p.x, p.z) + 0.05) {
            if (!p.remote) {
              chipBurst(p.x, p.y + 0.1, p.z, 0x9a8a72, 7, 1.4, 1.2);
              wildlife.scare(p.x, p.z, 9);
            }
            stuckIn = "ground";
            done = true;
            break;
          }
        }
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
        if (done || p.life <= 0) {
          if (p.kind === "spear" && !p.remote) {
            p.stuck = true;
            p.y = Math.max(p.y, groundH(p.x, p.z) + 0.35);
            p.mesh.position.set(p.x, p.y, p.z);
            toast("Der Speer steckt fest — gehe hin und hebe ihn mit E wieder auf.");
            game.saving.saveGame("action");
          } else if (p.kind === "arrow" && stuckIn && !p.remote) {
            /* The arrow stays where it landed and can be picked back
               up; only the newest few are kept. */
            p.stuck = true;
            if (stuckIn === "ground") p.y = Math.max(p.y, groundH(p.x, p.z) + 0.10);
            if (stuckIn === "rock") p.y = Math.max(p.y, groundH(p.x, p.z) + 0.12);
            p.mesh.position.set(p.x, p.y, p.z);
            var stuck = projectiles.filter(function (q) {
              return q.kind === "arrow" && q.stuck && !q.remote;
            });
            while (stuck.length > InselAdventure.BowAim.MAX_STUCK) {
              var oldest = stuck.shift();
              scene.remove(oldest.mesh);
              projectiles = projectiles.filter(function (q) { return q !== oldest; });
            }
            game.saving.saveGame("action");
          } else {
            scene.remove(p.mesh);
            projectiles.splice(i, 1);
          }
        }
      }
    }

    return {
      get projectiles() { return projectiles; }, set projectiles(value) { projectiles = value; },
      get thrownSpear() { return thrownSpear; }, set thrownSpear(value) { thrownSpear = value; }, projectileMesh, bowAim, bowDrawing, canBowAim,
      startBowDraw, cancelBowDraw, releaseBowDraw, remoteShot, updateBowAim, nearestAnimal, GAME_NAMES, gameAround, huntAction, butcher, throwSpear,
      thrustSpear, stuckArrowNear, retrieveArrow, retrieveSpear, updateProjectiles
    };
  }

  InselAdventure.HuntingActions = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.HuntingActions;
})(typeof window !== "undefined" ? window : globalThis);
