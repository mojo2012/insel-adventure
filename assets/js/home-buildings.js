/**
 * Insel Adventure - what is built, seen from the player: which ground is under the feet,
 * the walls of a house, what is near for making things, and a table of all kinds.
 * Workshops are in workshops.js, the other things in entities/.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function create(THREE, game) {
    var {
      shoreDistance, scene, photoScans, addCollider, bankedGroundH, wrecks, raisedFloorAt, stoneFloorAt,
      places, S, workshops
    } = game;
    var House = InselAdventure.Abilities.House;

    /** Puts a finished model into the world: what stands of its kind, and how wide it is in the way. */
    function raise(made, list, radius) {
      if (photoScans) photoScans.surfaces.dress(THREE, made.group);
      scene.add(made.group);
      if (radius) addCollider(made.x, made.z, radius, true);
      list.push(made);
      return made;
    }
    /** The house the player is in, or null. */
    function playerInHut() { return House.around(game.entities); }
    /** @param {number} x @param {number} z @param {number} y */
    function hutGroundAt(x, z, y) { return House.groundAt(game.entities, x, z, y); }
    /** @param {number} x @param {number} z */
    function collideHutWalls(x, z) { return House.pushOut(game.entities, x, z); }
    /* What the player's feet stand on: ground, pits and their heaps, house floors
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

    /* Everything that can be built, the workshops of data/buildings.js and the classes of entities/. at: { x, z, rot, y },
       y only for furniture on a floor. model: made, but not standing there yet (also
       the preview of a site); build: puts it up; list: all that stand. */
    var /** @type {Record<string, any>} */ KINDS = {};
    InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) {
      KINDS[Kind.id] = { model: function (at) { return game.entities.make(Kind.id, at); }, build: function (at) { return game.entities.place(Kind.id, at); }, list: function () { return game.entities.of(Kind.id); } };
    });
    workshops.KINDS.forEach(function (kind) {
      KINDS[kind] = { model: function (at) { return workshops.model(kind, at.x, at.z, at.rot); },
        build: function (at) { return workshops.build(kind, at.x, at.z, at.rot); }, list: function () { return workshops.lists[kind]; } };
    });
    return {
      KINDS, raise, playerInHut, hutGroundAt, standingHeight, collideHutWalls,
      nearSea, craftContext
    };
  }

  InselAdventure.HomeBuildings = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.HomeBuildings;
})(typeof window !== "undefined" ? window : globalThis);
