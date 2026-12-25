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
          ? { type: "shoot", t: 0.15 + hunting.bowAim.draw.power * 0.55, walk: 0 }
          : game.playerAction && (game.playerAction.t > 0 || !game.playerAction.walk) ? game.playerAction : null,
        fishing: angling.fishing.phase !== "idle", reeling: angling.fishing.phase === "reeling", bite: angling.fishing.phase === "bite"
      });
    }

    var camReach = 20;   // how far the camera currently is, where walls limit it
    /* In tight rooms one looks through the eyes of the figure. share runs from the
       camera behind (0) to the eyes (1); pitch is the outside view to return to. */
    var ownEyes = { on: false, wait: 0, share: 0, pitch: 0 };
    function tightRoom() {
      if (S.mode === "menu" || climbing.climb || S.diving || S.swimming) return false;
      if (home.playerInHut() || parts.roofed(S.px, S.pz, S.py)) return true;
      var room = places.inside(S.px, S.pz, S.py);
      return !!room && (!room.roof || room.roof - S.py < 4.5);
    }
    function updateOwnEyes(dt) {
      /* Bow aiming owns the eyes; tight-room switching waits. */
      if (hunting && (hunting.bowAim.draw.drawing || hunting.bowAim.share > 0)) return;
      var tight = tightRoom();
      /* A step through a gate or out for a moment does not flip the view. */
      ownEyes.wait = tight === ownEyes.on ? 0 : ownEyes.wait + dt;
      if (ownEyes.wait > (tight ? 0.15 : 0.35)) {
        ownEyes.on = tight; ownEyes.wait = 0;
        if (tight) { ownEyes.pitch = S.pitch; S.pitch = 0.08; } else S.pitch = ownEyes.pitch;
      }
      ownEyes.share = clamp(ownEyes.share + (ownEyes.on ? dt : -dt) / 0.4, 0, 1);
    }
    function orbitCam(dt, tNow, slowOrbit) {
      if (!slowOrbit) updateOwnEyes(dt);
      else if (ownEyes.on) { S.pitch = ownEyes.pitch; ownEyes.on = false; ownEyes.share = 0; }
      chaseCam(dt, slowOrbit);
      var bowShare = hunting ? hunting.bowAim.share : 0;
      if (slowOrbit || (!ownEyes.share && !bowShare)) return;
      var share = smooth(0, 1, Math.max(ownEyes.share, bowShare)), eye = S.py - footing.sink + (S.resting ? 1.0 : input.stance.eye), flat = Math.cos(S.pitch);
      var stride = S.grounded && !S.resting && S.speedNow > 0.1 ? Math.sin(tNow * 9) * 0.025 : 0;
      camera.position.set(lerp(camera.position.x, S.px, share), lerp(camera.position.y, eye + stride, share), lerp(camera.position.z, S.pz, share));
      camera.lookAt(camera.position.x - Math.sin(S.yaw) * flat, camera.position.y - Math.sin(S.pitch), camera.position.z - Math.cos(S.yaw) * flat);
      if (camera.near !== 0.12) { camera.near = 0.12; camera.updateProjectionMatrix(); }
      if (share > 0.55) { player.visible = false; S.face = S.yaw + Math.PI; }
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
      var cx = S.px + Math.sin(S.yaw) * Math.cos(S.pitch) * d;
      var cz = S.pz + Math.cos(S.yaw) * Math.cos(S.pitch) * d;
      var cy = S.py + 1.7 - down + Math.sin(S.pitch) * d;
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
      get landedWith() { return landedWith; }, set landedWith(value) { landedWith = value; }, animatePlayer, ownEyes, orbitCam, menuTop, menuView
    };
  }

  InselAdventure.PlayerView = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PlayerView;
})(typeof window !== "undefined" ? window : globalThis);
