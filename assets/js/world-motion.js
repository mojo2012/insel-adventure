/**
 * Insel Adventure - what moves by itself: bushes, shaken trees, flames, flags, doors, regrowth.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(game) {
    var {
      camera, atmosphere, waterLook, birds, writeEntry, updateButterflies, lava, lavaContact, windDir, seaLife, pondLife, forage, nodes, setNodeScale,
      seaRocks, riverLook, S, workshops, parts, wildlife, home, noiseBurst, crafting, isNight, apples, absHours, input, weatherView, updateWeather
    } = game;

    /* A bush the player pushes through shakes and rustles. */
    var shakingBushes = new Set(), rustleTimer = 0;
    function brushBush(bush, depth, dt) {
      bush.shake = Math.max(bush.shake || 0, 0.35 + 0.65 * depth);
      if (bush.entry) shakingBushes.add(bush);
      rustleTimer -= dt;
      if (rustleTimer <= 0) {
        rustleTimer = 0.20 + Math.random() * 0.16;
        noiseBurst(0.10 + Math.random() * 0.08, 2600 + Math.random() * 1400, 0.05 + 0.09 * depth);
      }
    }
    function updateBushes(dt, tNow) {
      shakingBushes.forEach(function (bush) {
        bush.shake = Math.max(0, bush.shake - dt * 2.2);
        var e = bush.entry, away = Math.atan2(e.x - S.px, e.z - S.pz);
        var push = bush.shake * e.sx * (0.10 + 0.05 * Math.sin(tNow * 23 + e.x));
        e.ox = Math.sin(away) * push; e.oz = Math.cos(away) * push;
        if (e.mesh) writeEntry(e, 1);
        if (!bush.shake) shakingBushes.delete(bush);
      });
    }

    /** Water, lava, weather, plants and animals: alive in the menu too. */
    function animateWorld(dt, tNow) {
      waterLook.update(tNow, atmosphere);
      riverLook.wind.value.copy(weatherView.uniforms.uWind.value);
      game.riverView.update(tNow, camera, atmosphere.drawnHeight);
      lava.clock.value = tNow;
      if (game.volcanoSmoke) game.volcanoSmoke.value = game.volcanoEmbers.value = tNow;
      birds.forEach(function (b) {
        var a = tNow * b.sp * Math.PI * 2 + b.ph;
        b.g.position.set(S.px + Math.cos(a) * b.r, S.py + b.h + Math.sin(tNow * 0.8 + b.ph) * 1.8, S.pz + Math.sin(a) * b.r);
        b.g.rotation.y = -a;
        var flap = Math.sin(tNow * 9 + b.ph * 3) * 0.65;
        b.lp.rotation.z = flap; b.rp.rotation.z = -flap;
        b.g.visible = !isNight();
      });
      updateWeather(dt);
      var eye = camera.position;
      lavaContact.update(dt, {
        x: eye.x, y: eye.y, z: eye.z, night: atmosphere.night || 0,
        wind: game.weatherNow.wind, windDir: windDir, rain: game.weatherNow.rain, listening: S.mode === "playing"
      });
      seaRocks.userData.update(tNow);
      updateButterflies(dt, tNow);
      seaLife.setNowHours(absHours());
      forage.setNowHours(absHours());
      forage.update(dt, tNow, { x: S.px, z: S.pz });
      seaLife.update(dt, tNow, {
        x: S.px, y: S.py, z: S.pz, face: S.face,
        swimming: S.swimming, diving: S.diving
      });
      pondLife.update(dt, { x: S.px, z: S.pz, speed: S.speedNow, noise: input.stance.noise }, S.hour, absHours());
      wildlife.update(dt, tNow, {
        x: S.px, y: S.py, z: S.pz, speed: S.speedNow, swimming: S.swimming,
        /* Tall grass hides whoever keeps low in it. */
        noise: input.stance.noise * (input.stance.low > 0.8 && game.grassHold > 0.3 ? 0.65 : 1)
      });
    }
    var shakingTrees = new Set(), shakingBoulders = new Set();
    /** Trees shake briefly after an axe hit. */
    function shakeTrees(dt, tNow) {
      shakingTrees.forEach(function (shTree) {
        if (!shTree.shake || shTree.felled) { shakingTrees.delete(shTree); return; }
        /* An axe hit shudders briefly; a shaken apple tree (shakeAmp)
           sways longer and stronger, crown and apples most, trunk least,
           so the whole tree moves as one piece. */
        var amp = shTree.shakeAmp || 1;
        shTree.shake = Math.max(0, shTree.shake - dt * (amp > 1 ? 1.5 : 2.4));
        var sway = Math.min(1, shTree.shake) * amp;
        var shakeOff = Math.sin(tNow * 34 + shTree.id) * 0.055 * shTree.s * sway;
        var shakeOffZ = Math.cos(tNow * 29 + shTree.id * 1.7) * 0.04 * shTree.s * sway;
        shTree.entries.forEach(function (e) {
          if (InselAdventure.TreeSpecies.FOOT_PARTS[e.part]) return;
          var part = e.part === "trunk" || e.part === "palmTrunk" ? 0.35
            : e.part === "branch" ? 0.7 : 1;
          e.ox = shakeOff * part;
          e.oz = shakeOffZ * part;
          if (e.mesh) writeEntry(e, 1);
        });
        if (shTree.shake === 0) {
          shTree.shakeAmp = 0;
          shTree.entries.forEach(function (e) {
            e.ox = 0; e.oz = 0;
            if (e.mesh) writeEntry(e, 1);
          });
          shakingTrees.delete(shTree);
        }
      });
      /* A shaken planted apple tree sways around its root. */
      apples.shakingHoles.forEach(function (hole) {
        if (!hole.shake || !hole.stageGroup) {
          if (hole.stageGroup) hole.stageGroup.rotation.set(0, 0, 0);
          apples.shakingHoles.delete(hole);
          return;
        }
        hole.shake = Math.max(0, hole.shake - dt * 1.5);
        var sway = Math.min(1, hole.shake);
        hole.stageGroup.rotation.z = Math.sin(tNow * 30 + hole.x) * 0.035 * sway;
        hole.stageGroup.rotation.x = Math.cos(tNow * 26 + hole.z) * 0.025 * sway;
        if (hole.shake === 0) {
          hole.stageGroup.rotation.set(0, 0, 0);
          apples.shakingHoles.delete(hole);
        }
      });
    }
    /** Roofs, cabinet doors and fires; boulders shudder after a hammer hit. */
    function animateBuildings(dt, tNow) {
      /* Roof fades when standing inside a hut so the camera stays clear. */
      var insideHut = home.playerInHut();
      game.huts.forEach(function (h) {
        var target = h === insideHut ? 0.16 : 1;
        if (Math.abs(h.roofFade - target) > 0.01) {
          h.roofFade += (target - h.roofFade) * Math.min(1, dt * 7);
          h.roofMats.forEach(function (m) {
            m.opacity = h.roofFade;
            m.depthWrite = h.roofFade > 0.6;
          });
        }
      });
      /* Boulders shudder briefly after a hammer hit. */
      shakingBoulders.forEach(function (b) {
        if (!b.shake) { shakingBoulders.delete(b); return; }
        b.shake = Math.max(0, b.shake - dt * 3.2);
        var off = Math.sin(tNow * 46 + b.id) * 0.05 * b.shake;
        b.main.position.x = off;
        b.main.rotation.z = off * 0.35;
        if (b.shake === 0) { b.main.position.x = 0; b.main.rotation.z = 0; }
      });
      /* Cabinet doors swing open while its storage panel is shown. */
      game.cabinets.forEach(function (cab) {
        var target = cab === game.openCabinet ? 1 : 0;
        if (Math.abs(cab.doorOpen - target) > 0.005) {
          cab.doorOpen += (target - cab.doorOpen) * Math.min(1, dt * 6);
          if (cab.lid) { cab.lid.rotation.x = -cab.doorOpen * 1.75; return; }
          cab.doors[0].rotation.y = -cab.doorOpen * 1.85;
          cab.doors[1].rotation.y = cab.doorOpen * 1.85;
        }
      });
      /* Campfires: shader flames lean with the weather wind, sparks
         and smoke drift downwind, and the light flickers with the
         flames. Far fires are culled whole; sparks and smoke only
         burn near the player (see campfire-model.js). */
      var fireWeather = typeof game.weatherNow !== "undefined" && game.weatherNow
        ? game.weatherNow : { wind: 0.2, rain: 0 };
      var firePixelScale = atmosphere.drawnHeight /
        (2 * Math.tan(camera.fov * Math.PI / 360));
      game.campfires.forEach(function (fire) {
        var fdx = fire.x - S.px, fdz = fire.z - S.pz;
        var dist2 = fdx * fdx + fdz * fdz;
        if (dist2 > 200 * 200) {
          fire.light.intensity = 0;
          fire.fire.group.visible = false;
          return;
        }
        fire.fire.group.visible = true;
        var flicker = fire.fire.update(dt, {
          wind: fireWeather.wind,
          windDir: { x: 0.87, z: 0.49 },
          night: atmosphere.night || 0,
          rain: fireWeather.rain,
          distance: Math.sqrt(dist2),
          pixelScale: firePixelScale
        });
        var nightBoost = isNight() ? 1.0 : 0.45;
        fire.light.intensity = 29 * flicker * nightBoost;
      });
      crafting.updateCooking(dt);
      workshops.update();
      home.updateFishTraps(dt);
    }
    /** Gathered things grow back after a while. */
    var regrowWait = 0;
    function regrowNodes(dt) {
      regrowWait += dt;
      if (regrowWait < 0.5) return;
      dt = regrowWait; regrowWait = 0;
      nodes.forEach(function (n) {
        if (n.available || n.gone || n.tree && (n.tree.felled || n.tree.removed)) return;
        n.timer -= dt;
        /* Nothing grows through the floor of a house. */
        if (n.timer <= 0 && parts.near(n.x, n.z, 0.4)) n.timer = 60;
        else if (n.timer <= 0) {
          n.available = true;
          setNodeScale(n, 1, false);
        }
      });
    }

    return {
      brushBush, updateBushes, animateWorld, shakingTrees, shakingBoulders, shakeTrees, animateBuildings, regrowNodes
    };
  }

  InselAdventure.WorldMotion = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.WorldMotion;
})(typeof window !== "undefined" ? window : globalThis);
