/**
 * Insel Adventure - climbing: rock faces, trees, ladders and ropes, with their
 * menus, the climb itself, letting go and falling. Pushing straight at a
 * steep, continuous rock wall starts the climb on its own (autoClimb);
 * how well the wall holds depends on its grip (see climbing.js).
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, lerp, smooth, config, waterDepthAt, groundH, scene, tire, hungerBy, TRUNK_SHAPES, trunkBend, trunkRadius, forestStreamer, treeRegistry,
      player, vineRocks, raisedFloorAt, controlHeading, places, S, standingHeight, noiseBurst, sfx, ICONS, syncSwimTool, toast, refreshHUD, bumpChip,
      nutsLeft, pickNut, isPlantedAppleHole, plantedAppleTree, appleKeyOf, applesLeft, pickAllApples, absHours, felledKey, treePartsOf,
      choiceMenuOpen, openChoiceMenu, menuChoiceButton, saveGame, movePlayer, wishedDirection, hunting, input
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Climbing =================
       Rules and surfaces live in climbing.js and vine-rocks.js. climb.fall is the
       tumble down a rock face; off a tower the player simply drops. */
    var climb = null, fallFrom = null;
    var slopeWorld = {
      ground: function (x, z) {
        var h = groundH(x, z), rock = game.crags.topAt(x, z);
        return rock === null ? h : Math.max(h, rock);
      },
      /* Blocky crag rock is full of cracks and steps: better holds
         than a worn-smooth face of the terrain itself. */
      grip: function (x, z) { return game.crags.near(x, z, 0.6) ? 0.22 : 0; },
      rocky: function (x, z) { return game.crags.near(x, z, 0.6); },
      column: function (x, z) { return game.crags.column(x, z, [groundH(x, z)]); }
    };
    /**
     * What could be climbed from here: { surface, safe, down } or null.
     * Looks along heading (the control heading unless told otherwise,
     * as when the player pushes into a wall in another direction).
     */
    function climbSpot(heading) {
      if (climb || S.diving || !S.grounded && !S.swimming || S.resting) return null;
      var ladders = S.swimming ? null : InselAdventure.TreeGear.LadderWay.find(rockLadders(), wallAtLadder, S.px, S.py, S.pz);
      if (ladders) return ladders;
      if (heading == null) heading = controlHeading();
      var fx = Math.sin(heading), fz = Math.cos(heading);
      var spot = vineRocks.climbFrom(S.px, S.py, S.pz, fx, fz);
      var deck = raisedFloorAt(S.px, S.pz, S.py);
      if (spot || deck !== null && deck !== game.crags.floorAt(S.px, S.pz, S.py) || places.floorAt(S.px, S.pz, S.py) !== null) return spot;
      var face = InselAdventure.RockFace.find(slopeWorld, S.px, S.py + (S.swimming ? 0.95 : 0), S.pz, fx, fz, S.swimming ? 6 : 1.2);
      /* leans: the wall as a ladder leans on it. */
      return face ? { surface: face, safe: false, down: false, get leans() { return InselAdventure.Climbing.SlopeSurface.find(slopeWorld, S.px, S.pz, fx, fz, S.swimming); } } : null;
    }
    /* ---------- Pushing at a wall starts the climb ----------
       Whoever walks straight into a steep, continuous rock wall and
       keeps pushing grabs hold by themselves, no key needed. Walking
       along the foot of the wall does not count, nor does a ledge one
       could pull oneself onto by jumping (that stays the jump's job),
       nor a ladder, nor climbing down from the top. After any climb
       ends there is a short pause, so letting go or falling to the
       foot does not grab the wall again in the same breath. */
    var autoDwell = 0, autoCooldown = 0, autoCheck = 0, autoSpot = null, climbSeen = false;
    function autoClimb(dt) {
      if (climb) { climbSeen = true; autoDwell = 0; return false; }
      if (climbSeen) { climbSeen = false; autoCooldown = 1.1; autoSpot = null; }
      if (autoCooldown > 0) autoCooldown -= dt;
      if (S.stamina > 30) S.announced.autoClimbTired = false;
      var wish = wishedDirection(), len = Math.hypot(wish.x, wish.z);
      var busy = !!game.playerAction || !!(hunting && hunting.bowAim.draw.drawing) ||
        !!(input && input.stance.low > 0.3) || S.sleeping || S.inventoryOpen || S.logbookOpen || choiceMenuOpen();
      if (len < 0.35 || busy || !S.grounded || S.swimming || S.diving || S.resting) {
        autoDwell = 0; autoSpot = null; return false;
      }
      /* Where the push points in the world, as in player-movement. */
      var fwdX = -Math.sin(S.yaw), fwdZ = -Math.cos(S.yaw), rightX = Math.cos(S.yaw), rightZ = -Math.sin(S.yaw);
      var mx = (fwdX * wish.z + rightX * wish.x) / len, mz = (fwdZ * wish.z + rightZ * wish.x) / len;
      autoCheck -= dt;
      if (!autoSpot || autoCheck <= 0) {
        autoCheck = 0.1;
        autoSpot = climbSpot(Math.atan2(mx, mz));
      }
      var spot = autoSpot;
      if (!spot || spot.down || spot.surface.ladder || spot.tree) { autoDwell = 0; return false; }
      var at = spot.surface.at(), into = -(mx * at.nx + mz * at.nz);
      var rise = spot.surface.wallRise ? spot.surface.wallRise() : 0;
      if (into < InselAdventure.Climbing.ClimbRules.autoPush || rise < InselAdventure.Climbing.ClimbRules.autoRise) {
        autoDwell = 0; return false;
      }
      autoDwell += dt;
      if (!InselAdventure.Climbing.ClimbRules.wantsAutoClimb({
        push: into, dwell: autoDwell, rise: rise, down: spot.down,
        ladder: !!spot.surface.ladder, grounded: S.grounded, swimming: S.swimming,
        resting: S.resting, busy: busy, stamina: S.stamina, cooldown: autoCooldown
      })) {
        if (autoDwell >= InselAdventure.Climbing.ClimbRules.autoDwell && S.stamina < 12 && !(autoCooldown > 0)) {
          if (!S.announced.autoClimbTired) {
            S.announced.autoClimbTired = true;
            toast("Die Wand ist steil und durchgehend — aber dafür bist du zu erschöpft. Ruhe dich erst aus.");
            sfx.denied();
          }
          autoCooldown = 2; autoDwell = 0;
        }
        return false;
      }
      autoDwell = 0; autoSpot = null;
      /* From where one is now, not from where the wall was last looked at. */
      spot = climbSpot(Math.atan2(mx, mz));
      if (!spot || spot.down) return false;
      startClimb(spot);
      return !!climb;
    }
    /* ================= Ladders and ropes on trees =================
       What is put up lives in tree-gear.js, by tree. Taking a ladder down or
       losing the tree gives the thing back. */
    var gearModels = InselAdventure.TreeGear.models(THREE), gearGroups = {}, gearMine = {};
    var gearBook = new InselAdventure.TreeGear.GearBook(function (id, entry) {
      if (gearGroups[id]) {
        scene.remove(gearGroups[id]);
        gearGroups[id].traverse(function (m) { if (m.geometry) m.geometry.dispose(); });
        delete gearGroups[id];
      }
      if (entry.at) scene.add(gearGroups[id] = gearModels[entry.kind](entry.at));
    });
    function gearKey(tree) { return tree.gearKey || (tree.planted ? appleKeyOf(tree) : felledKey(tree)); }
    /** Is the tree of this key no longer standing? */
    function gearTreeGone(key) {
      if (key[0] === "w") return false;   // on rock
      if (key[0] === "r") { var tree = treeRegistry[key.slice(1)]; return !tree || tree.felled || !!tree.removed; }
      if (key[0] === "s") return forestStreamer.felled.has(key.slice(1));
      return !game.holes.some(function (h) { return h.stage === "tree" && isPlantedAppleHole(h) && appleKeyOf(plantedAppleTree(h)) === key; });
    }
    function checkTreeGear() {
      gearBook.pieces().forEach(function (e) {
        if (!gearTreeGone(e.tree) || climb && climb.tree && gearKey(climb.tree) === e.tree) return;
        var id = e.kind + ":" + e.tree;
        gearBook.set(e.tree, e.kind, null, absHours());
        /* Among several players only the owner gets it back. */
        if (game.session.mp.role && !gearMine[id]) return;
        gainGear(e.kind);
        toast(e.kind === "ladder" ? "Der Baum steht nicht mehr — du hast deine Leiter wieder." : "Der Baum steht nicht mehr — du hast dein Seil wieder.");
      });
    }
    function gainGear(kind) { S.inv[kind] = (S.inv[kind] || 0) + 1; bumpChip(kind); refreshHUD(); }
    function putGear(tree, kind, at, text) {
      S.inv[kind]--;
      gearMine[kind + ":" + gearKey(tree)] = true;
      gearBook.set(gearKey(tree), kind, at, absHours());
      noiseBurst(0.12, kind === "rope" ? 2400 : 520, 0.2);
      toast(text);
      refreshHUD(); saveGame("action");
    }
    function takeGear(tree, kind, text) {
      if (!gearBook.get(gearKey(tree), kind)) return;
      gearBook.set(gearKey(tree), kind, null, absHours());
      gainGear(kind);
      noiseBurst(0.10, 700, 0.16);
      toast(text);
      saveGame("action");
    }
    /** Where the ladder would stand on the player's side of the trunk, or null. */
    function ladderPlace(tree, trunk) {
      var foot = trunk.axis(0), rope = gearBook.get(gearKey(tree), "rope");
      /* Preferably below the rope, else on the side of the player. */
      var a = rope ? rope.a : Math.atan2(S.pz - foot.z, S.px - foot.x), turns = [0, 0.5, -0.5, 1, -1, 1.6, -1.6];
      /* On a slope the foot may only find hold a little to the side. */
      for (var i = 0; i < turns.length; i++) {
        var at = InselAdventure.TreeGear.ladderAt(trunk, a + turns[i], groundH);
        if (at && waterDepthAt(at.x, at.z) < 0.5) return at;
      }
      return null;
    }
    function leanLadder(tree, trunk) {
      var at = S.inv.ladder > 0 && !gearBook.get(gearKey(tree), "ladder") && ladderPlace(tree, trunk);
      if (at) putGear(tree, "ladder", at, "Die Leiter lehnt am Baum. Mit leerer Hand und E steigst du hinauf.");
    }
    /** From the ground: put up or take down a ladder. spot: from treeClimbSpot. */
    function gearChoices(tree, spot) {
      if (gearBook.get(gearKey(tree), "ladder")) return [{ icon: ICONS.ladder, title: "Leiter abnehmen", desc: "Du nimmst sie wieder mit.", enabled: true,
        run: function () { takeGear(tree, "ladder", "Leiter abgenommen."); } }];
      if (!spot || !(S.inv.ladder > 0)) return [];
      var fits = !!ladderPlace(tree, spot.surface.trunk);
      return [{ icon: ICONS.ladder, title: "Leiter anlehnen", enabled: fits,
        desc: fits ? "Auf dieser Seite an den Stamm. Damit steigst du doppelt so schnell hinauf und wirst kaum müde." : "Hier findet die Leiter keinen Halt — versuche es von einer anderen Seite.",
        run: function () { leanLadder(tree, spot.surface.trunk); } }];
    }
    /** Up in the crown: tie a rope or untie it. */
    function ropeChoice() {
      var tree = climb.tree, surface = climb.surface, key = gearKey(tree), up = surface.atCrown;
      if (gearBook.get(key, "rope")) return { icon: ICONS.rope, title: "Seil lösen", enabled: up,
        desc: up ? "Du nimmst das Seil wieder mit und kletterst am Stamm hinunter." : "Erst oben in der Krone, beim Knoten.",
        run: function () { takeGear(tree, "rope", "Seil gelöst."); surface.gear = gearBook.on(key); } };
      return { icon: ICONS.rope, title: "Seil festbinden", enabled: up && S.inv.rope > 0,
        desc: !(S.inv.rope > 0) ? "Dafür brauchst du ein Seil (4 Grasbüschel oder 3 Schilf, Taste B, Versorgung)."
          : up ? "Es hängt dann bis zum Boden: schnell hinauf und noch schneller wieder hinunter." : "Erst oben in der Krone.",
        run: function () {
          var ladder = gearBook.get(key, "ladder");
          putGear(tree, "rope", InselAdventure.TreeGear.ropeAt(surface.trunk, ladder ? ladder.a : surface.a, surface.top + 1.35, groundH), "Das Seil hängt bis zum Boden. Hinunter gleitest du mit G, und hinauf geht es ab jetzt viel schneller.");
          surface.gear = gearBook.on(key);
        } };
    }
    /** How climbing this tree is called, by what helps. */
    function climbTitle(tree) {
      var gear = gearBook.on(gearKey(tree));
      return !gear ? "Hochklettern" : gear.ladder ? "Leiter hochsteigen" : "Am Seil hochklettern";
    }
    /* ---------- Ladders on rock faces ---------- */
    function rockLadders() { return gearBook.pieces().filter(function (e) { return e.tree[0] === "w"; }); }
    /** The rock where a ladder ends: a tall rock, else the slope of the land. */
    function wallAtLadder(at) {
      var c = Math.cos(at.a), s = Math.sin(at.a), rock = vineRocks.near(at.tx, at.tz, 1.6);
      if (rock && at.ty < rock.y + rock.h + 0.6) return new InselAdventure.VineRocks.TowerSurface(rock, Math.atan2(at.tz - rock.z, at.tx - rock.x), at.ty - rock.y - 0.9, groundH);
      /* A bulge may hold the ladder off: go in until the slope is met. */
      for (var d = 0; d < 1.6 && groundH(at.tx - c * d, at.tz - s * d) < at.ty - 0.08; d += 0.1);
      return new InselAdventure.Climbing.SlopeSurface(slopeWorld, at.tx - c * d, at.tz - s * d);
    }
    /** Where a ladder would stand on this wall, or null; way: the LadderWay it goes on top of. */
    function rockLadderPlace(wall, way) {
      if (S.swimming || !wall) return null;
      var at = InselAdventure.TreeGear.ladderOnRock(wall, groundH, way ? way.last : null);
      if (!at || waterDepthAt(at.x, at.z) > 0.5 && !way) return null;
      if (!wall.drops && !way) {
        /* The great cliff stands before the terrain; the ladder leans on the cliff. */
        var c = Math.cos(at.a), s = Math.sin(at.a), out = cliffFace({ x: at.tx, y: at.ty - 1, z: at.tz, nx: c, nz: s });
        at.tx += c * out; at.tz += s * out; at.x += c * out; at.z += s * out;
        if (out) at.y = groundH(at.x, at.z);
      }
      return at;
    }
    function putRockLadder(at, text) {
      var key = "w" + [at.x, at.y, at.z].map(function (n) { return n.toFixed(2); }).join();
      putGear({ gearKey: key }, "ladder", at, text);
    }
    function leanOnRock(wall) {
      var at = S.inv.ladder > 0 && rockLadderPlace("leans" in wall ? wall.leans : wall.surface, null);
      if (!at) return false;
      putRockLadder(at, "Die Leiter lehnt am Fels. Mit E steigst du sicher hinauf.");
      return true;
    }
    /** Take down all ladders of a way, from the top. */
    function takeRockLadders(way) {
      way.entries.forEach(function (e) { gearBook.set(e.tree, "ladder", null, absHours()); });
      S.inv.ladder = (S.inv.ladder || 0) + way.entries.length - 1;
      gainGear("ladder");
      noiseBurst(0.10, 700, 0.16);
      toast(way.entries.length > 1 ? way.entries.length + " Leitern abgenommen." : "Leiter abgenommen.");
      saveGame("action");
    }
    /** At the foot of a rock: what can be done with ladders. */
    function rockLadderChoices(wall) {
      if (wall.surface.ladder) return wall.down ? [] : [{ icon: ICONS.ladder, title: "Leiter abnehmen", desc: wall.surface.parts.length > 1 ? "Du nimmst alle " + wall.surface.parts.length + " Leitern wieder mit." : "Du nimmst sie wieder mit.", enabled: true,
        run: function () { takeRockLadders(wall.surface); } }];
      if (wall.down || !(S.inv.ladder > 0)) return [];
      var fits = !!rockLadderPlace("leans" in wall ? wall.leans : wall.surface, null);
      return [{ icon: ICONS.ladder, title: "Leiter anlehnen", enabled: fits,
        desc: fits ? "Du steigst dann sicher und schnell hinauf, statt zu klettern. Ist der Fels höher, setzt du oben die nächste Leiter an." : "Hier findet die Leiter keinen Halt — versuche es ein Stück daneben.",
        run: function () { leanOnRock(wall); } }];
    }
    /** G while standing on ladders at a rock. */
    function openLadderMenu() {
      var way = climb.surface, end = way.perched;
      climb.slide = false;
      openChoiceMenu({ x: S.px + Math.sin(S.face), z: S.pz + Math.cos(S.face) }, function (wrap) {
        $("pitTitle").textContent = "Auf der Leiter";
        $("pitSub").textContent = way.leadsUp ? "Sie reicht bis zur Kante." : end ? "Hier endet die Leiter, der Fels geht weiter." : "Oben endet sie, bevor der Fels zu Ende ist.";
        if (!way.leadsUp) {
          var at = end && S.inv.ladder > 0 ? rockLadderPlace(way.wall, way) : null;
          wrap.appendChild(menuChoiceButton({ icon: ICONS.ladder, title: "Nächste Leiter ansetzen", enabled: !!at,
            desc: !end ? "Erst ganz oben auf der Leiter." : at ? "Sie steht dann auf dieser hier (du hast " + S.inv.ladder + ")." : S.inv.ladder > 0 ? "Hier findet sie keinen Halt." : "Dafür brauchst du noch eine Leiter (3 Holz, 4 Äste, 2 Seile).",
            run: function () {
              putRockLadder(at, "Die nächste Leiter steht. Weiter hinauf mit W.");
              var key = rockLadders().filter(function (e) { return e.at === at; });
              climb.surface = new InselAdventure.TreeGear.LadderWay(way.entries.concat(key), wallAtLadder(at));
              climb.surface.y = way.y;
            } }));
          wrap.appendChild(menuChoiceButton({ icon: ICONS.hand, title: "Am Fels weiterklettern", enabled: end && S.stamina >= 12,
            desc: !end ? "Erst ganz oben auf der Leiter." : way.wall.at().safe ? "Ab hier halten dich die Ranken." : "Gefährlich: Am nackten Fels kann jeder Griff ausbrechen.",
            run: function () { startClimb({ surface: way.wall, safe: way.wall.at().safe, down: true }); } }));
        }
        wrap.appendChild(menuChoiceButton({ icon: ICONS.hand, title: "Hinunterrutschen", desc: "An den Holmen hinunter bis zum Boden.", enabled: true, run: function () { climb.slide = true; } }));
        wrap.appendChild(menuChoiceButton({ icon: "", title: "Abbrechen", desc: "Auf der Leiter bleiben.", enabled: true, run: function () {} }));
      });
    }
    /** The trunk of a standing tree as something to climb, or null. */
    var trunkOf = { tree: null, trunk: null };
    function treeClimbSpot(tree) {
      if (climb || S.swimming || S.diving || !S.grounded || S.resting || tree.felled) return null;
      if (trunkOf.tree !== tree || !trunkOf.trunk) trunkOf = { tree: tree, trunk: trunkShapeOf(tree) };
      if (!trunkOf.trunk) return null;
      /* The needles of a fir reach far above its trunk, with a stem inside. */
      var surface = new InselAdventure.Climbing.TreeSurface(trunkOf.trunk, S.px, S.pz, groundH, trunkOf.trunk.crown).equip(gearBook.on(gearKey(tree)));
      return surface.climbable ? { tree: tree, surface: surface, safe: true, down: false } : null;
    }
    /** The trunk of a planted apple tree as something to climb, or null. */
    function plantedClimbSpot(hole) {
      if (climb || S.swimming || S.diving || !S.grounded || S.resting) return null;
      if (!isPlantedAppleHole(hole) || hole.stage !== "tree") return null;
      var scale = hole.scale || 0;
      if (scale < 0.55) return null;   // still too young and thin
      var shape = TRUNK_SHAPES.trunk, wide = 1.2 * scale * config.treeScale;
      var trunk = {
        height: 2.6 * scale * config.treeScale,
        radius: function (t) { return trunkRadius(shape, t) * wide; },
        axis: function (t) {
          return { x: hole.x + trunkBend(shape, t) * wide,
            y: hole.y + t * 2.6 * scale * config.treeScale, z: hole.z };
        }
      };
      var surface = new InselAdventure.Climbing.TreeSurface(trunk, S.px, S.pz, groundH, 0).equip(gearBook.on(gearKey(plantedAppleTree(hole))));
      return surface.climbable
        ? { tree: plantedAppleTree(hole), surface: surface, safe: true, down: false }
        : null;
    }
    function trunkShapeOf(tree) {
      var parts = treePartsOf(tree), trunk = parts.filter(function (p) { return /trunk/i.test(p.part); })[0];
      var needles = parts.filter(function (p) { return /^pine/.test(p.part); })[0];
      if (!trunk) return null;
      var shape = TRUNK_SHAPES[trunk.part.replace("Far", "")], size = new THREE.Vector3(), base = new THREE.Vector3(), v = new THREE.Vector3();
      trunk.matrix.decompose(base, new THREE.Quaternion(), size);
      return {
        height: size.y,
        crown: needles ? Math.max(0, (needles.matrix.elements[13] + v.setFromMatrixScale(needles.matrix).y * 0.55) - (base.y + size.y)) : 0,
        radius: function (t) { return trunkRadius(shape, t) * size.x; },
        axis: function (t) { return v.set(trunkBend(shape, t), t, 0).applyMatrix4(trunk.matrix); }
      };
    }
    function startClimb(spot) {
      if (S.stamina < (spot.surface.gear || spot.surface.ladder ? 3 : 12)) { toast("Dafür bist du zu erschöpft. Ruhe dich erst aus."); sfx.denied(); return; }
      game.playerAction = null;
      climb = { surface: spot.surface, tree: spot.tree || null, t: 0, way: 0, side: 0, fall: null, low: S.py, from: player.position.clone(), out: 0, done: null, slide: false, pick: null, radius: 0, reach: 0.4 };
      /* From farther off it takes a few steps to get there. */
      var hold = spot.surface.at();
      climb.reach = Math.max(0.4, Math.hypot(hold.x - S.px, hold.z - S.pz) / 3.5);
      if (spot.surface.y != null && !spot.down) spot.surface.y = Math.max(spot.surface.y, spot.surface.floor() + 0.15);
      fallFrom = null;
      /* Say once what this wall feels like; smooth stone warns louder. */
      if (!spot.tree && !spot.surface.ladder) {
        var grip = hold.grip == null ? (hold.safe ? 1 : 0.5) : hold.grip;
        var name = InselAdventure.Climbing.ClimbRules.gripName(grip, hold.safe);
        if (!S.announced["climb_" + name]) {
          S.announced["climb_" + name] = true;
          toast(hold.safe ? "Die Ranken halten gut — hinauf mit W, seitlich mit A und D, hinunter mit S."
            : grip >= 0.72 ? "Moos und Risse geben guten Halt, aber ein Griff kann trotzdem brechen."
            : grip >= 0.48 ? "Griffiger Fels. Vorsicht: Jeder Griff kann brechen, müde oder bei Regen noch leichter."
            : "Vorsicht, " + name + ": Du kommst nur langsam hoch und rutschst leicht ab. Moos, Risse oder Ranken halten besser.");
        }
      }
    }
    /** Hands on the edge of a ledge (ledge-pull.js): from here on the body goes over it by itself. tan: lean of the wall climbed so far. */
    function startLedge(ledge, tan) {
      game.playerAction = null;
      var pull = new InselAdventure.LedgePull.Pull(ledge, { x: S.px, y: S.py, z: S.pz }, tan), hold = { get lean() { return pull.lean; }, nx: -ledge.nx, nz: -ledge.nz, safe: true };
      climb = { ledge: pull, surface: { at: function () { return hold; } }, t: 0, reach: 0, done: { t: 0 }, fall: null };
      fallFrom = null;
      pull.step(0);
      noiseBurst(0.07, 700, 0.12);
    }
    function stepLedge(dt) {
      var pull = climb.ledge, l = pull.ledge, at = pull.step(dt);
      S.px = at.x; S.py = at.y; S.pz = at.z;
      S.face += InselAdventure.MathUtils.turn(S.face, Math.atan2(l.nx, l.nz)) * Math.min(1, dt * 14);
      if (!pull.done) return;
      climb = null;
      S.py = standingHeight(S.px, S.pz, l.to.y + 0.3);
      noiseBurst(0.06, 320, 0.10);
    }
    /**
     * E on a palm: harvest in the crown, otherwise explain and stay put.
     * Any slide started by the separate descend control is stopped, so E can
     * never be the thing that sends the climber back down.
     */
    function harvestPalmNuts() {
      if (!climb || !climb.tree || climb.tree.type !== "palm" || climb.pick || climb.done) return false;
      climb.slide = false;
      var action = InselAdventure.Climbing.ClimbRules.treeAction(
        true, climb.surface.atCrown, nutsLeft(climb.tree));
      if (action === "harvest") {
        climb.pick = { t: 0, done: false, kind: "palm", dur: 0.9 };
        return true;
      }
      toast(action === "none"
        ? "Keine reifen Kokosnüsse an dieser Palme — sie wachsen in zwei Tagen nach."
        : "Klettere noch bis zu den Kokosnüssen in der Krone hinauf.");
      return false;
    }
    /**
     * E on an apple tree: quite at the top it picks every apple that is
     * still hanging, otherwise it explains and stays put. Like the palm,
     * it never starts the slide down; descending is deliberate (S, G or
     * the touch button).
     */
    function harvestTreeApples() {
      if (!climb || !climb.tree || climb.tree.type !== "apple" || climb.pick || climb.done) return false;
      climb.slide = false;
      var action = InselAdventure.Climbing.ClimbRules.treeAction(
        "apple", climb.surface.atCrown, applesLeft(climb.tree));
      if (action === "harvest") {
        climb.pick = { t: 0, done: false, kind: "apple", dur: 1.5 };
        return true;
      }
      toast(action === "none"
        ? "Keine Äpfel mehr an diesem Baum — sie wachsen über die nächsten Tage nach."
        : "Klettere noch ganz bis in die Krone hinauf, dann erntest du mit E alle übrigen Äpfel.");
      return false;
    }
    /** Deliberately slide down a trunk; never bound to E on a palm. */
    function descendTree() {
      if (!climb || !climb.surface.tree && !climb.surface.ladder || climb.pick || climb.done || climb.fall) return;
      climb.slide = true;
    }
    /** G while on a trunk: harvest (palms) or descend, chosen on purpose. */
    function openClimbMenu() {
      if (climb && climb.surface.ladder && !climb.done) { openLadderMenu(); return; }
      if (!climb || !climb.surface.tree || climb.pick || climb.done || climb.fall) return;
      climb.slide = false;
      var tree = climb.tree, palm = tree && tree.type === "palm";
      var apple = tree && tree.type === "apple";
      var atCrown = climb.surface.atCrown, nuts = palm ? nutsLeft(tree) : 0;
      var hanging = apple ? applesLeft(tree) : 0;
      openChoiceMenu(tree, function (wrap) {
        $("pitTitle").textContent = palm ? "Palme" : (tree.label || "Baum");
        $("pitSub").textContent = palm
          ? (atCrown
            ? (nuts > 0
              ? "Du bist bei den Kokosnüssen. Noch " + nuts + " reife " +
                (nuts === 1 ? "Kokosnuss hängt" : "Kokosnüsse hängen") + " in der Krone."
              : "Du bist in der Krone, aber hier hängt keine reife Kokosnuss mehr.")
            : "Klettere mit W oder dem Joystick nach oben bis zu den Kokosnüssen.")
          : apple
            ? (atCrown
              ? (hanging > 0
                ? "Du bist ganz oben in der Krone. Noch " + hanging + " " +
                  (hanging === 1 ? "Apfel hängt" : "Äpfel hängen") + " hier."
                : "Du bist in der Krone, aber hier hängt kein Apfel mehr.")
              : "Klettere mit W oder dem Joystick ganz nach oben in die Krone.")
            : "Was möchtest du tun?";
        if (apple) {
          wrap.appendChild(menuChoiceButton({
            icon: ICONS.apple,
            title: "Äpfel ernten",
            desc: !atCrown
              ? "Erst ganz oben in der Krone, bei den Äpfeln."
              : hanging > 0
                ? "Alle übrigen " + hanging + " Äpfel auf einmal pflücken."
                : "Keine Äpfel mehr — sie wachsen über die nächsten Tage nach.",
            enabled: atCrown && hanging > 0,
            run: function () { harvestTreeApples(); }
          }));
        }
        if (palm) {
          wrap.appendChild(menuChoiceButton({
            icon: ICONS.coconut,
            title: "Kokosnüsse ernten",
            desc: !atCrown
              ? "Erst oben in der Krone, bei den Kokosnüssen."
              : nuts > 0
                ? "Eine reife Kokosnuss pflücken (noch " + nuts + " reife)."
                : "Keine reifen Kokosnüsse — sie wachsen in zwei Tagen nach.",
            enabled: atCrown && nuts > 0,
            run: function () { harvestPalmNuts(); }
          }));
        }
        if (tree) wrap.appendChild(menuChoiceButton(ropeChoice()));
        wrap.appendChild(menuChoiceButton({
          icon: ICONS.hand,
          title: "Hinunterrutschen",
          desc: (climb.surface.gear && climb.surface.gear.rope ? "Schnell am Seil hinuntergleiten." : "Bewusst am Stamm hinunterrutschen.") + " Langsam hinunterklettern geht mit S oder dem Joystick nach unten.",
          enabled: true,
          run: function () { descendTree(); }
        }));
        wrap.appendChild(menuChoiceButton({
          icon: "",
          title: "Abbrechen",
          desc: "Oben bleiben und nichts davon tun.",
          enabled: true,
          run: function () {}
        }));
      });
    }
    /** Lose hold of the wall. */
    function letGo(text) {
      var at = climb.surface.at();
      if (text) { toast(text); sfx.denied(); }
      noiseBurst(0.16, 900, 0.22);
      if (climb.surface.drops) {
        S.px = at.x + at.nx * 0.75; S.pz = at.z + at.nz * 0.75; S.py = at.y;
        S.vy = -0.5; S.grounded = false; fallFrom = S.py; climb = null;
        return;
      }
      climb.fall = { from: S.py, vy: -1, speed: 1.2, calm: 0, low: S.py, held: 0 };
    }
    /** Hurt from a fall off a wall; true if it was the last. */
    function climbHurt(height) {
      var hurt = InselAdventure.Climbing.ClimbRules.fallDamage(height);
      fallFrom = null;
      if (hurt <= 0) return false;
      S.health = clamp(S.health - hurt, 0, 100);
      game.landedWith = Math.min(16, 6 + height);
      noiseBurst(0.10, 260, 0.3);
      toast("Abgestürzt! " + Math.round(height) + " Meter tief — das hat wehgetan.");
      sfx.denied();
      refreshHUD();
      return S.health <= 0;
    }
    /** Sliding and bouncing down a rock face until the ground gets level or wet, or something holds. */
    function tumble(dt) {
      var f = climb.fall, w = 1.2, gx = groundH(S.px + w, S.pz) - groundH(S.px - w, S.pz), gz = groundH(S.px, S.pz + w) - groundH(S.px, S.pz - w);
      var l = Math.hypot(gx, gz) || 1, slope = l / (2 * w);
      f.speed = Math.min(7, f.speed + dt * 6 * Math.min(1.5, slope));
      var at = movePlayer(S.px - gx / l * f.speed * dt, S.pz - gz / l * f.speed * dt, dt);
      S.px = at.x; S.pz = at.z;
      S.face += dt * 2.2;
      f.vy -= 19 * dt;
      var ground = standingHeight(S.px, S.pz, S.py);
      S.py += f.vy * dt;
      if (S.py <= ground) { S.py = ground; f.vy = 1.4 * Math.min(1, slope); if (Math.random() < dt * 9) noiseBurst(0.06, 420, 0.16); }
      S.vy = -6; S.grounded = false;
      f.calm = slope < 0.85 ? f.calm + dt : 0;
      var caught = InselAdventure.Climbing.ClimbRules.caught(f, ground, dt);
      if (f.calm < 0.25 && !caught && waterDepthAt(S.px, S.pz) < 1.2) return false;
      /* Deep water takes most of the blow. */
      var height = (f.from - S.py) * (waterDepthAt(S.px, S.pz) > 1.2 ? 0.35 : 1);
      climb = null; S.vy = 0;
      if (waterDepthAt(S.px, S.pz) < 1.2) S.py = ground;
      S.grounded = true;
      return climbHurt(height);
    }
    /** One step on the wall; true after a deadly fall. */
    function stepClimb(dt) {
      var rules = InselAdventure.Climbing.ClimbRules, c = climb, wish = wishedDirection(), at = c.surface.at();
      game.landedWith = 0; c.t += dt;
      S.vy = 0; S.grounded = true; S.speedNow = 0; S.swimming = S.wading = S.diving = false; S.breath = 100;
      if (S.tools.stowed) syncSwimTool();
      if (c.fall) return tumble(dt);
      if (c.ledge) { stepLedge(dt); return false; }
      if (c.done) {
        /* Over the edge: up first, then onto it. */
        c.done.t += dt / 0.7;
        if (c.done.up) c.way += dt * 1.3;   // hands and feet go on
        var k = Math.min(1, c.done.t), a = c.done.from, b = c.done.to, rise = smooth(0, 0.65, k), go = smooth(0.35, 1, k);
        S.px = lerp(a.x, b.x, go); S.pz = lerp(a.z, b.z, go); S.py = lerp(a.y, b.y, rise);
        if (k >= 1) { climb = null; S.py = standingHeight(S.px, S.pz, b.y + 0.3); }
        return false;
      }
      if (c.t < c.reach) wish = { x: 0, z: 0 };
      var kind = rules[at.kind || (at.safe ? "vine" : "rock")], up = clamp(wish.z, -1, 1), side = clamp(wish.x, -1, 1), n = Math.max(1, Math.hypot(up, side));
      var tired = S.stamina <= 0.5, steady = kind.hold === 0;
      /* Bare rock: smooth stretches are slow going, good holds quicker. */
      var grip = at.grip == null ? (at.safe ? 1 : 0.5) : at.grip;
      var pace = at.safe ? 1 : rules.pace(grip);
      up *= kind.speed * pace * dt / n; side *= kind.speed * pace * 0.7 * dt / n;
      if (up > 0) c.slide = false;
      if (c.pick) {
        /* One hand reaches for the fruit, the other holds on. */
        c.pick.t += dt / (c.pick.dur || 0.9); up = side = 0;
        if (c.pick.t >= 0.55 && !c.pick.done) {
          c.pick.done = true;
          if (c.pick.kind === "apple") {
            if (!pickAllApples(c.tree)) toast("Keine Äpfel mehr an diesem Baum — sie wachsen über die nächsten Tage nach.");
          } else if (!pickNut(c.tree)) toast("Keine reifen Kokosnüsse an dieser Palme — sie wachsen in zwei Tagen nach.");
        }
        if (c.pick.t >= 1) c.pick = null;
      }
      /* Choosing with G holds the climber still; the menu must not slide. */
      var choosing = choiceMenuOpen() && (c.surface.tree || c.surface.ladder);
      if (choosing) { up = side = 0; c.slide = false; }
      var perched = c.surface.perched && up >= 0 && !c.slide;
      /* At the fruit one can hold on and harvest without sagging away,
         even a little below the very top of the trunk. */
      var crownRest = choosing || (c.tree &&
        (c.tree.type === "palm" || c.tree.type === "apple") &&
        c.surface.atCrown && up === 0 && !c.slide);
      if (c.slide) { up = -(kind.slide || rules.slide) * dt; side = 0; }
      else if (tired && steady) { up *= 0.5; }
      else if (tired && at.safe && !perched && !crownRest) { up = -rules.sag * dt; side = 0; }
      var way = Math.hypot(up, side);
      /* In the fork of the crown one sits well: no strain (see SurvivalSystem). */
      if (perched) { up = 0; way = Math.abs(side); }
      c.resting = (perched || crownRest) && !way;
      if (!c.resting && !c.slide) tire(dt * (way > 0 ? kind.stamina * (at.safe ? 1 : rules.effort(grip)) : steady ? 0 : rules.hold));
      hungerBy(dt * (way > 0 ? 0.06 : 0.02));
      if (!at.safe && (tired || way > 0 && rules.slips(way, game.weatherNow.rain, S.stamina, Math.random(), grip))) {
        letGo(tired ? "Deine Arme geben nach — du stürzt!"
          : grip < 0.48 ? "Du rutschst am glatten Fels ab — du stürzt!"
          : "Der Griff bricht aus — du stürzt!");
        return false;
      }
      /* The edge is within reach of the hands: over it as after a jump. */
      if (up > 0 && c.surface.edge && c.out < 0.25) {
        var ledge = c.surface.edge();
        if (ledge) { tire(2); startLedge(ledge, Math.tan(Math.max(0, at.lean))); return false; }
      }
      var before = Math.floor(c.way / 0.8), end = c.surface.move(up, side);
      c.way += up; c.side += side;
      if (c.surface.blocked && up > 0 && !S.announced.roof) {
        S.announced.roof = true;
        toast("Hier geht es nicht weiter hinauf. Weiche mit A oder D zur Seite aus.");
      } else if (!c.surface.blocked && way > 0) S.announced.roof = false;
      if (Math.floor(c.way / 0.8) !== before) noiseBurst(0.05, at.safe ? 2200 : 700, 0.06);
      at = c.surface.at(); c.radius = at.radius || 0;
      S.face = Math.atan2(-at.nx, -at.nz);
      c.out += (cliffFace(at) - c.out) * Math.min(1, dt * 6);
      S.px = at.x + at.nx * (0.30 + c.out); S.pz = at.z + at.nz * (0.30 + c.out); S.py = at.y;
      /* Look at the wall at first; after that the view is free. */
      if (c.t < 1.3) S.yaw += InselAdventure.MathUtils.turn(S.yaw, Math.atan2(at.nx, at.nz)) * Math.min(1, dt * 4);
      if (end) c.done = { t: 0, up: end === "top", from: { x: S.px, y: S.py, z: S.pz }, to: c.surface.exit(end) };
      return false;
    }
    /** How far the sheet of rock at the great cliff stands before the terrain. */
    var _cliffRay = new THREE.Raycaster();
    function cliffFace(at) {
      if (climb && climb.surface.drops || !places.cliffMesh) return 0;
      _cliffRay.near = 0; _cliffRay.far = 9;
      _cliffRay.ray.origin.set(at.x + at.nx * 7, at.y + 1, at.z + at.nz * 7);
      _cliffRay.ray.direction.set(-at.nx, 0, -at.nz);
      var hit = _cliffRay.intersectObject(places.cliffMesh, false)[0];
      return hit ? clamp(7 - hit.distance, 0, 5) : 0;
    }

    return {
      get climb() { return climb; }, set climb(value) { climb = value; },
      get fallFrom() { return fallFrom; }, set fallFrom(value) { fallFrom = value; }, climbSpot, autoClimb,
      get gearMine() { return gearMine; }, set gearMine(value) { gearMine = value; }, gearBook, checkTreeGear, ladderPlace, leanLadder, gearChoices,
      climbTitle, leanOnRock, rockLadderChoices, treeClimbSpot, plantedClimbSpot, startClimb, startLedge, harvestPalmNuts, harvestTreeApples, descendTree,
      openClimbMenu, letGo, climbHurt, stepClimb
    };
  }

  InselAdventure.PlayerClimbing = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PlayerClimbing;
})(typeof window !== "undefined" ? window : globalThis);
