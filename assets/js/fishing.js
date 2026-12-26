/**
 * Insel Adventure - fishing with the rod and searching the sea floor.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, lerp, riverInfo, waterLevelAt, waterDepthAt, coastDist, inLake, scene, tire, pParts, seaLife, riverCourses, controlHeading, S, tone,
      noiseBurst, sfx, toast, refreshHUD, collectSea, pickupSea, beginAction, chipBurst, saving
    } = game;

    var diveSearchCooldown = 0;
    function diveSearch() {
      var now = performance.now() / 1000;
      if (now < diveSearchCooldown) return;
      diveSearchCooldown = now + 1.1;
      tire(1.2);
      /* Something visible within a short swim: very likely to get it. */
      var visible = seaLife.nearestPickup(S.px, S.py, S.pz, 3.1, true);
      var chance = InselAdventure.SeaLifeRules.diveFindChance(visible ? 1 : 0);
      if (Math.random() < chance) {
        if (visible) pickupSea(visible);
        else collectSea(seaLife.hiddenFindType(S.px, S.pz));
        chipBurst(S.px, S.py + 0.7, S.pz, 0xbfe8d8, 10, 1.2, 0.8);
      } else {
        toast(visible
          ? "Knapp daneben — das Tier ist weggeflitzt. Noch einmal versuchen!"
          : "Hier am Grund findest du nichts. Wo Muscheln oder Seesterne sichtbar sind, lohnt sich das Suchen mehr.");
        sfx.splash();
      }
      refreshHUD();
    }

    var fishing = {
      phase: "idle",        // idle | casting | waiting | bite | reeling
      x: 0, z: 0, wl: 0, castX: 0, castZ: 0,
      timer: 0, window: 0, fromX: 0, fromY: 0, fromZ: 0, caught: false,
      bait: false, nibble: 0
    };
    /* Earthworms are the bait: one hangs on the hook by itself
       when you cast, and the fish that bites eats it. Without a
       worm in the inventory nothing bites at all. */
    function worms() { return S.inv.worm || 0; }
    var NO_BAIT = "Ohne Köder beißt kein Fisch. Grabe mit der Schaufel auf einer Wiese nach Regenwürmern.";
    var bobber = (function () {
      var g = new THREE.Group();
      var top = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xd93a2e, roughness: 0.35 }));
      var bottom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.35 }));
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 6),
        new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.5 }));
      stem.position.y = 0.07;
      var hook = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 5, 10, Math.PI * 1.4),
        new THREE.MeshStandardMaterial({ color: 0x8b9094, roughness: 0.4, metalness: 0.5 }));
      hook.position.y = -0.16;
      hook.rotation.z = 2.4;
      g.add(top); g.add(bottom); g.add(stem); g.add(hook);
      g.visible = false;
      scene.add(g);
      return g;
    })();
    var fishLineGeo = new THREE.BufferGeometry();
    fishLineGeo.setAttribute("position",
      new THREE.BufferAttribute(new Float32Array(18 * 3), 3));
    var fishLine = new THREE.Line(fishLineGeo,
      new THREE.LineBasicMaterial({ color: 0xe8e4d4, transparent: true, opacity: 0.9 }));
    fishLine.frustumCulled = false;
    fishLine.visible = false;
    scene.add(fishLine);
    var ripples = [];
    for (var rippleI = 0; rippleI < 5; rippleI++) {
      var ripple = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 28),
        new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      ripple.rotation.x = -Math.PI / 2;
      ripple.visible = false;
      ripple.renderOrder = 4;
      scene.add(ripple);
      ripples.push({ mesh: ripple, age: 99 });
    }
    function spawnRipple(x, y, z, big) {
      var r = ripples.reduce(function (a, b) { return a.age > b.age ? a : b; });
      r.age = 0;
      r.big = big ? 2.2 : 1;
      r.mesh.position.set(x, y + 0.03, z);
      r.mesh.visible = true;
    }
    /** Water spot the rod can cast into from here, or null. */
    function castSpot() {
      if (!S.tools.rod || S.tools.equipped !== "rod" || S.swimming || S.resting) return null;
      if (coastDist(S.px, S.pz) < 0.90 && !inLake(S.px, S.pz, 42)) {
        var ri = riverInfo(S.px, S.pz);
        if ((!ri || ri.dry || ri.dist > 26) && !riverCourses.inStream(S.px, S.pz, 14)) return null;
      }
      var heading = controlHeading(), fx = Math.sin(heading), fz = Math.cos(heading);
      var best = null;
      for (var d = 5; d <= 16; d += 1) {
        var x = S.px + fx * d, z = S.pz + fz * d;
        var depth = waterDepthAt(x, z);
        if (depth < 0.55) continue;
        var wl = waterLevelAt(x, z);
        if (S.py - wl > 7.5 || S.py < wl - 0.6) return null;
        var score = Math.abs(d - 10.5) - Math.min(depth, 3) * 0.7;
        if (!best || score < best.score) best = { x: x, z: z, wl: wl, depth: depth, score: score };
      }
      return best;
    }
    function rodTipWorld(out) {
      if (pParts.rodTip) return pParts.rodTip.getWorldPosition(out);
      return out.set(S.px + Math.sin(S.face), S.py + 1.6, S.pz + Math.cos(S.face));
    }
    function startCast() {
      var spot = castSpot();
      if (!spot) {
        toast("Hier kannst du nicht angeln. Stelle dich ans Ufer, auf einen Felsen oder ans Boot und schaue aufs Wasser.");
        sfx.denied();
        return;
      }
      beginAction("cast", { x: spot.x, z: spot.z, stay: true }, function () {
        var tip = rodTipWorld(new THREE.Vector3());
        fishing.phase = "casting";
        fishing.timer = 0;
        fishing.x = spot.x; fishing.z = spot.z; fishing.wl = spot.wl;
        fishing.castX = S.px; fishing.castZ = S.pz;
        fishing.fromX = tip.x; fishing.fromY = tip.y; fishing.fromZ = tip.z;
        fishing.caught = false;
        fishing.bait = worms() > 0;
        fishing.nibble = 0;
        bobber.visible = true;
        fishLine.visible = true;
        if (pParts.rodIdleLine) pParts.rodIdleLine.visible = false;
        noiseBurst(0.18, 2400, 0.10);
        var seen = seaLife.visibleFishNear(spot.x, spot.z, 6.5);
        toast(!fishing.bait
          ? "Angel ausgeworfen, aber " + NO_BAIT.charAt(0).toLowerCase() + NO_BAIT.slice(1)
          : seen.count > 0
            ? "Angel ausgeworfen, Regenwurm als Köder am Haken — da sind Fische im Wasser!"
            : "Angel ausgeworfen, Regenwurm als Köder am Haken. Ruhiges Wasser hier …");
      });
    }
    function endFishing() {
      fishing.phase = "idle";
      fishing.bait = false;
      fishing.nibble = 0;
      bobber.visible = false;
      fishLine.visible = false;
      if (pParts.rodIdleLine) pParts.rodIdleLine.visible = true;
    }
    function reelIn() {
      if (fishing.phase === "bite") {
        fishing.phase = "reeling";
        fishing.timer = 0;
        fishing.caught = true;
        sfx.splash();
        seaLife.scatterFish(fishing.x, fishing.z, 7, true, performance.now() / 1000);
        spawnRipple(fishing.x, fishing.wl, fishing.z, true);
        chipBurst(fishing.x, fishing.wl + 0.25, fishing.z, 0xdff4ff, 16, 2.2, 2.4);
      } else if (fishing.phase === "waiting") {
        fishing.phase = "reeling";
        fishing.timer = 0;
        fishing.caught = false;
        toast(worms() > 0
          ? "Angel eingeholt — nichts dran, der Regenwurm hängt noch am Haken. Wirf sie dort aus, wo Fische sichtbar sind."
          : "Angel eingeholt — nichts dran. " + NO_BAIT);
      }
    }
    function updateFishing(dt, tNow) {
      ripples.forEach(function (r) {
        if (r.age > 1.6) { r.mesh.visible = false; return; }
        r.age += dt;
        var f = r.age / 1.6;
        r.mesh.scale.setScalar((0.5 + f * 2.6) * (r.big || 1));
        r.mesh.material.opacity = 0.55 * (1 - f);
      });
      if (fishing.phase === "idle") return;
      if (S.swimming || S.tools.equipped !== "rod" ||
          Math.hypot(S.px - fishing.castX, S.pz - fishing.castZ) > 4.5) {
        endFishing();
        toast("Angel eingeholt.");
        return;
      }
      fishing.timer += dt;
      if (fishing.phase === "casting") {
        var cf = clamp(fishing.timer / 0.75, 0, 1);
        bobber.position.set(
          lerp(fishing.fromX, fishing.x, cf),
          lerp(fishing.fromY, fishing.wl, cf) + Math.sin(cf * Math.PI) * 2.6,
          lerp(fishing.fromZ, fishing.z, cf));
        if (cf >= 1) {
          fishing.phase = "waiting";
          fishing.timer = 0;
          fishing.window = 2.6 + Math.random() * 2.4;
          sfx.splash();
          spawnRipple(fishing.x, fishing.wl, fishing.z, true);
          seaLife.scatterFish(fishing.x, fishing.z, 2.2, false, tNow);
        }
      } else if (fishing.phase === "waiting") {
        /* With bait on the hook the fish come and nibble: the
           bobber dips and wiggles in little tugs before the bite.
           Without bait it only rides the water, and nothing bites. */
        fishing.bait = worms() > 0;
        if (fishing.bait && Math.random() < dt * 0.55) {
          fishing.nibble = 1;
          spawnRipple(fishing.x, fishing.wl, fishing.z, false);
        }
        fishing.nibble = Math.max(0, fishing.nibble - dt * 2.6);
        bobber.position.set(fishing.x + Math.sin(tNow * 13) * 0.03 * fishing.nibble,
          fishing.wl + Math.sin(tNow * 2.3) * 0.035 - fishing.nibble * 0.055, fishing.z);
        bobber.rotation.z = Math.sin(tNow * 1.9) * 0.18 +
          Math.sin(tNow * 15) * 0.35 * fishing.nibble;
        if (Math.random() < dt * 0.35) spawnRipple(fishing.x, fishing.wl, fishing.z, false);
        if (fishing.timer >= fishing.window) {
          fishing.timer = 0;
          fishing.window = 2.8 + Math.random() * 2.6;
          var seen = seaLife.visibleFishNear(fishing.x, fishing.z, 6.5);
          var chance = InselAdventure.SeaLifeRules.fishingChance(seen.score, fishing.bait);
          if (Math.random() < chance) {
            fishing.phase = "bite";
            fishing.timer = 0;
            /* The fish takes the worm: one bait per bite. */
            S.inv.worm = Math.max(0, worms() - 1);
            fishing.bait = worms() > 0;
            refreshHUD();
            saving.saveGame("action");
            sfx.splash();
            tone(880, 0.16, "sine", 1240, 0.16);
            spawnRipple(fishing.x, fishing.wl, fishing.z, true);
            toast("Es beißt! Der Schwimmer tanzt — jetzt schnell mit E einholen!");
          }
        }
      } else if (fishing.phase === "bite") {
        /* The bobber dips and dances: reel in now. */
        bobber.position.set(fishing.x + Math.sin(tNow * 17) * 0.05,
          fishing.wl - 0.10 + Math.abs(Math.sin(tNow * 9)) * 0.05, fishing.z);
        bobber.rotation.z = Math.sin(tNow * 15) * 0.5;
        if (Math.random() < dt * 6) spawnRipple(fishing.x, fishing.wl, fishing.z, false);
        if (fishing.timer > 1.7) {
          fishing.phase = "waiting";
          fishing.timer = 0;
          fishing.window = 3 + Math.random() * 2.5;
          seaLife.scatterFish(fishing.x, fishing.z, 6, false, tNow);
          toast(worms() > 0
            ? "Zu spät — der Fisch ist mit dem Regenwurm weg (" + worms() + " übrig). Warte auf den nächsten Biss oder wirf neu aus."
            : "Zu spät — der Fisch ist mit dem letzten Regenwurm weg. " + NO_BAIT);
        }
      } else if (fishing.phase === "reeling") {
        var rf = clamp(fishing.timer / 0.65, 0, 1);
        var tip2 = rodTipWorld(new THREE.Vector3());
        bobber.position.set(
          lerp(fishing.x, tip2.x, rf),
          lerp(fishing.wl, tip2.y - 0.25, rf) + Math.sin(rf * Math.PI) * 1.1,
          lerp(fishing.z, tip2.z, rf));
        if (rf >= 1) {
          var wasCaught = fishing.caught;
          endFishing();
          if (wasCaught) collectSea("fish");
        }
      }
      /* Line from the rod tip to the bobber, with a gentle sag. */
      var tip = rodTipWorld(new THREE.Vector3());
      var pos = fishLineGeo.attributes.position;
      for (var i = 0; i < 18; i++) {
        var f = i / 17;
        var sag = Math.sin(f * Math.PI) *
          (fishing.phase === "waiting" || fishing.phase === "bite" ? 0.55 : 0.12);
        pos.setXYZ(i,
          lerp(tip.x, bobber.position.x, f),
          lerp(tip.y, bobber.position.y, f) - sag,
          lerp(tip.z, bobber.position.z, f));
      }
      pos.needsUpdate = true;
    }

    return {
      diveSearch, fishing, castSpot, startCast, endFishing, reelIn, updateFishing
    };
  }

  InselAdventure.Fishing = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Fishing;
})(typeof window !== "undefined" ? window : globalThis);
