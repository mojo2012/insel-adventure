/**
 * Insel Adventure - the small and the large map, their marks and the waypoint.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /* Signs of the places, by their names; whatever is left is an arch of rock. */
  var SIGHT_SIGNS = [[/Feuertempel|Halle der Glut/, "temple"], [/Vulkan/, "volcano"], [/Leuchtturm/, "light"], [/tempel/i, "temple"], [/dorf/i, "village"], [/Wrack|Strandgut/, "wreck"], [/Ballon/, "balloon"], [/festung/i, "fort"],
    [/Steinkreis/, "stones"], [/Riesenbaum/, "tree"], [/Mine|Bergmanns|tiefe Kammer/, "mine"], [/Grab/, "grave"], [/See$|see$/, null], [/Höhle/, "cave"], [/fels$|stein$|gipfel$/, "peak"], [/./, "arch"]];
  function sightSign(name) { return SIGHT_SIGNS.find(function (s) { return s[0].test(name); })[1]; }
  /** "das zweite Wrack im Nordwesten" is written as "zweites Wrack". */
  function sightTitle(name) {
    return name.replace(/^das (\S+e) /, "$1s ").replace(/^der (\S+e) /, "$1r ").replace(/^(der|die|das|ein|eine) /, "").replace(/ (mit|an|im) .*/, "");
  }
  /* What the tooltip slip says about a discovered place, in plain German. */
  var SIGHT_TIPS = [
    [/Höhlensee/, "Ein stiller See tief in der Höhle."],
    [/Feuertempel/, "Ein steinernes Gesicht im Hang des Vulkans. Sein Maul führt in den Berg."],
    [/Halle der Glut/, "Zwei Seen aus Lava tief unter dem Vulkan."],
    [/Vulkan/, "Der Vulkan mit seinem Krater. Von hier oben siehst du fast die ganze Insel."],
    [/Leuchtturm/, "Alter Leuchtturm an der Nordküste. Er warnte früher die Schiffe vor den Felsen."],
    [/tempel/i, "Ruinen eines alten Tempels. Zwischen den Steinen liegen noch Funde."],
    [/dorf/i, "Ein verlassenes Fischerdorf. In den Hütten findest du alte Sachen."],
    [/Ballon/, "Ein Heißluftballon hängt in einer alten Eiche. Darunter liegt sein Gepäck."],
    [/Strandgut/, "Trümmer, Kisten und das Lager der Geretteten. Draußen am Felsen liegt das Schiff."],
    [/Wrack/, "Ein gestrandetes Schiff. Im Wrack und drumherum liegt Brauchbares."],
    [/festung/i, "Eine alte Bergfestung mit Tor und Mauern. Drinnen warten Funde."],
    [/Steinkreis/, "Ein Kreis aus aufgerichteten Steinen. Niemand weiß, wer ihn gebaut hat."],
    [/Riesenbaum/, "Ein uralter, riesiger Baum. Nur die Bandsäge kommt durch seinen Stamm."],
    [/Bergmanns/, "Hütten, Schmiede und Förderturm der Grube St. Barbara. Seit 1897 wohnt hier niemand mehr."],
    [/tiefe Kammer/, "Eine Höhle voller Kristalle hinter dem eingestürzten Stollen."],
    [/Mine/, "Eine alte Mine mit Gleisen und Loren. Tief drinnen glänzt noch Erz."],
    [/Grab/, "Ein vergessenes Grab. Den Toten wurden Gaben mitgegeben."],
    [/Höhle/, "Eine Höhle im Fels. Nimm eine Fackel mit, drinnen ist es dunkel."],
    [/See$|see$/, "Der große See. Süßwasser zum Trinken und Fische zum Angeln."],
    [/fels$|stein$|gipfel$/, "Ein hoher Felsen. Von oben hast du einen weiten Blick über die Insel."],
    [/./, "Ein Bogen aus Fels, vom Wind und Wetter geformt."]
  ];
  /** Tooltip for a discovered place: its short name and one plain sentence. */
  function sightTip(name) {
    return { title: sightTitle(name), text: SIGHT_TIPS.find(function (t) { return t[0].test(name); })[1] };
  }
  var OWN_SIGNS = { house: "mein Haus", fire: "Lagerfeuer", well: "Brunnen", work: "Werkstatt", bed: "Schlafplatz", chest: "Vorräte", trap: "Fischreuse", plant: "gepflanzt" };
  var OWN_TIPS = {
    house: "Hier wohnst du. Drinnen bist du vor Wetter und Nacht sicher.",
    fire: "Dein Lagerfeuer zum Kochen, Braten und Wärmen.",
    well: "Dein Brunnen. Hier füllst du dein Trinkgefäß.",
    work: "Eine deiner Werkstätten. Hier stellst du Sachen her.",
    bed: "Dein Schlafplatz. Hier ruhst du dich aus und schläfst.",
    chest: "Deine Vorräte, sicher verstaut.",
    trap: "Deine Fischreuse. Schau nach, ob etwas hineingegangen ist.",
    plant: "Hier hast du etwas gepflanzt. Es braucht Zeit zum Wachsen.",
    pond: "Eine Grube mit Wasser, die du gegraben hast."
  };
  /** Tooltip for something the player built or dug. */
  function ownTip(symbol, text) {
    return { title: text || OWN_SIGNS[symbol] || "Mein Zeichen", text: OWN_TIPS[symbol] || "" };
  }

  function create(game) {
    var {
      clamp, D, LAKES, RIVERS, SPAWN, treeRegistry, groundH, riverCourses, softGround, SIGHTS, S, workshops, parts,
      closeOtherDialogs, dialogsChanged, toast, gameSettings
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* Island map rendered from real height data with relief, cliffs, rivers
       and volcano. Rendered well above the largest display size so the
       expanded map stays crisp on high-density screens instead of being
       an upscaled thumbnail; overlays are drawn per frame at the canvas
       backing-store resolution. */
    /* ================= Island map =================
       Drawn by paper-map.js as ink on paper. The small one shows the surroundings
       of the player, the large one (M) the whole island, with mouse wheel, two
       fingers or the buttons also closer. Each has a painted sheet that is made
       anew in the background; player and waypoint are drawn on top every time. */
    var MAP_RANGE = D(2320);
    var paperMap = new InselAdventure.PaperMap((function () {
      var ground = {};
      return {
        range: MAP_RANGE, height: groundH, trees: treeRegistry, lakes: LAKES, rivers: RIVERS,
        soft: function (x, z) { softGround.at(x, z, ground); return Math.max(ground.mire || 0, ground.bog || 0); }
      };
    })());
    var smallSheet = new InselAdventure.MapSheet(paperMap), largeSheet = new InselAdventure.MapSheet(paperMap);
    var mapView = null, mapFit = null, mapSettled = 0;   // section on the large map, the whole island, when to repaint
    var lastView = null, lastPointerType = "mouse";      // view last drawn (for tooltips), how the last press came
    var swallowMapClick = function () { return false; };
    var SMALL_MAP_SCALE = 0.27, MAP_ZOOM = 6;            // pixels per metre; how much closer it goes

    /** Everything the player knows: found places and what they built.
        Every mark carries its tooltip; only the still-undiscovered volcano
        is drawn without one, so the slip never gives a place away. The
        debug mode lifts that curtain for testing: every findable place
        and ruin stands on the map, the still-undiscovered ones written
        in red, and their tooltip says so and gives the coordinates. */
    function mapMarks() {
      var marks = [], debug = debugOn();
      function own(list, symbol, text) { list.forEach(function (o) { marks.push({ x: o.x, z: o.z, symbol: symbol, own: true, red: !!text, text: text || "", tip: ownTip(symbol, text) }); }); }
      marks.push({ x: SPAWN.x + 34, z: SPAWN.z + 20, symbol: null, text: "Startstrand", tip: { title: "Startstrand", text: "Hier bist du an Land gekommen." } });
      SIGHTS.forEach(function (lm) {
        var sign = sightSign(lm.name);
        if (!lm.found && !debug && sign !== "volcano") return;
        var tip = null;
        if (lm.found) tip = sightTip(lm.name);
        else if (debug) {
          tip = sightTip(lm.name);
          tip.text += " Noch nicht entdeckt · " + InselAdventure.MapRules.placeText(lm) + ".";
        }
        marks.push({ x: lm.x, z: lm.z, symbol: sign, red: !lm.found && debug,
          text: lm.found || debug ? sightTitle(lm.name) : "", tip: tip });
      });
      own(game.huts.filter(function (h) { return h.kind === "house"; }).concat(parts.houses()), "house", "mein Haus");
      own(game.huts.filter(function (h) { return h.kind !== "house"; }), "house", "meine Hütte");
      own(game.campfires, "fire"); own(game.wells, "well");
      workshops.each(function (f) { own([f], "work"); });
      own(game.mats.concat(game.beds), "bed"); own(game.cabinets, "chest"); own(game.fishTraps, "trap");
      own(game.holes.filter(function (h) { return h.plantedAt != null; }), "plant");
      own(game.holes.filter(function (h) { return h.plantedAt == null && h.water != null; }), "pond");
      return marks;
    }
    /** Rivers the player led away: dry game.beds first, then the new courses. */
    function mapRivers() {
      var list = [];
      if (riverCourses.changed) [true, false].forEach(function (dry) {
        riverCourses.pieces.forEach(function (p) {
          if (dry ? !p.goal : !p.stream) return;
          list.push({ dry: dry, width: 1, path: p.stations.filter(function (_, i) { return i <= p.limit; }) });
        });
      });
      return list;
    }
    function mapExpanded() { return $("minimap").classList.contains("expanded"); }
    /* The test helpers on the map - jumping to the cross or to typed
       numbers, and the coordinates at the mouse - live in the debug
       mode from the settings and stay hidden without it. */
    function debugOn() { return !!(gameSettings && gameSettings.debug); }
    function hideMapCoords() { var el = $("mapCoords"); if (el) el.hidden = true; }
    /** Size the canvas backing store to its CSS size x devicePixelRatio. */
    function fitMapCanvas() {
      var cv = $("mapCanvas"), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var w = Math.max(40, cv.clientWidth), h = Math.max(40, cv.clientHeight);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      return { cv: cv, w: w, h: h, dpr: dpr };
    }
    /** Where the whole island lies between title, legend and compass. */
    function wholeIsland(w, h) {
      var wide = w > 820 && w > h * 1.35;
      return InselAdventure.MapView.fit(w, h, paperMap.bounds, wide ? [w * 0.27, 14, w * 0.13, 14] : w > h ? [w * 0.24, 22, w * 0.16, 22] : [22, 84, 22, 84]);
    }
    function drawMinimap() {
      var size = fitMapCanvas(), cx = size.cv.getContext("2d"), expanded = mapExpanded(), marks = mapMarks(), rivers = mapRivers(), view, sheet, style;
      if (expanded) {
        var fit = wholeIsland(size.w, size.h);
        if (!fit.same(mapFit)) { mapFit = fit; mapView = fit; }
        view = mapView; sheet = largeSheet;
        style = { size: size.w > 820 ? 1.12 : 0.9, letters: size.w > 820 ? 21 : 18, rivers: rivers };
      } else {
        sheet = smallSheet;
        view = new InselAdventure.MapView(size.w, size.h, S.px, S.pz, SMALL_MAP_SCALE * Math.min(1, size.w / 190));
        style = { size: 1, letters: 17, rivers: rivers };
        marks.forEach(function (m) { m.text = ""; });
      }
      lastView = view;
      var key = marks.map(function (m) { return m.symbol + Math.round(m.x) + "," + Math.round(m.z) + m.text; }).join() + rivers.map(function (r) { return r.dry + "" + r.path.length; }).join();
      /* A sheet wider than the section, so that walking and moving it need no new one at once. */
      var on = sheet.job ? sheet.job.view : sheet.view, whole = view === mapFit, much = whole ? 1 : expanded ? 1.5 : 2;
      var w = Math.round(size.w * much), h = Math.round(size.h * much), spare = (much - 1) / 2 * 0.8;
      var stays = on && on.w === w && on.h === h && on.s === view.s && Math.abs(on.x - view.x) * view.s < size.w * spare && Math.abs(on.z - view.z) * view.s < size.h * spare;
      if (stays || !expanded || performance.now() >= mapSettled) {
        sheet.want(stays && !whole ? on : whole ? view : new InselAdventure.MapView(w, h, view.x, view.z, view.s), marks, style, size.dpr, key);
      }
      if (sheet.job || expanded && performance.now() < mapSettled) paintMaps();
      cx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      cx.clearRect(0, 0, size.w, size.h);
      sheet.draw(cx, view);
      if (S.waypoint) InselAdventure.PaperMap.cross(cx, view.px(S.waypoint.x), view.py(S.waypoint.z));
      InselAdventure.PaperMap.arrow(cx, view.px(S.px), view.py(S.pz), S.face, expanded ? 1 : 0.85);
      if (expanded) drawMapScale(cx, view);
    }
    /** The bar with its metres, bottom left. */
    function drawMapScale(cx, view) {
      var metres = [1000, 500, 200, 100, 50].find(function (m) { return m * view.s < 190; }) || 50, long = metres * view.s, x = view.w > 820 ? 34 : 16, y = view.h - 44;
      cx.strokeStyle = cx.fillStyle = "#2a1b0f"; cx.lineCap = "butt"; cx.lineWidth = 2;
      cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + long, y); cx.moveTo(x, y - 7); cx.lineTo(x, y + 7); cx.moveTo(x + long, y - 7); cx.lineTo(x + long, y + 7); cx.stroke();
      cx.fillRect(x, y - 3, long / 2, 6);
      cx.font = '14px "Special Elite", monospace'; cx.textAlign = "center"; cx.textBaseline = "top";
      cx.fillText("0", x + 4, y + 12); cx.fillText(metres + " m", x + long, y + 12);
    }
    /** Goes on painting the sheets between the pictures of the game. */
    var mapsPainting = false;
    function paintMaps() {
      if (mapsPainting) return;
      mapsPainting = true;
      requestAnimationFrame(function () {
        mapsPainting = false;
        var waiting = mapExpanded() && performance.now() < mapSettled, sheet = mapExpanded() ? largeSheet : smallSheet;
        if (sheet.step(mapExpanded() ? 24 : 7) || !waiting && !sheet.job) drawMinimap();
        else if (sheet.job || waiting) paintMaps();
      });
    }
    /** A canvas writes with a font only once it is there. */
    if (document.fonts && document.fonts.load) Promise.all(['20px "La Belle Aurore"', '14px "Special Elite"'].map(function (f) { return document.fonts.load(f); })).then(function () {
      smallSheet.key = largeSheet.key = "";
    }, function () {});
    function mapHint() {
      return S.waypoint ? "Klicken: Ziel versetzen · Zeichen antippen: was ist dort · Kreuz antippen: löschen · M: schließen" : "Klicken: Ziel setzen · Zeichen antippen: was ist dort · Mausrad oder zwei Finger: näher · M: schließen";
    }
    /** Legend and the note about the waypoint beside the island. */
    function refreshMapNotes() {
      var used = {}, legend = $("mapLegend");
      mapMarks().forEach(function (m) { if (OWN_SIGNS[m.symbol]) used[m.symbol] = true; });
      legend.innerHTML = "";
      Object.keys(OWN_SIGNS).forEach(function (symbol) {
        if (!used[symbol]) return;
        var row = document.createElement("li"), cv = document.createElement("canvas"), cx = cv.getContext("2d");
        cv.width = cv.height = 60; cx.scale(2, 2);
        InselAdventure.PaperMap.symbol(cx, symbol, 15, 16, 1.2);
        row.appendChild(cv); row.appendChild(document.createTextNode(OWN_SIGNS[symbol]));
        legend.appendChild(row);
      });
      $("mapSigns").hidden = !legend.children.length;
      $("mapGoal").textContent = S.waypoint ? "Rotes Kreuz: mein Ziel, noch " + Math.round(InselAdventure.MapRules.distance({ x: S.px, z: S.pz }, S.waypoint)) + " Meter" : "";
      $("mapLabel").textContent = mapHint();
      $("btnWaypointClear").hidden = !S.waypoint;
      $("btnWaypointGo").hidden = !S.waypoint || !debugOn();
      $("mapJump").hidden = !debugOn();
      if (!debugOn()) hideMapCoords();
      $("mapPlace").placeholder = InselAdventure.MapRules.placeText({ x: S.px, z: S.pz });
    }
    function toggleMap(force) {
      InselAdventure.Tips.hide();
      var el = $("minimap");
      var open = force != null ? force : !el.classList.contains("expanded");
      if (open) closeOtherDialogs("map");
      el.classList.toggle("expanded", open);
      el.setAttribute("aria-label", open
        ? "Inselkarte: klicken setzt einen Wegpunkt, M oder ✕ schließt"
        : "Inselkarte vergrößern");
      if (open) { showMapSection(mapFit); refreshMapNotes(); } else { $("mapLabel").textContent = "M"; hideMapCoords(); }
      dialogsChanged();
      drawMinimap();
    }
    /** Shows this section of the large map; it is painted afresh once it rests. */
    function showMapSection(view) {
      mapView = view;
      if (view && view !== mapFit) {
        mapView = view.kept(paperMap.bounds);
        if (view.s <= mapFit.s * 1.02) mapView = mapFit;
      }
      $("minimap").classList.toggle("zoomed", !!mapFit && mapView !== mapFit);
    }
    function zoomMap(factor, x, y) {
      if (!mapExpanded() || !mapView) return;
      if (x == null) { x = mapView.w / 2; y = mapView.h / 2; }
      showMapSection(mapView.zoomed(factor, x, y, mapFit.s, mapFit.s * MAP_ZOOM));
      mapSettled = performance.now() + 160;
      drawMinimap();
    }
    /** Set, move or clear the waypoint; persists and refreshes HUD/map. */
    function setWaypoint(wp) {
      S.waypoint = InselAdventure.MapRules.normalizeWaypoint(wp, MAP_RANGE);
      if (mapExpanded()) refreshMapNotes();
      drawMinimap();
      updateWaypointHud();
      game.saving.saveGame("action");
    }
    /** The mark under a client point, in the view last drawn, or null. */
    function markAt(clientX, clientY) {
      if (!lastView) return null;
      var rect = $("mapCanvas").getBoundingClientRect(), x = clientX - rect.left, y = clientY - rect.top;
      var points = mapMarks().map(function (m) { m.px = lastView.px(m.x); m.py = lastView.py(m.z); return m; });
      return InselAdventure.Tips.pick(points, x, y, mapExpanded() ? 30 : 22);
    }
    /** Show the tooltip slip for the mark under the point; true if one was there. */
    function showMarkTip(clientX, clientY) {
      var mark = markAt(clientX, clientY);
      if (!mark) { InselAdventure.Tips.hide(); return false; }
      var away = Math.round(InselAdventure.MapRules.distance({ x: S.px, z: S.pz }, mark));
      InselAdventure.Tips.show(mark.tip.title, mark.tip.text + (away > 25 ? " (" + away + " m entfernt)" : ""), clientX, clientY);
      return true;
    }
    function mapClick(e) {
      if (swallowMapClick()) return;   // the release after a long-press tip
      if (S.mode !== "playing") return;
      if (!mapExpanded()) { toggleMap(true); return; }
      var rect = $("mapCanvas").getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
      /* A finger tapping a mark reads its slip instead of moving the goal. */
      if (lastPointerType !== "mouse" && showMarkTip(e.clientX, e.clientY)) return;
      InselAdventure.Tips.hide();
      /* Tapping the marker itself clears it instead of moving it. */
      if (S.waypoint && Math.hypot(mapView.px(S.waypoint.x) - x, mapView.py(S.waypoint.z) - y) < 22) {
        setWaypoint(null);
        toast("Wegpunkt gelöscht.");
        return;
      }
      setWaypoint(mapView.worldAt(x, y));
      var dist = Math.round(InselAdventure.MapRules.distance({ x: S.px, z: S.pz }, S.waypoint));
      toast("Wegpunkt gesetzt — " + dist + " m entfernt. Der Pfeil oben zeigt die Richtung.");
    }
    /* Moving and zooming the large map: drag, wheel or two fingers. A drag is no click. */
    var mapFingers = new Map(), mapDragged = false;
    $("mapCanvas").addEventListener("pointerdown", function (e) {
      if (!mapExpanded()) return;
      if (!mapFingers.size) mapDragged = false;
      mapFingers.set(e.pointerId, { x: e.clientX, y: e.clientY, way: 0 });
      this.setPointerCapture(e.pointerId);
    });
    $("mapCanvas").addEventListener("pointermove", function (e) {
      var finger = mapFingers.get(e.pointerId);
      if (!finger || !mapExpanded()) return;
      var dx = e.clientX - finger.x, dy = e.clientY - finger.y, other = null;
      mapFingers.forEach(function (f, id) { if (id !== e.pointerId) other = f; });
      finger.way += Math.hypot(dx, dy);
      if (finger.way < 6 && !mapDragged) return;
      mapDragged = true;
      if (other) {
        var rect = this.getBoundingClientRect(), was = Math.hypot(finger.x - other.x, finger.y - other.y) || 1, is = Math.hypot(e.clientX - other.x, e.clientY - other.y) || 1;
        zoomMap(is / was, (e.clientX + other.x) / 2 - rect.left, (e.clientY + other.y) / 2 - rect.top);
      } else if (mapView !== mapFit) { showMapSection(mapView.moved(dx, dy)); mapSettled = performance.now() + 60; drawMinimap(); }
      finger.x = e.clientX; finger.y = e.clientY;
    });
    ["pointerup", "pointercancel"].forEach(function (type) {
      $("mapCanvas").addEventListener(type, function (e) { mapFingers.delete(e.pointerId); });
    });
    $("mapCanvas").addEventListener("wheel", function (e) {
      if (!mapExpanded()) return;
      e.preventDefault();
      InselAdventure.Tips.hide();
      var rect = this.getBoundingClientRect();
      zoomMap(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), e.clientX - rect.left, e.clientY - rect.top);
    }, { passive: false });
    /* Tooltips on the marks: hover with the mouse, long-press with a finger
       (on the small map too, without opening it), tap on the large map. */
    $("mapCanvas").addEventListener("pointerdown", function (e) { lastPointerType = e.pointerType || "mouse"; });
    $("mapCanvas").addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" || e.buttons) return;
      if (S.mode === "playing") showMarkTip(e.clientX, e.clientY);
    });
    $("mapCanvas").addEventListener("pointerleave", function () { InselAdventure.Tips.hide(); hideMapCoords(); });
    /* In the debug mode the numbers of the place under the mouse ride
       along beside the pointer, in the same writing the "Ort" field
       takes, so a spot can be read off and typed back in. */
    $("mapCanvas").addEventListener("pointermove", function (e) {
      var el = $("mapCoords");
      if (!el || e.pointerType === "touch" || e.buttons || !debugOn() || !mapExpanded() || !mapView) { hideMapCoords(); return; }
      var rect = this.getBoundingClientRect(), box = $("minimap").getBoundingClientRect();
      var x = e.clientX - rect.left, y = e.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) { hideMapCoords(); return; }
      el.textContent = InselAdventure.MapRules.placeText(mapView.worldAt(x, y));
      el.hidden = false;
      var mx = e.clientX - box.left, my = e.clientY - box.top;
      el.style.left = mx + "px";
      el.style.top = my + "px";
      el.style.transform = "translate(" + (mx > box.width - 170 ? "calc(-100% - 14px)" : "14px") + ", " +
        (my > box.height - 70 ? "calc(-100% - 14px)" : "14px") + ")";
    });
    swallowMapClick = InselAdventure.Tips.longPress($("mapCanvas"), function (e) {
      if (S.mode === "playing") showMarkTip(e.clientX, e.clientY);
    });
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
      MAP_RANGE, mapExpanded, drawMinimap, toggleMap, zoomMap, setWaypoint, mapClick, refreshMapNotes, get mapDragged() { return mapDragged; }, set mapDragged(value) { mapDragged = value; }, putStyle, updateWaypointHud
    };
  }

  InselAdventure.Minimap = { create: create };
  InselAdventure.Minimap.sightTip = sightTip;
  InselAdventure.Minimap.ownTip = ownTip;
  InselAdventure.Minimap.sightSign = sightSign;
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Minimap;
})(typeof window !== "undefined" ? window : globalThis);
