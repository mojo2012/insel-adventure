/**
 * Insel Adventure - bow and spear: aiming, projectiles, game and its meat.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(THREE, game) {
    var {
      clamp, waterLevelAt, groundH, scene, camera, mat, tire, forestStreamer, treeRegistry, boulders, refreshToolVisibility, seaLife,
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
        mesh: projectileMesh(kind), life: 6, stuck: false, remote: !!remote,
        /* Past its carrying range the shot is spent and falls. */
        ox: 0, oz: 0, spent: false,
        range: InselAdventure.BowAim.maxRange(kind === "spear" ? "spear" : "bow")
      };
      p.ox = p.x; p.oz = p.z;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      projectiles.push(p);
      return p;
    }
    /* ---------- Aiming bow and spear over the shoulder ----------
       Holding the action with the bow or spear equipped draws the
       string or winds up the throw while the camera slides to the
       side (player-view.js), so the arc of the flight is seen from
       the side instead of foreshortened from behind. White dots
       show the flight path with gravity drop and a ring marks
       where the arrow or spear will land; both follow the aim and
       the growing power, and the dots end where the shot is spent
       (BowAim.maxRange). Mouse, touch drag, arrow keys and the
       gamepad's right stick aim (sideways turns the figure, up/down
       raises and lowers the shot); letting go looses it along the
       dots, Esc / right mouse / tool switch lowers the weapon
       without spending anything. A spear still thrusts in melee
       when game stands close in front (interaction-prompt). */
    var bowAim = {
      draw: new InselAdventure.BowAim.Draw(), source: null, kind: null,
      elevation: 0.05, releasedAt: 0, loose: false
    };
    function bowDrawing() { return bowAim.draw.drawing; }
    function canAim(kind) {
      return S.mode === "playing" && !S.sleeping && S.tools[kind] &&
        S.tools.equipped === kind && !S.swimming && !S.diving && !game.climbing.climb && !S.skid &&
        !S.resting && S.grounded && game.input.stance.want < 2 &&
        !document.body.classList.contains("dialogOpen") && !game.menus.choiceMenuOpen() &&
        !game.openCabinet && !S.inventoryOpen && !S.logbookOpen &&
        (kind !== "spear" || !thrownSpear);
    }
    /** Begin drawing/winding up; source: "key" | "mouse" | "touch" | "pad". */
    function startAim(kind, source) {
      if (bowDrawing() || !canAim(kind)) return false;
      if (kind === "bow" && (S.inv.arrow || 0) < 1) {
        toast(phrase("huntingActions.noArrowsLeftMake"));
        sfx.denied();
        return false;
      }
      if (S.stamina < (kind === "spear" ? 3 : 2)) {
        toast(phrase("huntingActions.exhaustedRestSitDown"));
        sfx.denied();
        return false;
      }
      if (game.playerAction && !game.MOVES[game.playerAction.type].upper) game.playerAction = null;
      /* Keys, touch and gamepad aim where the figure faces; the mouse
         already aims with the view, so its direction stays. */
      if (game.inputMode !== "mouse") S.yaw = S.face + Math.PI;
      bowAim.kind = kind;
      bowAim.elevation = 0.05;
      bowAim.source = source;
      bowAim.loose = false;
      bowAim.draw.start();
      noiseBurst(0.10, kind === "bow" ? 1500 : 1100, 0.05);
      return true;
    }
    function startBowDraw(source) { return startAim("bow", source); }
    function startSpearAim(source) { return startAim("spear", source); }
    /** Lower the weapon without a shot; nothing is spent. */
    function cancelAim(quiet) {
      if (!bowAim.draw.cancel()) return false;
      bowAim.source = null;
      bowAim.kind = null;
      hideTrajectory();
      if (!quiet) noiseBurst(0.08, 900, 0.04);
      return true;
    }
    function cancelBowDraw(quiet) { return cancelAim(quiet); }
    /**
     * Where the shot starts and how fast it leaves right now, sway of
     * a long hold included, so the white dots and the real flight
     * always agree.
     */
    function aimShot(tNow) {
      var sway = bowAim.draw.sway();
      var yaw = S.yaw + Math.sin(tNow / 0.64) * sway;
      var pitch = -bowAim.elevation + Math.cos(tNow / 0.53) * sway * 0.7;
      var dir = InselAdventure.BowAim.direction(yaw, pitch);
      var speed = InselAdventure.BowAim.speedFor(bowAim.kind, bowAim.draw.power);
      var shoulderY = S.py - game.footing.sink + game.input.stance.eye - 0.07;
      return {
        from: { x: S.px + dir.x * 0.45, y: shoulderY + dir.y * 0.45,
          z: S.pz + dir.z * 0.45 },
        velocity: { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed },
        dir: dir, speed: speed
      };
    }
    /** What a point of the flight would hit, in projectile order. */
    function flightStop(p) {
      var hit = null;
      wildlife.list().forEach(function (a) {
        if (hit || a.dead) return;
        if (InselAdventure.HuntingRules.hitsSphere(p, animalCentre(a),
            0.85 * (a.size || 1) + 0.25)) hit = "animal";
      });
      if (hit) return hit;
      if (projectileSolid(p.x, p.y, p.z)) return "solid";
      var wl = waterLevelAt(p.x, p.z);
      if (p.y <= wl && wl > groundH(p.x, p.z)) return "water";
      if (p.y <= groundH(p.x, p.z) + 0.05) return "ground";
      return null;
    }
    /* The white flight dots: a row of round dots along the arc,
       drawn over the world so the landing point stays visible,
       with a ring and dot at impact. Dots, not a line: from the
       side camera each dot is a step of the flight, and the gaps
       between them show how fast and how far it still carries.
       The dot has a dark rim so it reads against a bright sky. */
    var TRAJ_MAX = 160;
    var trajGeo = new THREE.BufferGeometry();
    trajGeo.setAttribute("position", new THREE.BufferAttribute(
      new Float32Array(TRAJ_MAX * 3), 3));
    var trajLine = (function () {
      var cv = document.createElement("canvas"); cv.width = cv.height = 64;
      var c = cv.getContext("2d");
      c.beginPath(); c.arc(32, 32, 26, 0, 6.2832);
      c.fillStyle = "rgba(30,26,20,0.55)"; c.fill();
      c.beginPath(); c.arc(32, 32, 19, 0, 6.2832);
      c.fillStyle = "rgba(255,255,255,0.98)"; c.fill();
      var dots = new THREE.Points(trajGeo, new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(cv), size: 0.30, sizeAttenuation: true,
        transparent: true, opacity: 0.95, depthTest: false,
        depthWrite: false }));
      dots.visible = false; dots.renderOrder = 20;
      dots.frustumCulled = false;
      scene.add(dots);
      return dots;
    })();
    var impactMark = new THREE.Group();
    var impactRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.23, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true,
        opacity: 0.95, depthTest: false, depthWrite: false,
        side: THREE.DoubleSide }));
    var impactDot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16),
      impactRing.material);
    impactMark.add(impactRing, impactDot);
    impactMark.visible = false; impactMark.renderOrder = 21;
    impactRing.renderOrder = 21; impactDot.renderOrder = 21;
    scene.add(impactMark);
    function hideTrajectory() {
      trajLine.visible = false;
      impactMark.visible = false;
    }
    function updateTrajectory(tNow) {
      var shot = aimShot(tNow);
      var path = InselAdventure.BowAim.trajectory(shot.from, shot.velocity,
        flightStop, InselAdventure.BowAim.maxRange(bowAim.kind));
      /* One dot every step of the flight, a little wider apart the
         farther it flies, so the whole arc stays a readable row. */
      var pos = trajGeo.attributes.position.array, count = 0;
      /* The first dot waits until the shot has left the figure. */
      var spacing = bowAim.kind === "spear" ? 0.7 : 1.0, walked = -1.1;
      for (var i = 1; i < path.points.length && count < TRAJ_MAX; i++) {
        var a = path.points[i - 1], b = path.points[i];
        walked += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        if (walked < spacing) continue;
        walked = 0;
        pos[count * 3] = b.x; pos[count * 3 + 1] = b.y;
        pos[count * 3 + 2] = b.z;
        count++;
      }
      trajGeo.setDrawRange(0, count);
      trajGeo.attributes.position.needsUpdate = true;
      trajLine.visible = count > 0;
      impactMark.position.set(path.impact.x, path.impact.y, path.impact.z);
      impactMark.quaternion.copy(camera.quaternion);
      /* The ring grows with its distance, so a far landing point
         reads as clearly as a near one. */
      var far = Math.hypot(path.impact.x - camera.position.x,
        path.impact.y - camera.position.y,
        path.impact.z - camera.position.z);
      var pulse = (1 + Math.sin(tNow * 6) * 0.12) *
        Math.max(1, Math.min(3.2, far * 0.055));
      impactMark.scale.set(pulse, pulse, pulse);
      impactMark.visible = !!path.hit;
      return path;
    }
    /** Loose the arrow / throw the spear along the white dots. */
    function releaseAim() {
      if (!bowDrawing()) return false;
      var kind = bowAim.kind;
      var shot = aimShot(performance.now() / 1000);
      bowAim.draw.release();
      bowAim.source = null;
      bowAim.kind = null;
      bowAim.releasedAt = performance.now();
      hideTrajectory();
      if (kind === "bow") {
        if ((S.inv.arrow || 0) < 1) return false;
        S.inv.arrow -= 1;
      } else {
        tire(2);
        beginAction("throw", { x: S.px + Math.sin(S.face),
          z: S.pz + Math.cos(S.face), r: 0.4, stay: true }, null);
      }
      S.face = Math.atan2(shot.dir.x, shot.dir.z);
      noiseBurst(0.12, kind === "bow" ? 1800 : 1400, 0.14);
      var p = launchProjectile(kind === "bow" ? "arrow" : "spear",
        shot.speed, shot.velocity, shot.from);
      if (kind === "spear") {
        thrownSpear = p;
        refreshToolVisibility();
      }
      if (game.session.mp.role) {
        var msg = { t: "shot", id: game.session.mp.myId,
          shot: { kind: p.kind, x: p.x, y: p.y, z: p.z,
            vx: p.vx, vy: p.vy, vz: p.vz } };
        if (game.session.mp.role === "host") game.session.mpBroadcast(msg);
        else game.session.mpSend(game.session.mp.hostConn, msg);
      }
      refreshHUD();
      game.saving.saveGame("action");
      return true;
    }
    /** The mouse button is up: a mere click still draws far enough for a real shot. */
    function releaseClick() {
      if (!bowDrawing()) return;
      if (bowAim.draw.held < InselAdventure.BowAim.CLICK_DRAW) bowAim.loose = true;
      else releaseAim();
    }
    function releaseBowDraw() { return releaseAim(); }
    /** A shot from another player: show the flight, resolve nothing. */
    function remoteShot(shot) {
      if (!shot) return;
      launchProjectile(shot.kind === "spear" ? "spear" : "arrow", 0,
        { x: shot.vx, y: shot.vy, z: shot.vz },
        { x: shot.x, y: shot.y, z: shot.z }, true);
    }
    /** Advance the draw, the arrow-key aim and the white dots. */
    function updateBowAim(dt, tNow) {
      if (!bowDrawing()) { hideTrajectory(); return; }
      if (!canAim(bowAim.kind)) { cancelAim(true); return; }
      var cost = bowAim.draw.step(dt);
      tire(cost);
      S.face = S.yaw + Math.PI;
      /* Arrow keys aim while holding: left/right turn, up/down raise
         and lower the shot (WASD still walks, slowly). */
      var keys = game.input && game.input.keys;
      if (keys) {
        if (keys.ArrowLeft) S.yaw += dt * 1.6;
        if (keys.ArrowRight) S.yaw -= dt * 1.6;
        if (keys.ArrowUp) bowAim.elevation += dt * 0.9;
        if (keys.ArrowDown) bowAim.elevation -= dt * 0.9;
        bowAim.elevation = clamp(bowAim.elevation, -0.6, 1.0);
      }
      if (S.stamina <= 0) {
        var tiredKind = bowAim.kind;
        cancelAim(true);
        toast(tiredKind === "spear"
          ? phrase("huntingActions.armsTremblingLowerSpear")
          : phrase("huntingActions.armsTremblingLowerBow"));
        return;
      }
      if (bowAim.loose && bowAim.draw.held >= InselAdventure.BowAim.CLICK_DRAW) { releaseAim(); return; }
      updateTrajectory(tNow);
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
      return { x: at.x, y: y + (a.kind === "horse" ? 1.25 : 0.75) * (a.size || 1), z: at.z };
    }
    var GAME_NAMES = { deer: phrase("huntingActions.deer"), boar: phrase("huntingActions.wildBoar"), iguana: phrase("huntingActions.iguana") };
    /** Game animals as the hunting rules see them. */
    function gameAround() {
      return wildlife.list().filter(function (a) { return a.brain && InselAdventure.Hunt.isGame(a.kind); }).map(function (a) {
        return { ref: a, kind: a.kind, size: a.size, dead: a.dead, x: a.brain.x,
          y: a.y == null ? groundH(a.brain.x, a.brain.z) : a.y, z: a.brain.z,
          heading: a.brain.heading, speed: a.brain.speed };
      });
    }
    /** A carcass at the feet comes first: butcher it with the knife. */
    function huntAction() {
      if (S.swimming || game.climbing.climb || S.resting || !S.grounded) return null;
      var /** @type {any} */ near = null, least = 2.2;
      gameAround().forEach(function (a) {
        var d = Math.hypot(a.x - S.px, a.z - S.pz);
        if (a.dead && d < least && Math.abs(a.y - S.py) < 2) { least = d; near = a; }
      });
      if (!near) return null;
      var name = GAME_NAMES[near.kind], can = S.tools.knife;
      return { kind: can ? "butcher" : "info", animal: near.ref,
        label: can ? phrase("huntingActions.butcherName", { name }) : name, x: near.x, z: near.z, markerScale: 1.2,
        prompt: can ? phrase("huntingActions.butcherName2", { name })
          : phrase("huntingActions.nameButcherNeedKnife", { name }),
        info: phrase("huntingActions.butcherNeedKnife1") };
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
        toast(phrase("huntingActions.meatRawMeatRoast", { meat }));
        refreshHUD();
        game.saving.saveGame("action");
      });
    }
    function hitAnimal(a, damage, from, weapon) {
      if (!a || a.dead) return;
      /* Horses are not game: a hit only sends the herd galloping away. */
      if (a.kind === "horse") {
        if (a.brain && a.brain.startle) a.brain.startle(from || { x: S.px, z: S.pz });
        wildlife.scare(a.brain.x, a.brain.z, 30);
        toast(phrase("huntingActions.horseShiesGallopsOff"));
        return;
      }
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
          recordDiscovery("milestone", "hunt", phrase("logbook.milestones.hunt"));
          toast(S.tools.knife ? phrase("huntingActions.animalDownPressButcher", { animal: GAME_NAMES[a.kind] })
            : phrase("huntingActions.animalDownNeedKnife", { animal: GAME_NAMES[a.kind] }));
        } else {
          if (a.brain && a.brain.startle) a.brain.startle(from || { x: S.px, z: S.pz });
          toast(phrase("huntingActions.wounded." + a.kind));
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
        toast(phrase("huntingActions.hitAnimalFleesOne"));
        return;
      }
      a.dead = true;
      if (a.model && a.model.root) a.model.root.visible = false;
      var loot = InselAdventure.HuntingRules.lootFor(a.kind);
      var names = { deer: phrase("huntingActions.roeDeer"), boar: phrase("huntingActions.wildBoar"), monkey: phrase("huntingActions.monkey"),
        iguana: phrase("huntingActions.iguana"), macaw: phrase("huntingActions.macaw"), fish: phrase("huntingActions.fish") };
      Object.keys(loot).forEach(function (type) {
        S.inv[type] = (S.inv[type] || 0) + loot[type];
        bumpChip(type);
        if (type === "meat") discoverItem("meat");
      });
      sfx.pickup();
      toast(phrase("huntingActions.namesBroughtDownList", { names: names[a.kind] || phrase("huntingActions.animal"), list: Object.keys(loot).map(function (t) {
          return loot[t] + " " + (loot[t] === 1 ? ITEMS[t].label : ITEMS[t].plural);
        }).join(", ") }));
      recordDiscovery("milestone", "hunt", phrase("logbook.milestones.hunt"));
      refreshHUD();
      game.saving.saveGame("action");
    }
    /* Throwing is aiming now: hold to wind up along the white dots,
       release to throw. Kept under its old name for the interact key. */
    function throwSpear(source) { return startSpearAim(source || "key"); }
    function thrustSpear(a) {
      if (!a || thrownSpear) return;
      beginAction("thrust", { x: (a.brain || a).x, z: (a.brain || a).z, r: 0.5 }, function () {
        tire(1.6);
        noiseBurst(0.12, 1200, 0.14);
        if (!a.dead && Math.hypot((a.brain || a).x - S.px, (a.brain || a).z - S.pz) < 3.2) {
          hitAnimal(a, InselAdventure.HuntingRules.DAMAGE.spearMelee);
        } else {
          toast(phrase("huntingActions.missedAnimalAlreadyGone"));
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
        toast(phrase("huntingActions.arrowPickedUpAgain", { arrows: S.inv.arrow }));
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
        toast(phrase("huntingActions.spearPickedUpAgain"));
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
          /* Past its carrying range the shot is spent: it sheds its
             speed and drops where the white dots ended, and game
             beyond that point is safe from it. */
          if (!p.spent && Math.hypot(p.x - p.ox, p.z - p.oz) >= p.range) {
            p.spent = true;
          }
          if (p.spent) {
            var drag = Math.exp(-5 * dt / steps);
            p.vx *= drag; p.vz *= drag;
            if (p.vy > 0) p.vy *= drag;
          }
          InselAdventure.HuntingRules.stepProjectile(p, dt / steps);
          if (!p.remote && !p.spent) {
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
                  ? phrase("huntingActions.arrowStuckTreeGet")
                  : phrase("huntingActions.arrowBouncesOffRock"));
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
                toast(phrase("huntingActions.n1FishHit"));
                refreshHUD();
                game.saving.saveGame("action");
              } else {
                sfx.splash();
                chipBurst(p.x, wl + 0.1, p.z, 0x9fd4e8, 8, 1.4, 1.6);
                if (p.kind === "arrow") toast(phrase("huntingActions.arrowSinksIntoWater"));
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
            toast(phrase("huntingActions.spearStuckWalkOver"));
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
      get thrownSpear() { return thrownSpear; }, set thrownSpear(value) { thrownSpear = value; }, projectileMesh, bowAim, bowDrawing,
      startBowDraw, cancelBowDraw, releaseBowDraw, canAim, startAim, cancelAim, releaseAim, releaseClick, startSpearAim, remoteShot, updateBowAim, nearestAnimal, GAME_NAMES, gameAround, huntAction, butcher, throwSpear,
      thrustSpear, stuckArrowNear, retrieveArrow, retrieveSpear, updateProjectiles
    };
  }

  InselAdventure.HuntingActions = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.HuntingActions;
})(typeof window !== "undefined" ? window : globalThis);
