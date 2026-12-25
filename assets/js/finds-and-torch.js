/**
 * Insel Adventure - found relics with their cards, and the torch.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      reducedMotion, mat, _up, pParts, ITEMS, places, S, initAudio, noiseBurst, sfx, closeOtherDialogs, dialogsChanged, recordDiscovery, toast,
      refreshHUD, bumpChip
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
      var cv = document.createElement("canvas"); cv.width = 64; cv.height = 128;
      var c = cv.getContext("2d");
      for (var i = 0; i < 40; i++) {
        var f = i / 40, grad = c.createRadialGradient(32, 96 - f * 78, 0, 32, 96 - f * 78, 26 * (1 - f) + 3);
        grad.addColorStop(0, "rgba(255," + Math.round(235 - f * 130) + "," + Math.round(150 - f * 130) + ",.22)"); grad.addColorStop(1, "rgba(255,90,10,0)");
        c.fillStyle = grad; c.fillRect(0, 0, 64, 128);
      }
      var flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      flame.position.y = 0.56; flame.scale.set(0.24, 0.44, 1);
      g.add(stick, head, flame);
      g.position.set(-0.022, -0.108, 0);   // in the fist
      g.visible = false;
      g.userData.flame = flame;
      pParts.handL.add(g);
      return g;
    })();
    function setTorch(on) {
      S.torch = on ? TORCH_SECONDS : 0;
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
        var flicker = reducedMotion ? 1 : 0.90 + 0.07 * Math.sin(tNow * 11.3) + 0.05 * Math.sin(tNow * 23.7 + 1);
        holdTorchUpright();
        torchModel.userData.flame.getWorldPosition(torchAt);
        torchModel.userData.flame.scale.set(0.24 * flicker, 0.44 * (2 - flicker), 1);
        out[0] = torchAt.x; out[1] = torchAt.y + 0.1; out[2] = torchAt.z; out[3] = 3.4 * flicker * Math.min(1, S.torch / 20 + 0.35);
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
