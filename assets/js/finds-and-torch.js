/**
 * Insel Adventure - found relics with their cards, and the torch.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

  function create(THREE, game) {
    var {
      reducedMotion, mat, _up, pParts, ITEMS, places, S, initAudio, noiseBurst, sfx, closeOtherDialogs, dialogsChanged, recordDiscovery, toast,
      refreshHUD, bumpChip, isNight
    } = game;
    var $ = function (id) { return document.getElementById(id); };

    /* ================= Finds and torch ================= */
    function showFind(relic) {
      $("findKicker").textContent = relic.loot ? phrase("findsAndTorch.found") : phrase("findsAndTorch.findCountTotal", { count: places.log.count(), total: places.log.total() });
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
      if (relic.id === InselAdventure.RelicLog.FALL) {
        sfx.denied();
        toast(S.tools.pickaxe ? phrase("findsAndTorch.tunnelHasCollapsedTake")
          : phrase("findsAndTorch.tunnelHasCollapsedPickaxe"));
        return;
      }
      if (find.fire) { lightFire(find); return; }
      if (find.gate) {
        var discs = places.log.discs(), all = InselAdventure.RelicLog.DISCS;
        if (discs < all) { sfx.denied(); toast(phrase("findsAndTorch.threeRoundHollowsEach", { discs, all })); return; }
        places.log.add(relic.id);
        sfx.fanfare(); noiseBurst(3.2, 180, 0.35);
        toast(phrase("findsAndTorch.discsClickIntoPlace"));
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
          toast(phrase("findsAndTorch.titleFoundList", { title: relic.title, list: got.join(", ") }));
        } else {
          if (relic.tool) { S.tools[relic.tool] = true; game.equipTool(relic.tool, false); }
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
    /** The three bowls in the temple of fire and the gate they open. */
    function lightFire(find) {
      if (find.fire === "gate") {
        sfx.denied();
        toast(phrase("findsAndTorch.sunMadeFlamesThree"));
        return;
      }
      if (!(S.torch > 0)) { sfx.denied(); toast(phrase("findsAndTorch.stillSomeOldCoal")); return; }
      var result = places.lightBowl(find.fire);
      noiseBurst(0.7, 900, 0.22);
      if (result === "wrong") {
        sfx.denied();
        toast((places.log.has("beasts") ? phrase("findsAndTorch.coldDraftAllFires") : phrase("findsAndTorch.coldDraftAllFiresGo")));
      } else if (result === "open") {
        sfx.fanfare(); noiseBurst(4.5, 140, 0.4);
        toast(phrase("findsAndTorch.allThreeFiresBurning"));
        game.saving.saveGame("action");
      } else {
        sfx.pickup();
        toast(phrase("findsAndTorch.fireBlazesUpBurns"));
      }
    }
    function refreshFinds() {
      var log = places.log, list = $("findsList");
      $("findsTitle").textContent = phrase("findsAndTorch.findsCountTotal", { count: log.count(), total: log.total() });
      list.innerHTML = log.count() ? "" : phrase("findsAndTorch.nothingFoundYetOld");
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
    /* The carbide lamp from the great mine takes the place of all torches. */
    var lampModel = (function () {
      var g = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: 0x7a5a28, roughness: 0.42, metalness: 0.75 }), dark = mat(0x3a2c20, 1, true);
      function part(geometry, material, x, y, z, turn) { var m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); if (turn) m.rotation.x = turn; g.add(m); return m; }
      part(new THREE.CylinderGeometry(0.044, 0.046, 0.075, 16), brass, 0, -0.10, 0);
      part(new THREE.CylinderGeometry(0.030, 0.042, 0.045, 16), brass, 0, -0.04, 0);
      part(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), brass, 0, -0.005, 0);
      part(new THREE.CylinderGeometry(0.062, 0.030, 0.030, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a7a58, roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide }), 0, -0.05, 0.062, Math.PI / 2);
      g.userData.light = part(new THREE.SphereGeometry(0.017, 10, 7), new THREE.MeshBasicMaterial({ color: 0xfff0c4 }), 0, -0.05, 0.066);
      part(new THREE.TorusGeometry(0.052, 0.0035, 6, 18, Math.PI), dark, 0, -0.02, 0);
      g.position.set(-0.022, -0.128, 0);
      g.visible = false;
      pParts.handL.add(g);
      return g;
    })();
    function lampOwned() { return places.log.has("carbide"); }
    function setTorch(on) {
      var lamp = on && lampOwned();
      S.torch = on ? TORCH_SECONDS : 0;
      if (on) torchModel.userData.flame.reset();
      lampModel.visible = !!lamp;
      torchModel.visible = !!on && !lamp;
      pParts.leftOpenMesh.visible = !on;
      pParts.leftFistMesh.visible = !!on;
    }
    function toggleTorch() {
      if (S.mode !== "playing" || S.sleeping) return;
      if (S.torch > 0) { setTorch(false); return; }
      if (S.swimming) { toast(lampOwned() ? phrase("findsAndTorch.lampGoesOutWater") : phrase("findsAndTorch.noTorchBurnsWater")); return; }
      if (lampOwned()) { setTorch(true); noiseBurst(0.22, 2600, 0.08); refreshHUD(); return; }
      if (!((S.inv.torch || 0) > 0)) {
        sfx.denied();
        toast(phrase("findsAndTorch.haveNoTorchMake"));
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
    function holdTorchUpright(torchModel) {
      torchModel.parent.updateWorldMatrix(true, false);
      torchModel.parent.getWorldQuaternion(torchHand).invert();
      torchModel.quaternion.copy(torchHand).multiply(torchBody.setFromAxisAngle(_up, S.face)).multiply(TORCH_LEAN);
    }
    function updateTorch(dt, tNow) {
      var out = InselAdventure.Atmosphere.torch;
      if (S.torch > 0) {
        if (!lampModel.visible) S.torch -= dt;
        if (S.swimming || S.torch <= 0) {
          setTorch(false);
          toast(S.swimming ? (lampOwned() ? phrase("findsAndTorch.lampWentOutWater") : phrase("findsAndTorch.torchWentOutWater")) : phrase("findsAndTorch.torchHasBurnedDown"));
        }
      }
      if (S.torch > 0 && lampModel.visible) {
        /* A steady white flame before a mirror: throws its light ahead. */
        holdTorchUpright(lampModel);
        lampModel.userData.light.getWorldPosition(torchAt);
        out[0] = torchAt.x + Math.sin(S.face) * 0.5; out[1] = torchAt.y + 0.35; out[2] = torchAt.z + Math.cos(S.face) * 0.5;
        out[3] = 4.8 * (1 + (reducedMotion ? 0 : 0.015 * Math.sin(tNow * 31)));
      } else if (S.torch > 0) {
        holdTorchUpright(torchModel);
        /* Under the ground there is no wind; the last seconds burn low. */
        var flame = torchModel.userData.flame, day = places.daylight(), wind = 0.13 * game.sky.weatherNow.wind * Math.min(1, day * 2), power = Math.min(1, S.torch / 20 + 0.35);
        var flicker = flame.update(dt, { power: power, night: isNight() ? 1 : 1 - day, windX: game.sky.windDir.x * wind, windZ: game.sky.windDir.z * wind });
        flame.mesh.getWorldPosition(torchAt);
        out[0] = torchAt.x; out[1] = torchAt.y + 0.2; out[2] = torchAt.z; out[3] = 3.4 * flicker * power;
      } else out[3] = 0;
      var dark = places.daylight() < 0.16;
      if (dark && !darkHint && !(S.torch > 0)) toast(lampOwned() ? phrase("findsAndTorch.pitchDarkPressLight") : (S.inv.torch || 0) > 0
        ? phrase("findsAndTorch.pitchDarkPressLightOne", { torch: S.inv.torch })
        : phrase("findsAndTorch.pitchDarkHaveNo"));
      darkHint = dark;
    }

    return {
      closeFind, findOpen, takeFind, refreshFinds, TORCH_SECONDS, lampOwned, setTorch, toggleTorch, updateTorch
    };
  }

  InselAdventure.FindsAndTorch = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.FindsAndTorch;
})(typeof window !== "undefined" ? window : globalThis);
