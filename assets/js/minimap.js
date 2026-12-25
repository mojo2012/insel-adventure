/**
 * Insel Adventure - the map with its marks and the waypoint.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, smooth, D, H, LAKES, VOLCANO, RIVERS, SPAWN, moisture, riverInfo, groundH, riverCourses, softGround, SIGHTS, S, workshops, parts,
      closeOtherDialogs, dialogsChanged, toast
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    var MAP_RANGE = D(2320);
    var mapBase = (function () {
      var SIZE = 1024, K = SIZE / 380;
      var cv = document.createElement("canvas");
      cv.width = cv.height = SIZE;
      var ctx = cv.getContext("2d");
      var range = MAP_RANGE, cells = 256, step = SIZE / cells;
      var hs = new Float32Array(cells * cells);
      var gx, gy, x, z, h;
      for (gy = 0; gy < cells; gy++) {
        for (gx = 0; gx < cells; gx++) {
          x = (gx / (cells - 1) * 2 - 1) * range;
          z = (gy / (cells - 1) * 2 - 1) * range;
          hs[gy * cells + gx] = groundH(x, z);
        }
      }
      var c = new THREE.Color(), mapTone = new THREE.Color(), mapSoft = {};
      for (gy = 0; gy < cells; gy++) {
        for (gx = 0; gx < cells; gx++) {
          x = (gx / (cells - 1) * 2 - 1) * range;
          z = (gy / (cells - 1) * 2 - 1) * range;
          h = hs[gy * cells + gx];
          if (h < -0.35) continue;
          var vdist = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
          /* Lake water is flat cartographic blue. River water is drawn
             as a ribbon over the terrain below, never as shaded terrain
             cells: a sampled channel cell beside the line would read as
             a dark offset edge - a shadow the river does not have. */
          var lakeWater = LAKES.some(function (lake) {
            return Math.hypot(x - lake.x, z - lake.z) < lake.r * 0.97 && h < lake.level;
          });
          var mapRiver = riverInfo(x, z);
          var nearRiver = mapRiver && mapRiver.dist < D(64);
          if (lakeWater) c.setHex(0x2a9db8);
          else if (vdist < VOLCANO.r * 0.95 && h > H(52)) c.setHex(0x4a4540);
          else if (h < 2.3) c.setHex(0xeed9a3);
          else if (h > H(150) && vdist > VOLCANO.r) c.setHex(0xf4f7f7);
          else if (h > H(118)) c.setHex(0x8d8a80);
          else if (h > H(90)) c.setHex(0x7d8f5a);
          else if (h < H(62) && moisture(x, z) < -0.25) c.setHex(0xa9a355);
          else if (moisture(x, z) > 0.18) c.setHex(0x2f6331);
          else c.setHex(0x5da24e);
          if (!lakeWater && h > 0.4) {
            softGround.at(x, z, mapSoft);
            [["mire", 0x4d4a2a], ["bog", 0x7a5a3c], ["gravel", 0xb9b2a4]].forEach(function (tone) {
              c.lerp(mapTone.setHex(tone[1]), smooth(0.2, 0.6, mapSoft[tone[0]]) * 0.75);
            });
          }
          /* Slope shading so mountains and valleys stay readable - but
             never on water, on the shore, or in the floodplain beside a
             river. There the directional shading darkened one bank and
             the bright river line on top of it looked like a tube with
             a drop shadow instead of a flat map symbol. */
          var hE = hs[gy * cells + Math.min(gx + 1, cells - 1)];
          var hN = hs[Math.max(gy - 1, 0) * cells + gx];
          var mapSlope = Math.hypot(hE - h, hN - h) / (range * 2 / cells);
          if (!lakeWater && !nearRiver && h >= 2.3) {
            if (mapSlope > 0.55) c.lerp(new THREE.Color(0x6d6a61), clamp((mapSlope - 0.55) * 1.1, 0, 0.75));
            var shade = clamp(0.86 + (h - hE) * 0.030 + (h - hN) * 0.018, 0.50, 1.28);
            c.multiplyScalar(shade);
          }
          ctx.fillStyle = "#" + c.getHexString();
          ctx.fillRect(gx * step, gy * step, step + 0.6 * K, step + 0.6 * K);
        }
      }
      var scale = SIZE / (range * 2);
      function mx(wx) { return SIZE / 2 + wx * scale; }
      function mz(wz) { return SIZE / 2 + wz * scale; }
      /* Rivers and dry gorge as flat cartographic ribbons that follow
         the real course: narrow at the source, wider downstream,
         tributaries narrower than their main river. One flat colour, no
         shadow, no dark offset stroke and no highlight - the line is the
         water, nothing sits under or beside it. */
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      RIVERS.forEach(function (rv) {
        ctx.strokeStyle = rv.dry ? "rgba(176,141,87,.9)" : "rgba(47,156,196,.95)";
        for (var idx = 1; idx < rv.path.length; idx++) {
          var a = rv.path[idx - 1], b = rv.path[idx];
          var prog = (a.prog + b.prog) / 2;
          ctx.lineWidth = Math.max(0.9, (rv.dry
            ? 0.9 + 1.1 * prog
            : 1.15 + 2.5 * Math.pow(prog, 1.1)) * (rv.width || 1)) * K;
          ctx.beginPath();
          ctx.moveTo(mx(a.x), mz(a.z));
          ctx.lineTo(mx(b.x), mz(b.z));
          ctx.stroke();
        }
      });
      /* Volcano symbol. */
      var vx = mx(VOLCANO.x), vz = mz(VOLCANO.z);
      ctx.beginPath();
      ctx.moveTo(vx, vz - 11 * K);
      ctx.lineTo(vx + 12 * K, vz + 9 * K);
      ctx.lineTo(vx - 12 * K, vz + 9 * K);
      ctx.closePath();
      ctx.fillStyle = "#4a4540";
      ctx.fill();
      ctx.lineWidth = 1.6 * K;
      ctx.strokeStyle = "rgba(255,255,255,.85)";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(vx, vz - 3 * K, 3.4 * K, 0, Math.PI * 2);
      ctx.fillStyle = "#ff6a1e";
      ctx.fill();
      return cv;
    })();
    function mapExpanded() { return $("minimap").classList.contains("expanded"); }
    /** Size the canvas backing store to its CSS size x devicePixelRatio. */
    function fitMapCanvas() {
      var cv = $("mapCanvas");
      var css = cv.clientWidth || 146;
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      var px = Math.max(146, Math.round(css * dpr));
      if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
      return cv;
    }
    function drawMinimap() {
      var cv = fitMapCanvas();
      var ctx = cv.getContext("2d");
      var W = cv.width, C = W / 2, range = MAP_RANGE, scale = C / range;
      var u = W / 520;   // overlay unit: sizes were tuned at 520 px
      var expanded = mapExpanded();
      var grad = ctx.createRadialGradient(C, C, 40 * u, C, C, C);
      grad.addColorStop(0, "#2b8aa5");
      grad.addColorStop(1, "#155e78");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, W);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(mapBase, 0, 0, W, W);
      /* Rivers the player led away: dry beds first, then the new courses. */
      if (riverCourses.changed) [true, false].forEach(function (dry) {
        riverCourses.pieces.forEach(function (p) {
          if (dry ? !p.goal : !p.stream) return;
          ctx.beginPath();
          p.stations.forEach(function (at, i) { if (i <= p.limit) ctx.lineTo(C + at.x * scale, C + at.z * scale); });
          ctx.lineWidth = (dry ? 4 : 2.4) * W / 380;
          ctx.lineCap = ctx.lineJoin = "round";
          ctx.strokeStyle = dry ? "#b08d57" : "#2f9cc4";
          ctx.stroke();
        });
      });
      function dot(x, z, r, color, stroke) {
        ctx.beginPath();
        ctx.arc(C + x * scale, C + z * scale, r * u, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        if (stroke) { ctx.lineWidth = 2.5 * u; ctx.strokeStyle = stroke; ctx.stroke(); }
      }
      var written = [];   // places of the names so far: none covers another
      function label(x, z, text, dy) {
        ctx.font = "800 " + Math.round(15 * u) + "px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 4 * u;
        ctx.strokeStyle = "rgba(8,28,36,.85)";
        var lx = C + x * scale, wide = ctx.measureText(text).width / 2 + 4 * u, ly = [dy || -14, -34, -54, -74].map(function (off) { return C + z * scale + off * u; }).filter(function (y) {
          return !written.some(function (w) { return Math.abs(w.x - lx) < w.wide + wide && Math.abs(w.y - y) < 18 * u; });
        })[0];
        if (ly === undefined) return;
        written.push({ x: lx, y: ly, wide: wide });
        ctx.strokeText(text, lx, ly);
        ctx.fillStyle = "#fff7e0";
        ctx.fillText(text, lx, ly);
      }
      dot(SPAWN.x + 34, SPAWN.z + 20, 5, "#9a7448", "rgba(255,255,255,.8)");
      if (expanded) label(SPAWN.x + 34, SPAWN.z + 20, "Startstrand");
      SIGHTS.forEach(function (lm) {
        if (lm.found) {
          dot(lm.x, lm.z, 7, "#ffd97a", "#7a5410");
          if (expanded) label(lm.x, lm.z, lm.name.replace(/^der |^die |^das /, ""));
        }
      });
      game.campfires.forEach(function (f) { dot(f.x, f.z, 6.5, "#f59a23", "#fff2d8"); });
      workshops.each(function (f, kind) { dot(f.x, f.z, 6.5, kind.dot[0], kind.dot[1]); });
      game.fishTraps.forEach(function (f) { dot(f.x, f.z, 5.5, "#c23b2e", "#fff2d8"); });
      game.mats.forEach(function (m) { dot(m.x, m.z, 5, "#c2a15a", "#fff2d8"); });
      game.beds.forEach(function (b) { dot(b.x, b.z, 5.5, "#3e7a8a", "#fff2d8"); });
      game.huts.forEach(function (h) {
        dot(h.x, h.z, h.kind === "house" ? 8 : 6.5,
          h.kind === "house" ? "#e6d9bd" : "#f0e7d3", "#75543a");
        if (expanded) label(h.x, h.z, h.kind === "house" ? "Dein Haus" : "Deine Hütte");
      });
      parts.houses().forEach(function (h) {
        dot(h.x, h.z, 8, "#e6d9bd", "#75543a");
        if (expanded) label(h.x, h.z, "Dein Haus");
      });
      game.wells.forEach(function (w) { dot(w.x, w.z, 6, "#4fc3e8", "#e8f7fd"); });
      game.cabinets.forEach(function (c) { dot(c.x, c.z, c.kind === "chest" ? 4.5 : 5.5, "#a06a3a", "#fff2d8"); });
      game.holes.forEach(function (h) {
        if (h.plantedAt != null) dot(h.x, h.z, 5, "#7bc96f", "#1e4620");
        else if (h.water != null) dot(h.x, h.z, 5, "#4fc3e8", "#14425c");
      });
      /* Waypoint pin. */
      if (S.waypoint) {
        var wx = C + S.waypoint.x * scale, wz = C + S.waypoint.z * scale;
        ctx.save();
        ctx.translate(wx, wz);
        ctx.beginPath();
        ctx.moveTo(0, 4 * u);
        ctx.bezierCurveTo(-11 * u, -8 * u, -9 * u, -22 * u, 0, -22 * u);
        ctx.bezierCurveTo(9 * u, -22 * u, 11 * u, -8 * u, 0, 4 * u);
        ctx.fillStyle = "#e04a2e";
        ctx.fill();
        ctx.lineWidth = 2.4 * u;
        ctx.strokeStyle = "#fff2d8";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -14 * u, 4.4 * u, 0, Math.PI * 2);
        ctx.fillStyle = "#fff7e0";
        ctx.fill();
        ctx.restore();
        if (expanded) label(S.waypoint.x, S.waypoint.z, "Wegpunkt", 22);
      }
      /* Player as an arrow in view direction. */
      var px = C + S.px * scale, pz = C + S.pz * scale;
      var ang = Math.atan2(Math.cos(S.face), Math.sin(S.face));
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(ang);
      ctx.scale(u, u);
      ctx.beginPath();
      ctx.moveTo(13, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#c23b2e";
      ctx.lineWidth = 3;
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    function toggleMap(force) {
      var el = $("minimap");
      var open = force != null ? force : !el.classList.contains("expanded");
      if (open) closeOtherDialogs("map");
      el.classList.toggle("expanded", open);
      el.setAttribute("aria-label", open
        ? "Inselkarte: klicken setzt einen Wegpunkt, M oder ✕ schließt"
        : "Inselkarte vergrößern");
      $("mapLabel").textContent = open
        ? (S.waypoint
          ? "Klicken: Wegpunkt verschieben · Marker antippen: löschen · M: schließen"
          : "Auf die Karte klicken, um einen Wegpunkt zu setzen · M: schließen")
        : "Inselkarte · M";
      $("btnWaypointClear").hidden = !(open && S.waypoint);
      dialogsChanged();
      drawMinimap();
    }
    /** Set, move or clear the waypoint; persists and refreshes HUD/map. */
    function setWaypoint(wp) {
      S.waypoint = InselAdventure.MapRules.normalizeWaypoint(wp, MAP_RANGE);
      if (mapExpanded()) {
        $("btnWaypointClear").hidden = !S.waypoint;
        $("mapLabel").textContent = S.waypoint
          ? "Klicken: Wegpunkt verschieben · Marker antippen: löschen · M: schließen"
          : "Auf die Karte klicken, um einen Wegpunkt zu setzen · M: schließen";
      }
      drawMinimap();
      updateWaypointHud();
      game.saving.saveGame("action");
    }
    function mapClick(e) {
      if (S.mode !== "playing") return;
      if (!mapExpanded()) { toggleMap(true); return; }
      var rect = $("mapCanvas").getBoundingClientRect();
      var fx = (e.clientX - rect.left) / rect.width;
      var fy = (e.clientY - rect.top) / rect.height;
      if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
      /* Tapping the marker itself clears it instead of moving it. */
      if (S.waypoint) {
        var f = InselAdventure.MapRules.fractionFromWorld(S.waypoint.x, S.waypoint.z, MAP_RANGE);
        var dxPx = (fx - f.fx) * rect.width, dyPx = (fy - f.fy) * rect.height;
        if (Math.hypot(dxPx, dyPx) < 24) {
          setWaypoint(null);
          toast("Wegpunkt gelöscht.");
          return;
        }
      }
      var wp = InselAdventure.MapRules.worldFromFraction(fx, fy, MAP_RANGE);
      setWaypoint(wp);
      var dist = Math.round(InselAdventure.MapRules.distance({ x: S.px, z: S.pz }, S.waypoint));
      toast("Wegpunkt gesetzt — " + dist + " m entfernt. Der Pfeil oben zeigt die Richtung.");
    }
    /** Direction arrow + distance to the waypoint, relative to the camera. */
    /** Write to the page only what changed: even equal values cost work there. */
    function putStyle(el, name, value) {
      var had = el._put || (el._put = {});
      if (had[name] !== value) el.style[name] = had[name] = value;
    }
    function putText(el, value) {
      if (el.textContent !== value) el.textContent = value;
    }
    function updateWaypointHud() {
      var hud = $("waypointHud");
      if (!hud) return;
      if (!S.waypoint || S.mode !== "playing") {
        hud.classList.remove("show");
        return;
      }
      var dist = InselAdventure.MapRules.distance({ x: S.px, z: S.pz }, S.waypoint);
      var arrived = dist <= InselAdventure.MapRules.ARRIVED_METRES;
      hud.classList.add("show");
      hud.classList.toggle("arrived", arrived);
      var rel = InselAdventure.MapRules.relativeBearing(
        InselAdventure.MapRules.bearing({ x: S.px, z: S.pz }, S.waypoint), S.yaw);
      putStyle($("waypointArrow"), "transform",
        "rotate(" + (arrived ? 0 : rel).toFixed(3) + "rad)");
      putText($("waypointArrow"), arrived ? "✓" : "↑");
      putText($("waypointText"), arrived
        ? "Wegpunkt erreicht"
        : "Wegpunkt · " + Math.round(dist) + " m");
    }

    return {
      MAP_RANGE, mapExpanded, drawMinimap, toggleMap, setWaypoint, mapClick, putStyle, updateWaypointHud
    };
  }

  InselAdventure.Minimap = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Minimap;
})(typeof window !== "undefined" ? window : globalThis);
