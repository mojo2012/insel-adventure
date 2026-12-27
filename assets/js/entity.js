/**
 * Insel Adventure - what every thing of the game is made of.
 *
 * Entity is a thing in the world (a bed), Ability something it can do (be slept in).
 * A thing is a class that says what it is called, which model it has and what it can do;
 * the numbers go to its abilities:
 *
 *   class Bed extends InselAdventure.Entity {
 *     static id = "bed";
 *     static model = "bed";
 *     static abilities = [new Solid({ shape: "capsule" }), new SleepingPlace({ reach: 3.4, ... })];
 *   }
 *   InselAdventure.Entities.add(Bed);
 *
 * Rules: 1. Abilities do not know each other. What one does it says with emit(), and who cares
 * listens with on(). 2. Shallow families, Entity -> Bed or one level between; what two things
 * have in common is an ability. 3. The class is there once and holds what is the same for all
 * of a kind; a thing in the world holds only where it stands and what happened to it.
 *
 * Every ability says which fields it takes, of what kind and in what range. Entities.add()
 * checks each thing against that and names thing, field and value when something is wrong.
 * No DOM and no Three.js in here.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /* ---------- Fields ---------- */
  /**
   * @typedef {{ what: string, take: (value: any, where: string) => any, optional?: boolean, otherwise?: any }} Field
   * what: how the error calls it; take: gives back the checked value or fails.
   * @typedef {Record<string, Field>} FieldList
   */
  /** @param {string} where @param {string} what @param {any} value @returns {never} */
  function wrong(where, what, value) { throw new Error(where + " has to be " + what + ", but is " + (value === undefined ? "missing" : JSON.stringify(value)) + "."); }
  /** @param {string} what @param {(value: any) => boolean} fits @returns {Field} */
  function field(what, fits) { return { what: what, take: function (value, where) { return fits(value) ? value : wrong(where, what, value); } }; }
  /**
   * The values with what was left out filled in. Names every field that is missing, wrong or unknown.
   * @param {FieldList} list @param {any} values @param {string} where
   */
  function checked(list, values, where) {
    var /** @type {Record<string, any>} */ out = {};
    if (!values || typeof values !== "object" || Array.isArray(values)) wrong(where, "a group of fields", values);
    Object.keys(values).forEach(function (name) {
      if (!Object.prototype.hasOwnProperty.call(list, name)) throw new Error(where + " has no field \"" + name + "\". There " + (Object.keys(list).length ? "are: " + Object.keys(list).join(", ") : "are none") + ".");
    });
    Object.keys(list).forEach(function (name) {
      var one = /** @type {Field} */ (list[name]);
      if (values[name] === undefined && one.optional) { if (one.otherwise !== undefined) out[name] = one.otherwise; return; }
      out[name] = one.take(values[name], where + "." + name);
    });
    return Object.freeze(out);
  }
  /** Kinds of fields for `static fields` of an ability. */
  var fields = Object.freeze({
    /** @param {number} least @param {number} most */
    number: function (least, most) { return field("a number from " + least + " to " + most, function (v) { return Number.isFinite(v) && v >= least && v <= most; }); },
    /** @param {number} least @param {number} most */
    metres: function (least, most) { return field(least + " to " + most + " metres", function (v) { return Number.isFinite(v) && v >= least && v <= most; }); },
    text: function () { return field("a text", function (v) { return typeof v === "string" && v !== ""; }); },
    flag: function () { return field("true or false", function (v) { return typeof v === "boolean"; }); },
    /** @param {string[]} names */
    oneOf: function (names) { return field("one of " + names.join(", "), function (v) { return names.indexOf(v) >= 0; }); },
    /** Half width and half depth. @param {number} most @returns {Field} */
    size: function (most) { return field("[half width, half depth] in metres", function (v) { return Array.isArray(v) && v.length === 2 && v.every(function (n) { return n > 0 && n <= most; }); }); },
    /** So many of each item; tests/catalogs.test.js follows the names. */
    items: function () { return field("items with whole numbers", function (v) { return !!v && typeof v === "object" && Object.keys(v).every(function (key) { return Number.isInteger(v[key]) && v[key] >= 0; }); }); },
    /** @param {FieldList} list @returns {Field} */
    group: function (list) { return { what: "a group of fields", take: function (value, where) { return checked(list, value, where); } }; },
    /** May be left out; then it is `otherwise`. @param {Field} one @param {any} [otherwise] @returns {Field} */
    optional: function (one, otherwise) { return Object.assign({}, one, { optional: true, otherwise: otherwise }); }
  });

  /* ---------- Abilities ---------- */
  /** Something a thing can do. By itself it does nothing; an ability of the game overrides what it needs. */
  class Ability {
    /** @param {any} [settings] its numbers, see `static fields` */
    constructor(settings) {
      /** Its checked numbers, the same object for all of a kind. @type {any} */
      this.settings = settings || {};
      /** The thing in the world it belongs to. @type {any} */
      this.entity = null;
    }
    /** What the thing says about it in the language files, under buildings.<id>. @returns {string[]} */
    static get texts() { return []; }
    /** The parts of the running game, from the EntityWorld. */
    get game() { return this.entity.world.game; }
    /** Its texts and numbers for the player, from Catalogs. */
    get words() { return InselAdventure.Catalogs.buildings[this.entity.kind]; }

    /** The model is there, but not in the world yet; also for the preview of a building. */
    shaped() {}
    /** The thing stands in the world now. */
    placed() {}
    /** The thing goes away, also when the game starts over. */
    removed() {}
    /** What the player can choose here with G: [{ icon, title, desc, enabled, run }]. @returns {any[]} */
    actions() { return []; }
  }
  /** What the ability can be told: { name: field }. @type {FieldList} */
  Ability.fields = {};

  /* ---------- Things ---------- */
  /** What a class of things says about itself, besides its abilities. */
  var ABOUT = {
    id: field("a short name of letters and digits", function (v) { return /^[a-z][A-Za-z0-9]*$/.test(v); }),
    model: field("the name of a file in assets/models, without .glb", function (v) { return /^[a-z][\w-]*(\/[\w-]+)*$/i.test(v); }),
    saveAs: field("a name in the save game", function (v) { return /^[a-z][A-Za-z0-9]*$/.test(v); }),
    foot: fields.group({ reach: fields.metres(0, 5), deeper: fields.metres(0, 3) })
  };

  /** A thing in the world: where it stands, its model and what it can do. */
  class Entity {
    /** @param {any} world EntityWorld @param {{ x: number, z: number, rot?: number, y?: number }} at y only on the floor of a base */
    constructor(world, at) {
      var self = this, Kind = /** @type {typeof Entity} */ (this.constructor);
      this.world = world;
      this.x = at.x; this.z = at.z; this.rot = at.rot || 0;
      /** Height of the floor it stands on, or undefined on the ground. */
      this.y = at.y;
      /** Its model. @type {any} */
      this.group = null;
      /** Shape of the model to bump into, or null. @type {any} */
      this.body = null;
      /** @type {Record<string, ((detail?: any) => void)[]>} */
      this.listeners = {};
      this.abilities = Kind.abilities.map(function (ability) {
        var own = new (/** @type {typeof Ability} */ (ability.constructor))(ability.settings);
        own.entity = self;
        return own;
      });
    }
    /** Name of the kind, "bed". */
    get kind() { return /** @type {typeof Entity} */ (this.constructor).id; }
    /** Its ability of this class, or null. @param {typeof Ability} Kind @returns {any} */
    get(Kind) { return this.abilities.find(function (ability) { return ability instanceof Kind; }) || null; }
    /** @param {typeof Ability} Kind */
    has(Kind) { return !!this.get(Kind); }
    /** Calls `heard` whenever this happens to the thing. @param {string} event @param {(detail?: any) => void} heard */
    on(event, heard) { (this.listeners[event] = this.listeners[event] || []).push(heard); }
    /** Says that something happened. @param {string} event @param {any} [detail] */
    emit(event, detail) { (this.listeners[event] || []).slice().forEach(function (heard) { heard(detail); }); }
    /** What all its abilities offer the player. @returns {any[]} */
    actions() { return this.abilities.reduce(function (/** @type {any[]} */ list, ability) { return list.concat(ability.actions()); }, []); }
  }
  /** Its name, everywhere: in the save game, the language files (buildings.<id>) and for icons. */
  Entity.id = "";
  /** File in assets/models, without .glb. */
  Entity.model = "";
  /** List in the save game; its id when left out. */
  Entity.saveAs = "";
  /** On a slope: how far around it the ground counts, and how much deeper than that its foot goes. */
  Entity.foot = { reach: 0, deeper: 0 };
  /** @type {Ability[]} */
  Entity.abilities = [];

  /* ---------- All kinds ---------- */
  var /** @type {Map<string, typeof Entity>} */ kinds = new Map();
  /** The kinds of things there are. */
  var Entities = {
    /** Checks a class of things and takes it into the game. @param {typeof Entity} Kind */
    add: function (Kind) {
      if (typeof Kind !== "function" || !(Kind.prototype instanceof Entity)) throw new Error("Entities.add wants a class that extends Entity.");
      var name = "Thing \"" + (Kind.id || Kind.name) + "\"", seen = /** @type {any[]} */ ([]);
      ABOUT.id.take(Kind.id, name + ": id");
      if (kinds.has(Kind.id)) throw new Error(name + " is there twice.");
      Object.getOwnPropertyNames(Kind).forEach(function (own) {
        if (["length", "name", "prototype", "abilities"].indexOf(own) < 0 && !(own in ABOUT) && typeof /** @type {any} */ (Kind)[own] !== "function") throw new Error(name + " has no field \"" + own + "\". There are: " + Object.keys(ABOUT).concat("abilities").join(", ") + ".");
      });
      ABOUT.model.take(Kind.model, name + ": model");
      Kind.foot = ABOUT.foot.take(Kind.foot, name + ": foot");
      Kind.saveAs = ABOUT.saveAs.take(Kind.saveAs || Kind.id, name + ": saveAs");
      kinds.forEach(function (other) { if (other.saveAs === Kind.saveAs) throw new Error(name + " is saved as \"" + Kind.saveAs + "\", like \"" + other.id + "\"."); });
      if (!Array.isArray(Kind.abilities)) wrong(name + ": abilities", "a list", Kind.abilities);
      Kind.abilities.forEach(function (ability) {
        if (!(ability instanceof Ability)) wrong(name + ": abilities", "a list of abilities, new Solid({ ... })", ability);
        var Skill = /** @type {typeof Ability} */ (ability.constructor);
        if (seen.indexOf(Skill) >= 0) throw new Error(name + " has the ability " + Skill.name + " twice.");
        seen.push(Skill);
        ability.settings = checked(Skill.fields, ability.settings, name + ": " + Skill.name);
      });
      Object.freeze(Kind.abilities);
      kinds.set(Kind.id, Kind);
      return Kind;
    },
    /** @param {string} id @returns {typeof Entity | null} */
    get: function (id) { return kinds.get(id) || null; },
    /** Every class of things, in the order they were added. */
    all: function () { return Array.from(kinds.values()); },
    /** What a kind of thing is told about an ability, or null when it has none. @param {string | null | undefined} id @param {typeof Ability} Skill @returns {any} */
    settings: function (id, Skill) {
      var Kind = id && kinds.get(id), ability = Kind && Kind.abilities.find(function (a) { return a instanceof Skill; });
      return ability ? ability.settings : null;
    },
    /** Texts under buildings.<id> the abilities of a kind ask for. @param {typeof Entity} Kind @returns {string[]} */
    texts: function (Kind) { return Kind.abilities.reduce(function (/** @type {string[]} */ list, a) { return list.concat(/** @type {typeof Ability} */ (a.constructor).texts); }, []); }
  };

  /* ---------- What stands in the world ---------- */
  /** @param {number} value @param {number} factor */
  function round(value, factor) { return Math.round(value * factor) / factor; }

  /** Every thing that stands in the world, whatever its kind. */
  class EntityWorld {
    /**
     * @param {any} game what abilities need of the running game; for the things themselves
     *   shape(entity): gives it its model, show(entity), hide(entity)
     */
    constructor(game) {
      this.game = game;
      /** @type {Entity[]} */
      this.list = [];
    }
    /** A thing with its model that does not stand in the world, for a preview. @param {string} id @param {any} at @returns {Entity} */
    make(id, at) {
      var Kind = kinds.get(id);
      if (!Kind) throw new Error("There is no thing \"" + id + "\".");
      var made = new Kind(this, at);
      this.game.shape(made);
      made.abilities.forEach(function (ability) { ability.shaped(); });
      return made;
    }
    /** Puts a new thing into the world. @param {string} id @param {any} at */
    place(id, at) {
      var made = this.make(id, at);
      this.game.show(made);
      this.list.push(made);
      made.abilities.forEach(function (ability) { ability.placed(); });
      return made;
    }
    /** Takes a thing away; false when it is gone already. @param {any} entity */
    remove(entity) {
      var at = this.list.indexOf(entity);
      if (at < 0) return false;
      this.list.splice(at, 1);
      entity.abilities.forEach(function (/** @type {Ability} */ ability) { ability.removed(); });
      this.game.hide(entity);
      return true;
    }
    reset() { this.list.slice().forEach(this.remove, this); }
    /** Does it still stand there? @param {any} entity */
    holds(entity) { return this.list.indexOf(entity) >= 0; }
    /** Everything there is; a list of its own that may be changed. */
    all() { return this.list.slice(); }
    /** All of a kind. @param {string} id */
    of(id) { return this.list.filter(function (e) { return e.kind === id; }); }
    /** All that can do this. @param {typeof Ability} Skill */
    with(Skill) { return this.list.filter(function (e) { return e.has(Skill); }); }

    /** The lists for the save game: { beds: [[x, z, rot] or [x, z, rot, floor]] }. */
    save() {
      var /** @type {Record<string, number[][]>} */ out = {};
      Entities.all().forEach(function (Kind) { out[Kind.saveAs] = []; });
      this.list.forEach(function (e) {
        var entry = [round(e.x, 100), round(e.z, 100), round(e.rot, 1000)];
        if (e.y != null) entry.push(round(e.y, 100));
        /** @type {number[][]} */ (out[/** @type {typeof Entity} */ (e.constructor).saveAs]).push(entry);
      });
      return out;
    }
    /** Where an entry of the save game puts its thing; null for a damaged one. @param {any} entry */
    static read(entry) {
      if (!Array.isArray(entry) || !isFinite(entry[0]) || !isFinite(entry[1])) return null;
      var turned = Number.isFinite(entry[2]) ? Math.min(20, Math.max(-20, entry[2])) : 0;
      return { x: entry[0], z: entry[1], rot: turned, y: Number.isFinite(entry[3]) ? entry[3] : undefined };
    }
  }

  InselAdventure.fields = fields;
  InselAdventure.Ability = Ability;
  InselAdventure.Entity = Entity;
  InselAdventure.Entities = Entities;
  InselAdventure.EntityWorld = EntityWorld;
  if (typeof module !== "undefined" && module.exports) module.exports = { fields: fields, checked: checked, Ability: Ability, Entity: Entity, Entities: Entities, EntityWorld: EntityWorld };
})(typeof window !== "undefined" ? window : globalThis);
