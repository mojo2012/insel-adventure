/**
 * Insel Adventure - the animated figure and the camera.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, lerp, smooth, reducedMotion, waterLevelAt, groundH, camera, forestStreamer, treeRegistry, player, pParts, vineRocks, rockArches, places,
      S, parts, home, hunting, angling, footing, input, climbing
    } = game;


    var landedWith = 0;   // fall speed at the moment of landing, else 0
    var playerAnimation = InselAdventure.PlayerAnimation.create(THREE, pParts, { reducedMotion: reducedMotion });
    /** Height of the ground below a point of the body frame. */
    function groundBelow(x, z) {
      if (S.swimming || S.restingOn === "bed" || S.restingOn === "mat") return 0;
      var c = Math.cos(S.face), s = Math.sin(S.face);
      return home.standingHeight(S.px + c * x + s * z, S.pz - s * x + c * z, S.py) - S.py;
    }
    function animatePlayer(dt, tNow) {
      playerAnimation.update(dt, {
        time: tNow, speed: S.speedNow, face: S.face, grounded: S.grounded, vy: S.vy, landed: landedWith,
        wading: S.wading, swimming: S.swimming, diving: S.diving,
        torch: S.torch > 0,
        climb: climbing.climb && !climbing.climb.fall ? climbing.climb : null,
        carrying: !climbing.climb && S.tools.equipped !== "hand" && S.tools[S.tools.equipped] ? S.tools.equipped : null,
        ground: groundBelow, rest: S.resting ? game.restMove : null, low: input.stance.low,
        action: hunting && hunting.bowAim.draw.drawing
          ? { type: hunting.bowAim.kind === "spear" ? "throw" : "shoot",
              t: 0.15 + hunting.bowAim.draw.power * 0.45, walk: 0 }
          : game.playerAction && (game.playerAction.t > 0 || !game.playerAction.walk) ? game.playerAction : null,
        fishing: angling.fishing.phase !== "idle", reeling: angling.fishing.phase === "reeling", bite: angling.fishing.phase === "bite"
      });
    }

    var camReach = 20;   // how far the camera currently is, where walls limit it
    /* Through the eyes of the figure: when the player wants it, in tight rooms and
       where rock leaves the camera no room behind. share runs from the camera behind
       (0) to the eyes (1); pitch is the outside view to return to. */
    var SQUEEZED = 2.6, ROOMY = 3.4;   // metres left for the camera
    var ownEyes = {
      on: false, wait: 0, share: 0, pitch: 0, wanted: false, refused: false,
      want: function (on) { ownEyes.wanted = on; ownEyes.refused = false; },
      /** The key: into the eyes or out of them, also where the game chose them itself. */
      toggle: function () {
        if (S.mode !== "playing") return;
        var inside = ownEyes.wanted || ownEyes.on;
        ownEyes.wanted = !inside; ownEyes.refused = inside;
        ownEyes.wait = 1;
      }
    };
    function tightRoom() {
      if (S.mode === "menu" || climbing.climb || S.diving || S.swimming) return false;
      if (home.playerInHut() || parts.roofed(S.px, S.pz, S.py)) return true;
      if (camReach < Math.min(game.camDist, ownEyes.on ? ROOMY : SQUEEZED) - 0.05) return true;
      var room = places.inside(S.px, S.pz, S.py);
      return !!room && (!room.roof || room.roof - S.py < 4.5);
    }
    function updateOwnEyes(dt) {
      /* Nothing flips the view while bow or spear are aimed. */
      if (hunting && hunting.bowAim.draw.drawing) return;
      var tight = tightRoom();
      if (!tight) ownEyes.refused = false;
      var eyes = ownEyes.wanted || tight && !ownEyes.refused;
      /* A step through a gate or out for a moment does not flip the view. */
      ownEyes.wait = eyes === ownEyes.on ? 0 : ownEyes.wait + dt;
      if (ownEyes.wait > (ownEyes.wanted ? 0 : eyes ? 0.12 : 0.5)) {
        ownEyes.on = eyes; ownEyes.wait = 0;
        if (eyes) { ownEyes.pitch = S.pitch; S.pitch = 0.08; } else S.pitch = ownEyes.pitch;
      }
      ownEyes.share = clamp(ownEyes.share + (ownEyes.on ? dt : -dt) / 0.3, 0, 1);
    }
    /* Where the head is against the feet, followed softly so that work does not shake the view. */
    var head = new THREE.Vector3(), headAt = { x: 0, y: 1.62, z: 0, known: false };
    function followHead(dt) {
      player.updateWorldMatrix(false, true);
      head.setFromMatrixPosition(pParts.head.matrixWorld);
      /* On the feet the eyes keep their height; climbing and in the water they go with the head. */
      var free = climbing.climb || S.swimming || S.diving, follow = headAt.known ? 1 - Math.exp(-dt * (free ? 14 : 9)) : 1;
      var y = free ? head.y - S.py + 0.10 : (S.resting ? 1.0 : input.stance.eye) - footing.sink;
      headAt.x += (clamp(head.x - S.px, -0.9, 0.9) - headAt.x) * follow; headAt.z += (clamp(head.z - S.pz, -0.9, 0.9) - headAt.z) * follow;
      headAt.y += (y - headAt.y) * follow;
      headAt.known = true;
    }
    /* What hangs on the back would reach into the picture when the body leans. */
    var stowedSeen = true;
    function showStowed(seen) {
      if (seen === stowedSeen) return;
      stowedSeen = seen;
      Object.keys(pParts.beltTools).forEach(function (type) {
        pParts.beltTools[type].traverse(function (o) { o.layers.set(seen ? 0 : 1); });
      });
    }
    function orbitCam(dt, tNow, slowOrbit) {
      if (!slowOrbit) updateOwnEyes(dt);
      else if (ownEyes.on) { S.pitch = ownEyes.pitch; ownEyes.on = false; ownEyes.share = 0; }
      chaseCam(dt, slowOrbit);
      if (slowOrbit || !ownEyes.share) { headAt.known = false; showStowed(true); return; }
      followHead(dt);
      var share = smooth(0, 1, ownEyes.share), flat = Math.cos(S.pitch);
      var stride = S.grounded && !S.resting && S.speedNow > 0.1 && !reducedMotion ? Math.sin(tNow * 9) * 0.02 : 0, ahead = 0.07 + 0.17 * Math.max(0, Math.sin(S.pitch));   // looking down past the chest
      camera.position.set(lerp(camera.position.x, S.px + headAt.x - Math.sin(S.yaw) * ahead, share), lerp(camera.position.y, S.py + headAt.y + stride, share),
        lerp(camera.position.z, S.pz + headAt.z - Math.cos(S.yaw) * ahead, share));
      camera.lookAt(camera.position.x - Math.sin(S.yaw) * flat, camera.position.y - Math.sin(S.pitch), camera.position.z - Math.cos(S.yaw) * flat);
      if (camera.near !== 0.12) { camera.near = 0.12; camera.updateProjectionMatrix(); }
      /* One sees one's own arms and body, but not on the way through the back;
         the head leaves itself out (player-model.js). */
      if (share > 0.4) player.visible = share > 0.98;
      showStowed(share <= 0.4);
      if (share > 0.55 && !climbing.climb && !S.resting && !(game.playerAction && !InselAdventure.PlayerAnimation.ACTIONS[game.playerAction.type].upper)) S.face = S.yaw + Math.PI;
    }
    /* The view behind the main menu (menu-view.js), chosen anew when the player stands elsewhere. */
    var menuSeen = null;
    function menuTop(x, z) { return Math.max(groundH(x, z), waterLevelAt(x, z)); }
    function menuView() {
      if (menuSeen && menuSeen.px === S.px && menuSeen.pz === S.pz && menuSeen.py === S.py) return menuSeen;
      var at = { x: S.px, y: Math.max(S.py, menuTop(S.px, S.pz)), z: S.pz };
      menuSeen = Object.assign(InselAdventure.MenuView.choose(at, {
        top: menuTop,
        free: function (from, to) {
          var x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, way = Math.hypot(x, y, z);
          return [places, vineRocks, rockArches, game.crags].every(function (rock) {
            return rock.sight(from.x, from.y, from.z, x / way, y / way, z / way, way) >= way - 0.01;
          });
        },
        crowded: function (x, y, z) {
          function near(t) { return !t.felled && Math.hypot(t.x - x, t.z - z) < 13 && groundH(t.x, t.z) + (t.height || 12) > y - 2; }
          return treeRegistry.some(near) || forestStreamer.entriesNear(x, z, 13).length > 0;
        }
      }), { at: at, px: S.px, py: S.py, pz: S.pz });
      return menuSeen;
    }
    /** How far above the eyes the camera at (cx, cz) has to be so that no ground
        lies between: on a slope it looks over the hill, never from inside it. */
    function groundRise(eyeY, cx, cz) {
      var steepest = -1e9, steps = 14;
      for (var i = 2; i <= steps; i++) {
        var f = i / steps, x = lerp(S.px, cx, f), z = lerp(S.pz, cz, f);
        steepest = Math.max(steepest, (groundH(x, z) + 0.7 * f - eyeY) / f);
      }
      return steepest;
    }
    function groundSight(eyeY, dx, dy, dz, limit) {
      for (var s = 0.5; s < limit; s += 0.5) if (groundH(S.px + dx * s, S.pz + dz * s) + 0.15 > eyeY + dy * s) return Math.max(0.3, s - 0.5);
      return limit;
    }
    function chaseCam(dt, slowOrbit) {
      if (slowOrbit && !reducedMotion) S.yaw += dt * 0.12;
      /* Inside a hut the camera moves closer; while diving it follows
         under water, closer and above the seabed instead of the surface. */
      var down = (S.diving || S.resting ? 0 : InselAdventure.Stance.at([0, 0.42, 1.05], input.stance.low)) + footing.sink * 0.6;
      var d = home.playerInHut() ? Math.min(game.camDist, 4.2)
        : S.diving ? Math.min(game.camDist, 8.5) : game.camDist;
      /* While looking through the eyes: where the camera would be otherwise. */
      var pitch = ownEyes.on ? ownEyes.pitch : S.pitch;
      var cx = S.px + Math.sin(S.yaw) * Math.cos(pitch) * d;
      var cz = S.pz + Math.cos(S.yaw) * Math.cos(pitch) * d;
      var cy = S.py + 1.7 - down + Math.sin(pitch) * d;
      var room = !S.diving && places.inside(S.px, S.pz, S.py);
      if (!room && !S.diving && !slowOrbit) {
        var eyes = S.py + 1.55 - down, flat = Math.hypot(cx - S.px, cz - S.pz), rise = Math.min(groundRise(eyes, cx, cz), flat * 1.3);
        if (cy < eyes + rise) {
          /* Up over the hill, but not farther away. */
          var share = Math.min(1, d / Math.hypot(flat, rise));
          cx = S.px + (cx - S.px) * share; cz = S.pz + (cz - S.pz) * share; cy = eyes + rise * share;
        }
      }
      function lens(near) { if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); } }
      lens(room ? 0.12 : 0.5);
      if (room || !slowOrbit) {
        /* Never behind a wall: come closer instead. */
        var eyeY = S.py + 1.55 - down, vx = cx - S.px, vy = cy - eyeY, vz = cz - S.pz, reach = Math.hypot(vx, vy, vz);
        var free = places.sight(S.px, eyeY, S.pz, vx / reach, vy / reach, vz / reach, Math.min(reach, room ? 5.2 : reach));
        free = vineRocks.sight(S.px, eyeY, S.pz, vx / reach, vy / reach, vz / reach, free);
        free = rockArches.sight(S.px, eyeY, S.pz, vx / reach, vy / reach, vz / reach, free);
        free = game.crags.sight(S.px, eyeY, S.pz, vx / reach, vy / reach, vz / reach, free);
        /* A wall of earth steeper than that. */
        if (!room && !S.diving) free = groundSight(eyeY, vx / reach, vy / reach, vz / reach, free);
        camReach = free < camReach ? free : Math.min(free, camReach + dt * 7);
        if (camReach < reach - 0.01) {
          camera.position.set(S.px + vx / reach * camReach, eyeY + vy / reach * camReach, S.pz + vz / reach * camReach);
          camera.position.y = Math.max(camera.position.y, waterLevelAt(camera.position.x, camera.position.z) + 0.3);
          if (!room) {
            camera.position.y = Math.max(camera.position.y, groundH(camera.position.x, camera.position.z) + 0.4);
            if (camReach < 4) lens(0.2);   // the slope beside a close camera must not be cut open
          }
          camera.lookAt(S.px, S.py + 1.55 - down, S.pz);
          player.visible = camReach > 0.75;
          return;
        }
      }
      player.visible = true;
      var minY = S.diving
        ? groundH(cx, cz) + 0.45
        : Math.max(groundH(cx, cz), waterLevelAt(cx, cz)) + 0.7;
      if (cy < minY) cy = minY;
      /* Whoever dives keeps the view under water. */
      var deepest = waterLevelAt(cx, cz) - 0.35;
      if (S.diving && S.py + 1.2 < deepest && minY < deepest) cy = Math.min(cy, deepest);
      camera.position.set(cx, cy, cz);
      camera.lookAt(S.px, S.py + (S.diving ? 1.15 : 1.55 - down), S.pz);
    }

    return {
      get landedWith() { return landedWith; }, set landedWith(value) { landedWith = value; }, animatePlayer, playerAnimation, ownEyes, orbitCam, menuTop, menuView
    };
  }

  InselAdventure.PlayerView = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PlayerView;
})(typeof window !== "undefined" ? window : globalThis);
