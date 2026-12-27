/**
 * Insel Adventure - hut
 * in the world: putting up their models (assets/models) and what one does with
 * them. Workshops are in workshops.js.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      clamp, groundH, shoreDistance, scene,
      photoScans, models, addCollider, bankedGroundH, wrecks, raisedFloorAt, stoneFloorAt,
      places, S, workshops
    } = game;

    /** Puts a finished model into the world: what stands of its kind, and how wide it is in the way. */
    function raise(made, list, radius) {
      if (photoScans) photoScans.surfaces.dress(THREE, made.group);
      scene.add(made.group);
      if (radius) addCollider(made.x, made.z, radius, true);
      list.push(made);
      return made;
    }
    /* Hut and house stand only in old saves. What one bumps into and stands on goes by these numbers. */
    var HUTS = {
      hut: { w: 8.6, d: 7.4, wallH: 3.6, doorW: 2.0, doorH: 2.95, roofRise: 2.2 },
      house: { w: 11.6, d: 9.8, wallH: 4.4, doorW: 2.4, doorH: 3.5, roofRise: 2.9 }
    };
    var FLOOR = 0.24;   // top of the floor in the file
    function hutModel(x, z, rotY, kind) {
      kind = kind === "house" ? "house" : "hut";
      var D = HUTS[kind], c = Math.cos(rotY), s = Math.sin(rotY), high = -Infinity, low = Infinity;
      for (var i = -2; i <= 2; i++) for (var k = -2; k <= 2; k++) {
        var lx = i * D.w / 4, lz = k * D.d / 4, ground = groundH(x + lx * c + lz * s, z - lx * s + lz * c);
        high = Math.max(high, ground);
        low = Math.min(low, ground);
      }
      /* A little above the highest ground; the foundation reaches down to the lowest. */
      var floorY = high + 0.12, made = models.make(kind, floorY - low), roof = {};
      made.group.position.set(x, floorY - FLOOR, z);
      made.group.rotation.y = rotY;
      /* The ramp leads from the door down to the ground 1.7 m in front of it. */
      var ramp = made.part("ramp"), drop = Math.max(0.12, floorY - groundH(x + s * (D.d / 2 + 1.7), z + c * (D.d / 2 + 1.7)));
      ramp.rotation.x = Math.atan2(drop, 1.7);
      ramp.scale.z = Math.hypot(drop, 1.7) / 1.7;
      /* The roof fades while one is inside, each by itself. */
      made.part("roof").traverse(function (o) {
        if (!o.isMesh) return;
        var id = o.material.uuid;
        if (!roof[id]) { roof[id] = o.material.clone(); roof[id].transparent = true; }
        o.material = roof[id];
        o.renderOrder = 1;
      });
      return Object.assign({ x: x, z: z, rot: rotY, floorY: floorY, group: made.group, kind: kind,
        roofMats: Object.keys(roof).map(function (id) { return roof[id]; }), roofFade: 1 }, D);
    }
    function buildHut(x, z, rotY, kind) { return raise(hutModel(x, z, rotY, kind), game.huts, 0); }
    /* World-to-hut coordinates (and back). */
    function hutLocal(h, px, pz) {
      var dx = px - h.x, dz = pz - h.z;
      var c = Math.cos(h.rot), s = Math.sin(h.rot);
      return { lx: dx * c - dz * s, lz: dx * s + dz * c };
    }
    function hutInside(h, px, pz, pad) {
      var p = hutLocal(h, px, pz);
      var m = pad || 0;
      return Math.abs(p.lx) < h.w / 2 + m && Math.abs(p.lz) < h.d / 2 + m;
    }
    function playerInHut() {
      for (var i = 0; i < game.huts.length; i++) {
        if (S.py < game.huts[i].floorY + game.huts[i].wallH - 0.3 && hutInside(game.huts[i], S.px, S.pz, 0.2)) return game.huts[i];
      }
      return null;
    }
    /* Ground height through huts: floor inside, roof surface on top. */
    function hutGroundAt(px, pz, py) {
      var best = -Infinity;
      for (var i = 0; i < game.huts.length; i++) {
        var h = game.huts[i];
        var p = hutLocal(h, px, pz);
        if (Math.abs(p.lx) > h.w / 2 + 0.5 || Math.abs(p.lz) > h.d / 2 + 0.5) continue;
        var eaveAbove = h.wallH + 0.06;
        var roofY = h.floorY + eaveAbove + (1 - Math.min(Math.abs(p.lz), h.d / 2 + 0.6) / (h.d / 2 + 0.6)) * h.roofRise + 0.15;
        var cand = py > roofY - 0.7 ? roofY : h.floorY;
        if (cand > best) best = cand;
      }
      return best;
    }
    /* What the player's feet stand on: ground, pits and their heaps, hut floors
       and the sand inside a stranded boat. */
    function standingHeight(x, z, y) {
      var h = bankedGroundH(x, z), inside = y == null ? null : places.floorAt(x, z, y);
      /* A cave floor lies below the terrain, a deck above it. */
      if (inside !== null && (inside > h || places.caveAt(x, z, y))) return inside;
      var rockTop = y == null ? null : raisedFloorAt(x, z, y);
      if (rockTop !== null) return Math.max(h, rockTop);
      for (var i = 0; i < game.holes.length; i++) {
        var hole = game.holes[i], dx = x - hole.x, dz = z - hole.z;
        if (hole.pit && dx * dx + dz * dz < 6) h += hole.pit.userData.heightAt(dx, dz);
      }
      wrecks.forEach(function (w) { h = Math.max(h, w.floorAt(x, z)); });
      var stone = y == null ? null : stoneFloorAt(x, z, y);
      return Math.max(h, hutGroundAt(x, z, y), stone === null ? h : stone);
    }
    /* Wall collision as segments with a door gap. */
    function hutWalls(h) {
      var hw2 = h.w / 2, hd2 = h.d / 2;
      return [
        [-hw2, -hd2, hw2, -hd2],
        [-hw2, -hd2, -hw2, hd2],
        [hw2, -hd2, hw2, hd2],
        [-hw2, hd2, -h.doorW / 2, hd2],
        [h.doorW / 2, hd2, hw2, hd2]
      ];
    }
    function collideHutWalls(px, pz) {
      for (var i = 0; i < game.huts.length; i++) {
        var h = game.huts[i];
        if (Math.hypot(px - h.x, pz - h.z) > Math.max(h.w, h.d) * 0.85 + 2) continue;
        if (S.py > h.floorY + h.wallH - 0.3) continue;   /* on the roof */
        var p = hutLocal(h, px, pz);
        var lx = p.lx, lz = p.lz, moved = false;
        var walls = hutWalls(h);
        for (var w = 0; w < walls.length; w++) {
          var seg = walls[w];
          var vx = seg[2] - seg[0], vz = seg[3] - seg[1];
          var t = ((lx - seg[0]) * vx + (lz - seg[1]) * vz) / (vx * vx + vz * vz);
          t = clamp(t, 0, 1);
          var cx = seg[0] + vx * t, cz = seg[1] + vz * t;
          var dx = lx - cx, dz = lz - cz;
          var d = Math.hypot(dx, dz), min = 0.52;
          if (d < min) {
            if (d < 0.001) { dx = 0; dz = 1; d = 1; }
            lx = cx + dx / d * min;
            lz = cz + dz / d * min;
            moved = true;
          }
        }
        if (moved) {
          var c = Math.cos(h.rot), s = Math.sin(h.rot);
          px = h.x + lx * c + lz * s;
          pz = h.z - lx * s + lz * c;
        }
      }
      return { x: px, z: pz };
    }
    /** Close enough to the sea to fetch seawater for the salt pan. */
    function nearSea() {
      return shoreDistance(S.px, S.pz) < 32;
    }
    /** Where the player stands, for recipes that need a workplace. */
    function craftContext() {
      var context = { inv: S.inv, nearFire: !!game.crafting.nearCampfire(), nearSea: nearSea() };
      workshops.KINDS.forEach(function (kind) { context["near" + kind.charAt(0).toUpperCase() + kind.slice(1)] = !!workshops.near(kind); });
      return context;
    }

    /* What the code does for the buildings of data/buildings.js. at: { x, z, rot, y },
       y only for furniture on a floor. model: made, but not standing there yet (also
       the preview of a site); build: puts it up; list: all that stand. A new building
       needs a line here; the workshops and the classes of entities/ bring theirs. */
    var KINDS = {
      hut: hut("hut"),
      house: hut("house")
    };
    InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) {
      KINDS[Kind.id] = { model: function (at) { return game.entities.make(Kind.id, at); }, build: function (at) { return game.entities.place(Kind.id, at); }, list: function () { return game.entities.of(Kind.id); } };
    });
    workshops.KINDS.forEach(function (kind) {
      KINDS[kind] = { model: function (at) { return workshops.model(kind, at.x, at.z, at.rot); },
        build: function (at) { return workshops.build(kind, at.x, at.z, at.rot); }, list: function () { return workshops.lists[kind]; } };
    });
    function hut(kind) {
      return { model: function (at) { return hutModel(at.x, at.z, at.rot, kind); }, build: function (at) { return buildHut(at.x, at.z, at.rot, kind); },
        list: function () { return game.huts.filter(function (h) { return h.kind === kind; }); } };
    }
    return {
      KINDS, raise, hutModel, buildHut, hutInside, playerInHut, hutGroundAt, standingHeight, collideHutWalls,
      nearSea, craftContext
    };
  }

  InselAdventure.HomeBuildings = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.HomeBuildings;
})(typeof window !== "undefined" ? window : globalThis);
