/**
 * Insel Adventure - pickable mushrooms and flowers.
 *
 * Deterministic cell streaming like the sea-life finds: mushrooms
 * (Steinpilz, Pfifferling, Parasol, Taeubling and the poisonous
 * Fliegenpilz) grow only in dense forest - high forest mask, moist
 * shaded floor, never meadow, beach or clearing - and flower clumps
 * (Gaensebluemchen, Mohn, Kornblume, Hahnenfuss, Lavendel, Klee)
 * grow where the decorative meadow flowers grow. Each clump is one
 * pickable instance; picked clumps disappear and regrow after a few
 * game hours, persisted through serializeCollected(). Decorative
 * grass and the remaining meadow flowers stay unpickable scenery,
 * and butterflies keep their meadow habitats either way.
 */
(function (global) {
  "use strict";
  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  var MUSHROOMS = [
    { type: "porcini", model: "porcini", weight: 0.24 },
    { type: "chanterelle", model: "chanterelle", weight: 0.26 },
    { type: "russula", model: "russula", weight: 0.22 },
    { type: "parasol", model: "parasol", weight: 0.15 },
    { type: "flyAgaric", model: "fly-agaric", weight: 0.13 }
  ];
  var FLOWERS = [
    { type: "daisy", model: "daisy-picked", weight: 0.24 },
    { type: "buttercup", model: "buttercup-picked", weight: 0.22 },
    { type: "poppy", model: "poppy-picked", weight: 0.16 },
    { type: "cornflower", model: "cornflower-picked", weight: 0.16 },
    { type: "lavender", model: "lavender-picked", weight: 0.11 },
    { type: "clover", model: "clover-picked", weight: 0.11 }
  ];

  function create(THREE, opts) {
    var scene = opts.scene;
    var groundH = opts.groundH;
    var forestMaskAt = opts.forestMaskAt;
    var flowerHabitatAt = opts.flowerHabitatAt;
    var moisture = opts.moisture;
    var slopeAt = opts.slopeAt;
    var inLake = opts.inLake;
    var riverInfo = opts.riverInfo;
    var coastDist = opts.coastDist;
    var maxMushroomH = opts.maxMushroomH || 95;
    var rules = InselAdventure.ForageRules;

    var root = new THREE.Group();
    scene.add(root);
    var nowHours = 0;
    var collected = {};      // find id -> regrow time (abs. game hours)
    var CELL = 30;
    var cellCache = {};
    var activeFinds = [];
    var findsDirty = true;
    var lastCellKey = "";

    /* One InstancedMesh per variety, shapes from assets/models/plants. */
    var material = new THREE.MeshLambertMaterial({
      vertexColors: true, side: THREE.DoubleSide
    });
    var meshes = {};
    MUSHROOMS.concat(FLOWERS).forEach(function (entry) {
      var mesh = new THREE.InstancedMesh(
        opts.models.shape("plants/" + entry.model),
        material, 90);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.receiveShadow = true;
      mesh.count = 0;
      root.add(mesh);
      meshes[entry.type] = mesh;
    });

    function pickWeighted(list, roll) {
      var acc = 0;
      for (var i = 0; i < list.length; i++) {
        acc += list[i].weight;
        if (roll <= acc) return list[i].type;
      }
      return list[list.length - 1].type;
    }
    function mushroomSpot(x, z) {
      var h = groundH(x, z);
      if (h < 2.8 || h > maxMushroomH) return false;
      if (inLake(x, z) || coastDist(x, z) > 0.975) return false;
      var ri = riverInfo(x, z);
      if (ri && !ri.dry && ri.dist < 6) return false;
      return rules.isMushroomHabitat(
        forestMaskAt(x, z), moisture(x, z), slopeAt(x, z));
    }
    function flowerSpot(x, z) {
      return flowerHabitatAt(x, z) >= 0.45;
    }
    function generateCell(cx, cz) {
      var key = cx + "," + cz;
      if (cellCache[key]) return cellCache[key];
      var items = [];
      var seed = (cx * 2246822519) ^ (cz * 3266489917) ^ 0x2f6e;
      var lrnd = InselAdventure.SeededRandom.source(seed);
      var mushrooms = 0, flowers = 0;
      for (var i = 0; i < 30 && (mushrooms < 5 || flowers < 6); i++) {
        var x = cx * CELL + lrnd() * CELL;
        var z = cz * CELL + lrnd() * CELL;
        if (mushrooms < 5 && mushroomSpot(x, z) && lrnd() < 0.72) {
          items.push({
            id: "m" + cx + "," + cz + "," + i,
            type: pickWeighted(MUSHROOMS, lrnd()),
            kind: "mushroom",
            x: x, z: z, y: groundH(x, z),
            rot: lrnd() * Math.PI * 2,
            size: 0.75 + lrnd() * 0.55,
            forest: forestMaskAt(x, z)
          });
          mushrooms++;
        } else if (flowers < 6 && flowerSpot(x, z) && lrnd() < 0.66) {
          items.push({
            id: "f" + cx + "," + cz + "," + i,
            type: pickWeighted(FLOWERS, lrnd()),
            kind: "flower",
            x: x, z: z, y: groundH(x, z),
            rot: lrnd() * Math.PI * 2,
            size: 0.95 + lrnd() * 0.4,
            forest: forestMaskAt(x, z)
          });
          flowers++;
        }
      }
      cellCache[key] = items;
      return items;
    }

    var _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
    var _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
    function refreshFinds(px, pz) {
      var cellX = Math.floor(px / CELL), cellZ = Math.floor(pz / CELL);
      var key = cellX + "," + cellZ;
      if (!findsDirty && key === lastCellKey) return;
      lastCellKey = key;
      findsDirty = false;
      activeFinds = [];
      for (var gx = cellX - 2; gx <= cellX + 2; gx++) {
        for (var gz = cellZ - 2; gz <= cellZ + 2; gz++) {
          generateCell(gx, gz).forEach(function (item) {
            if (!opts.builtOver || !opts.builtOver(item.x, item.z)) activeFinds.push(item);
          });
        }
      }
      var counts = {};
      activeFinds.forEach(function (item) {
        item.available = !(collected[item.id] > nowHours);
        if (!item.available) return;
        var slot = counts[item.type] || 0;
        counts[item.type] = slot + 1;
        var mesh = meshes[item.type];
        if (slot >= 90) return;
        _e.set(0, item.rot, 0);
        _q.setFromEuler(_e);
        _v.set(item.x, item.y - 0.02, item.z);
        _s.setScalar(item.size);
        _m.compose(_v, _q, _s);
        mesh.setMatrixAt(slot, _m);
      });
      Object.keys(meshes).forEach(function (type) {
        meshes[type].count = Math.min(counts[type] || 0, 90);
        meshes[type].instanceMatrix.needsUpdate = true;
        meshes[type].computeBoundingSphere();
      });
    }

    function update(dt, t, player) {
      var anyExpired = false;
      Object.keys(collected).forEach(function (id) {
        if (collected[id] <= nowHours) {
          delete collected[id];
          anyExpired = true;
        }
      });
      if (anyExpired) findsDirty = true;
      refreshFinds(player.x, player.z);
    }
    function nearestPickup(px, pz, rangeM) {
      var best = null, bestD = rangeM;
      activeFinds.forEach(function (item) {
        if (!item.available) return;
        var d = Math.hypot(item.x - px, item.z - pz);
        if (d >= bestD) return;
        bestD = d;
        best = {
          type: item.type, kind: item.kind, item: item,
          x: item.x, y: item.y, z: item.z, dist: d
        };
      });
      return best;
    }
    function collect(pickup, absHours) {
      if (!pickup || !pickup.item) return null;
      var respawn = pickup.kind === "mushroom"
        ? rules.RESPAWN_HOURS.mushroom : rules.RESPAWN_HOURS.flower;
      collected[pickup.item.id] = absHours + respawn;
      pickup.item.available = false;
      findsDirty = true;
      refreshFinds(pickup.x, pickup.z);
      return pickup.type;
    }
    function serializeCollected() {
      return Object.keys(collected)
        .filter(function (id) { return collected[id] > nowHours; })
        .slice(0, 500)
        .map(function (id) {
          return [id, Math.round(collected[id] * 10) / 10];
        });
    }
    function restoreCollected(list, absHours) {
      collected = {};
      nowHours = absHours || 0;
      if (Array.isArray(list)) {
        list.slice(0, 500).forEach(function (entry) {
          if (Array.isArray(entry) && typeof entry[0] === "string" &&
              isFinite(entry[1]) && entry[1] > nowHours) {
            collected[entry[0]] = Math.min(entry[1], nowHours + 72);
          }
        });
      }
      findsDirty = true;
    }
    function reset() {
      collected = {};
      findsDirty = true;
    }
    function counts() {
      var mushrooms = 0, flowers = 0, dense = 0;
      activeFinds.forEach(function (item) {
        if (!item.available) return;
        if (item.kind === "mushroom") {
          mushrooms++;
          if (item.forest >= rules.DENSE_FOREST) dense++;
        } else flowers++;
      });
      return {
        mushrooms: mushrooms, flowers: flowers,
        mushroomsInDenseForest: dense,
        collected: Object.keys(collected).length
      };
    }

    return {
      update: update,
      /** Something was built or torn down on the ground. */
      refresh: function () { findsDirty = true; },
      setNowHours: function (h) { nowHours = h; },
      nearestPickup: nearestPickup,
      collect: collect,
      serializeCollected: serializeCollected,
      restoreCollected: restoreCollected,
      reset: reset,
      counts: counts,
      finds: function () { return activeFinds; }
    };
  }

  InselAdventure.Forage = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
