/**
 * Insel Adventure - found relics with their cards, and the torch.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      reducedMotion, mat, _up, pParts, ITEMS, places, S, initAudio, noiseBurst, sfx, closeOtherDialogs, dialogsChanged, recordDiscovery, toast,
      refreshHUD, bumpChip, isNight
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Finds and torch ================= */
    function showFind(relic) {
      $("findKicker").textContent = relic.loot ? "Gefunden" : "Fundstück " + places.log.count() + "/" + places.log.total();
      $("findName").textContent = relic.title;
      $("findText").textContent = relic.text;
      closeOtherDialogs("find");
      $("findOverlay").classList.add("open");
      dialogsChanged();
      Object.keys(game.input.keys).forEach(function (k) { game.input.keys[k] = false; });
    }
    function closeFind() { $("findOverlay").classList.remove("open"); dialogsChanged(); }
    function findOpen() { return $("findOverlay").classList.contains("open"); }
    function takeFind(find) {
      var relic = find.relic;
      if (places.log.has(relic.id)) return;
      if (find.gate) {
        var discs = places.log.discs(), all = InselAdventure.RelicLog.DISCS;
        if (discs < all) { sfx.denied(); toast("Drei runde Vertiefungen, so groß wie Teller. Du hast " + discs + " von " + all + " Sonnenscheiben."); return; }
        places.log.add(relic.id);
        sfx.fanfare(); noiseBurst(3.2, 180, 0.35);
        toast("Die Scheiben rasten ein. Das Tor versinkt knirschend im Boden!");
        game.saving.saveGame("action");
        return;
      }
      function done() {
        places.take(find);
        recordDiscovery("find", relic.id, relic.title);
        if (relic.loot) {
          var got = Object.keys(relic.loot).map(function (type) {
            S.inv[type] = (S.inv[type] || 0) + relic.loot[type];
            bumpChip(type);
            return relic.loot[type] + " " + ITEMS[type].label;
          });
          sfx.pickup();
          toast(relic.title + ": " + got.join(", ") + " gefunden.");
        } else {
          sfx.fanfare();
          showFind(relic);
        }
        refreshHUD();
        game.saving.saveGame("action");
      }
      /* Swimming hands need no bending down. */
      if (relic.stays || S.swimming) done();
      else game.work.beginAction("pick", { x: find.x, z: find.z, r: 0, height: find.y - S.py + 0.05 }, done);
    }
    function refreshFinds() {
      var log = places.log, list = $("findsList");
      $("findsTitle").textContent = "Fundstücke " + log.count() + "/" + log.total();
      list.innerHTML = log.count() ? "" : "Noch nichts gefunden. Alte Dinge liegen in Höhlen, Ruinen und verlassenen Orten.";
      InselAdventure.RelicLog.FINDS.forEach(function (relic) {
        if (!log.has(relic.id)) return;
        var b = document.createElement("button");
        b.type = "button"; b.className = "findItem"; b.textContent = relic.title;
        b.addEventListener("click", function () { showFind(relic); });
        list.appendChild(b);
      });
    }
    $("btnFindClose").addEventListener("click", closeFind);

    /* A crafted torch in the left hand burns for five minutes. */
    var TORCH_SECONDS = 300, torchModel = (function () {
      var g = new THREE.Group();
      var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.52, 7), mat(0x5a3d26, 1, true));
      var head = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.024, 0.13, 9), mat(0x1e1712, 1, true));
      stick.position.y = 0.12; head.position.y = 0.40;
      /* The burning top of the wrapped head. */
      var ember = new THREE.Mesh(new THREE.SphereGeometry(0.031, 9, 5, 0, 6.2832, 0, 1.5708), new THREE.MeshBasicMaterial({ color: 0xff8a2c }));
      ember.position.y = 0.462; ember.scale.y = 0.55;
      var flame = InselAdventure.TorchFlame.create(THREE, { reducedMotion: reducedMotion });
      flame.mesh.position.y = 0.455;
      g.add(stick, head, ember, flame.mesh);
      g.position.set(-0.022, -0.108, 0);   // in the fist
      g.visible = false;
      g.userData.flame = flame;
      pParts.handL.add(g);
      return g;
    })();
    function setTorch(on) {
      S.torch = on ? TORCH_SECONDS : 0;
      if (on) torchModel.userData.flame.reset();
      torchModel.visible = pParts.leftFistMesh.visible = !!on;
      pParts.leftOpenMesh.visible = !on;
    }
    function toggleTorch() {
      if (S.mode !== "playing" || S.sleeping) return;
      if (S.torch > 0) { setTorch(false); return; }
      if (S.swimming) { toast("Im Wasser brennt keine Fackel."); return; }
      if (!((S.inv.torch || 0) > 0)) {
        sfx.denied();
        toast("Du hast keine Fackel dabei. Stelle Fackeln aus 1 Birkenkleber und 1 Holz her (Taste B, Versorgung) — das ergibt 2 Stück.");
        return;
      }
      S.inv.torch -= 1;
      setTorch(true);
      noiseBurst(0.35, 1400, 0.10);
      refreshHUD();
    }
    $("btnTorch").addEventListener("click", function () { initAudio(); toggleTorch(); });
    var torchAt = new THREE.Vector3(), darkHint = false;
    var TORCH_LEAN = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.10, 0, -0.14)), torchHand = new THREE.Quaternion(), torchBody = new THREE.Quaternion();
    /** Whatever the arm does, the torch points up, leaning a little away from the face. */
    function holdTorchUpright() {
      torchModel.parent.updateWorldMatrix(true, false);
      torchModel.parent.getWorldQuaternion(torchHand).invert();
      torchModel.quaternion.copy(torchHand).multiply(torchBody.setFromAxisAngle(_up, S.face)).multiply(TORCH_LEAN);
    }
    function updateTorch(dt, tNow) {
      var out = InselAdventure.Atmosphere.torch;
      if (S.torch > 0) {
        S.torch -= dt;
        if (S.swimming || S.torch <= 0) {
          setTorch(false);
          toast(S.swimming ? "Deine Fackel ist im Wasser erloschen." : "Deine Fackel ist abgebrannt.");
        }
      }
      if (S.torch > 0) {
        holdTorchUpright();
        /* Under the ground there is no wind; the last seconds burn low. */
        var flame = torchModel.userData.flame, day = places.daylight(), wind = 0.13 * game.sky.weatherNow.wind * Math.min(1, day * 2), power = Math.min(1, S.torch / 20 + 0.35);
        var flicker = flame.update(dt, { power: power, night: isNight() ? 1 : 1 - day, windX: game.sky.windDir.x * wind, windZ: game.sky.windDir.z * wind });
        flame.mesh.getWorldPosition(torchAt);
        out[0] = torchAt.x; out[1] = torchAt.y + 0.2; out[2] = torchAt.z; out[3] = 3.4 * flicker * power;
      } else out[3] = 0;
      var dark = places.daylight() < 0.16;
      if (dark && !darkHint && !(S.torch > 0)) toast((S.inv.torch || 0) > 0
        ? "Hier ist es stockdunkel. Mit T zündest du eine deiner Fackeln an (" + S.inv.torch + " dabei)."
        : "Hier ist es stockdunkel und du hast keine Fackel dabei. Fackeln machst du aus 1 Birkenkleber und 1 Holz (Taste B, Versorgung).");
      darkHint = dark;
    }

    return {
      closeFind, findOpen, takeFind, refreshFinds, TORCH_SECONDS, setTorch, toggleTorch, updateTorch
    };
  }

  InselAdventure.FindsAndTorch = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.FindsAndTorch;
})(typeof window !== "undefined" ? window : globalThis);
