/**
 * Insel Adventure - what things can do: the abilities for the classes in entities/.
 *
 * One class is one ability. `static fields` says which numbers it takes, with their unit and
 * range, `static texts` which texts a thing needs under buildings.<id> in lang/. Hooks and
 * events are explained in entity.js. In `this.game` are the parts of the running game,
 * put together in game-app.js.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof require === "function" && !InselAdventure.Ability) require("./entity.js");
  var Ability = InselAdventure.Ability, f = InselAdventure.fields;

  /** Can be built: page of the building book, what it costs, seconds of work and tools. */
  class BuildPlan extends Ability {
    static fields = {
      page: f.oneOf(["furniture", "supplies"]), cost: f.items(), buildTime: f.number(0.5, 120),
      hammer: f.optional(f.flag()), shovel: f.optional(f.flag())
    };
  }

  /** The room it takes and the distance others keep. Everything in metres. */
  class Placement extends Ability {
    static fields = {
      distance: f.metres(1, 10),   // how far ahead of the player it is placed
      radius: f.metres(0.3, 10),   // the room it needs
      clear: f.metres(0.3, 15),    // around it no streamed forest
      room: f.metres(0, 5),        // other buildings stay away from it, besides their radius
      grass: f.metres(0, 5),       // no grass
      pit: f.metres(0, 5),         // no pits
      /* May also stand on the floor of a base. size: half width and depth; room: to other furniture;
         nearest: how close to the player; reach: how far it sticks out over its cell; freeSide: one long side stays free. */
      floor: f.optional(f.group({ size: f.size(3), room: f.metres(0, 5), nearest: f.metres(0, 3), reach: f.metres(0, 3), freeSide: f.optional(f.flag()) }))
    };
  }

  /** One bumps into it. Its measures come from the object "collider" of the model. */
  class Solid extends Ability {
    static fields = { shape: f.oneOf(["capsule"]) };   // capsule: round at both ends, along its length
    /** @type {any} */
    collider = null;
    placed() {
      var e = this.entity, body = e.body, half = body.hz - body.hx, dx = Math.sin(e.rot) * half, dz = Math.cos(e.rot) * half;
      this.collider = this.game.collisionGrid.addCapsule(e.x - dx, e.z - dz, e.x + dx, e.z + dz, body.hx, { built: true, floor: e.y });
    }
    removed() { this.game.collisionGrid.remove(this.collider); }
  }

  /** Something soft and flat: every corner follows the ground, lift metres above it. */
  class LiesFlat extends Ability {
    static fields = { lift: f.metres(0, 0.3) };
    /** @type {any[]} */
    bent = [];
    shaped() {
      var e = this.entity, groundH = this.game.groundH, bent = this.bent, y = e.group.position.y, c = Math.cos(e.rot), s = Math.sin(e.rot);
      e.group.position.y += this.settings.lift;
      if (e.y == null) e.group.traverse(function (/** @type {any} */ o) {
        if (!o.isMesh) return;
        var at = (o.geometry = o.geometry.clone()).attributes.position;
        for (var i = 0; i < at.count; i++) at.setY(i, at.getY(i) + groundH(e.x + at.getX(i) * c + at.getZ(i) * s, e.z - at.getX(i) * s + at.getZ(i) * c) - y);
        o.geometry.computeBoundingSphere();
        bent.push(o.geometry);
      });
    }
    removed() { this.bent.forEach(function (geometry) { geometry.dispose(); }); }
  }

  /** One can sit, rest and sleep on it. Hunger, thirst, stamina and health are per hour of sleep. */
  class SleepingPlace extends Ability {
    static fields = {
      reach: f.metres(0.5, 10),
      hunger: f.number(0, 20), thirst: f.number(0, 20), stamina: f.number(0, 100), health: f.number(0, 20),
      /* How one sits on it: with the legs over the edge, or flat on the ground. */
      pose: f.oneOf(["edge", "flat"]),
      /* Metres from the middle. stand: clear of it, to the side; foot: the same past its foot end;
         seat: where the feet are while sitting on the edge; seatZ: how far down from the middle. */
      stand: f.metres(0.3, 5), foot: f.metres(0.3, 6), seat: f.metres(0, 4), seatZ: f.metres(-3, 3)
    };
    /* prompt: with E; sleep: for the choice with G; sleeping, sitting: while one does; wake: after one died near it. */
    static texts = ["prompt", "sleep", "sleeping", "sitting", "wake"];
    /** What a kind of thing is like to rest on, or null. @param {string | null | undefined} id @returns {any} */
    static of(id) { return InselAdventure.Entities.settings(id, SleepingPlace); }
  }

  /** Can be taken along as an item and laid out somewhere else. */
  class Portable extends Ability {
    static fields = { item: f.text() };
    static texts = ["pack", "packHint", "packed", "laidOut", "noRoom"];
    actions() {
      var self = this;
      return [{ icon: this.game.ICONS[this.settings.item], title: this.words.pack, desc: this.words.packHint, enabled: true, run: function () { self.pack(); } }];
    }
    pack() {
      var game = this.game, S = game.S, e = this.entity, item = this.settings.item, words = this.words;
      if (!e.world.holds(e) || S.sleeping) return;
      game.beginAction("pick", { x: e.x, z: e.z, r: 0.35 }, function () {
        if (!e.world.remove(e)) return;
        S.inv[item] = (S.inv[item] || 0) + 1;
        game.bumpChip(item);
        game.sfx.pickup();
        game.toast(words.packed);
        game.refreshHUD();
        game.saveGame("action");
      });
    }
    /** The kind of thing an item becomes, or null. @param {string} item @returns {string | null} */
    static thingOf(item) {
      var Kind = InselAdventure.Entities.all().find(function (/** @type {any} */ kind) { return (InselAdventure.Entities.settings(kind.id, Portable) || {}).item === item; });
      return Kind ? Kind.id : null;
    }
    /** Lays an item from the inventory out right in front of the player. @param {any} world @param {string} item */
    static layOut(world, item) {
      var game = world.game, S = game.S, id = Portable.thingOf(item);
      if (!id || S.mode !== "playing" || S.sleeping || S.skid || S.swimming || game.climbs() || !(S.inv[item] > 0)) return;
      var words = InselAdventure.Catalogs.buildings[id], room = InselAdventure.Entities.settings(id, Placement);
      var spot = room.floor && game.floorSpot(id) || { x: S.px + Math.sin(S.face) * (room.radius + 0.4), z: S.pz + Math.cos(S.face) * (room.radius + 0.4) };
      if (!game.spotValid(spot, id)) {
        game.toast(words.noRoom);
        game.sfx.denied();
        return;
      }
      game.endResting();
      S.inv[item]--;
      game.clearSite(spot, room.radius + 0.4, room.clear);
      world.place(id, { x: spot.x, z: spot.z, rot: spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z), y: spot.y });
      game.sfx.build();
      game.toast(words.laidOut);
      game.refreshHUD();
      game.saveGame("action");
    }
  }

  /** The map shows it with a sign of OWN_SIGNS in minimap.js. */
  class MapSign extends Ability {
    static fields = { symbol: f.text() };
  }

  InselAdventure.Abilities = { BuildPlan: BuildPlan, Placement: Placement, Solid: Solid, LiesFlat: LiesFlat, SleepingPlace: SleepingPlace, Portable: Portable, MapSign: MapSign };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Abilities;
})(typeof window !== "undefined" ? window : globalThis);
