/**
 * Insel Adventure - domain core.
 *
 * This file intentionally has no DOM and no Three.js dependency. It owns
 * configuration, catalogs and pure game rules so they can be reasoned about
 * and tested without rendering the island. Presentation code lives in
 * game-app.js and translates these rules into meshes and HUD elements.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /** Small numeric helpers shared by domain and presentation code. */
  class MathUtils {
    static clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    static clamp01(value) {
      return value < 0 ? 0 : value > 1 ? 1 : value;
    }

    static lerp(a, b, t) {
      return a + (b - a) * t;
    }

    /** Smoothstep with the same argument order as the original game code. */
    static smooth(edge0, edge1, value) {
      var t = MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
      return t * t * (3 - 2 * t);
    }

    /** Shortest signed turn from one heading to another, -PI..PI. */
    static turn(from, to) {
      return Math.atan2(Math.sin(to - from), Math.cos(to - from));
    }

    static roundTo(value, digits) {
      var factor = Math.pow(10, digits);
      return Math.round(value * factor) / factor;
    }
  }

  /** Deterministic random source used for reproducible world generation. */
  class SeededRandom {
    /** The same source as a plain function returning the next number. */
    static source(seed) {
      var random = new SeededRandom(seed);
      return function () { return random.next(); };
    }

    constructor(seed) {
      this.state = seed | 0;
    }

    next() {
      var seed = this.state = this.state + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }

    range(min, max) {
      return min + this.next() * (max - min);
    }

    pick(values) {
      return values[Math.floor(this.next() * values.length)];
    }

    /** Triangular distribution in [-1, 1], useful for clustered placement. */
    gauss() {
      return this.next() + this.next() - 1;
    }
  }

  /**
   * Central, documented game configuration.
   *
   * The island size is a first-class parameter. Authored world features are
   * stored once at the normal scale in terrain-model.js and scaled from
   * `scale`; object sizes such as the player and buildings stay physical.
   * Tree and forest parameters are also centralized here so balance changes
   * do not require hunting through rendering code.
   */
  class GameConfig {
    constructor(islandSizeId, overrides) {
      var preset = GameConfig.PRESETS[GameConfig.normalizeIslandSize(islandSizeId)];
      var options = overrides || {};

      this.islandSize = preset.id;
      this.islandLabel = preset.label;
      this.scale = preset.scale;
      this.areaScale = this.scale * this.scale;
      this.heightScale = Math.pow(this.scale, 0.5);

      // World dimensions. Normal preserves the previous island: coast radius
      // 1980 units and a minimum coast-to-coast walk of more than 10 minutes
      // at the unchanged walking speed of 6 units per second.
      this.baseCoastRadius = 1980;
      this.coastRadius = this.baseCoastRadius * this.scale;
      this.terrainSize = 4700 * this.scale;
      this.terrainSegments = MathUtils.clamp(
        Math.round(704 * Math.sqrt(this.scale)), 440, 880);
      this.walkSpeed = 6.0;
      this.sprintSpeed = 9.2;
      this.seed = 20261212;

      // Gothic-like relief: high plateaus, cliff bands and deep river
      // gorges. `cliffStrength` is how much of a band becomes a wall.
      this.cliffStrength = options.cliffStrength == null ? 0.72 : options.cliffStrength;
      this.cliffStep = 27 * this.heightScale;
      this.coastalCliffHeight = 24 * this.heightScale;
      this.peakHeightMultiplier = 1.82;
      this.ridgeHeightMultiplier = 1.95;
      this.plateauHeightMultiplier = 1.55;

      // Forest balance. targetForestDensity is the density of spots where a
      // tree could grow (about one per 3 m grid cell). TreeSpacingRules then
      // keeps only those with enough room, about a fifth of them. Changing
      // this value changes the ids of felled trees in old save games.
      this.forestDensityMultiplier =
        options.forestDensityMultiplier == null ? 50 : options.forestDensityMultiplier;
      this.baselineForestDensity = 0.0022;
      this.targetForestDensity =
        this.baselineForestDensity * this.forestDensityMultiplier;
      this.forestGrowthShare = 0.2;

      // Normal trees are twice their previous size. Giant trees are twice
      // their previous size again, i.e. roughly ten times an old normal tree
      // and five times a new normal tree.
      this.treeScale = options.treeScale == null ? 2 : options.treeScale;
      this.giantTreeScale = options.giantTreeScale == null ? 2 : options.giantTreeScale;

      Object.freeze(this);
    }

    /** Minimum straight-line coast-to-coast walking time in seconds. */
    get crossingSeconds() {
      return (2 * this.coastRadius * 0.945) / this.walkSpeed;
    }

    /** Scale an authored geographic distance into this island size. */
    distance(value) {
      return value * this.scale;
    }

    /** Scale an authored height threshold into this island size. */
    height(value) {
      return value * this.heightScale;
    }

    /** Scale a placement count so density per area stays constant. */
    areaCount(value) {
      return Math.max(1, Math.round(value * this.areaScale));
    }

    static normalizeIslandSize(value) {
      var id = String(value || "normal").toLowerCase()
        .replace("ß", "ss").replace("groß", "gross");
      var aliases = {
        small: "small", normal: "normal", medium: "normal", large: "large", huge: "huge",
        // German ids from older saves and links.
        klein: "small", gross: "large", riesig: "huge"
      };
      return aliases[id] || "normal";
    }

    /**
     * Resolve the island size before world generation.
     * An existing save wins so continuing a game always rebuilds the same
     * island. For a new game, ?island=small|normal|large|huge can
     * preselect the size; ?insel= still works for old links.
     */
    static fromSaveAndUrl(save, search) {
      if (save && save.islandSize) return new GameConfig(save.islandSize);
      var params = new URLSearchParams(search || "");
      return new GameConfig(params.get("island") || params.get("insel") || "normal");
    }
  }

  GameConfig.PRESETS = Object.freeze({
    small: Object.freeze({ id: "small", label: "Klein", scale: 0.55 }),
    normal: Object.freeze({ id: "normal", label: "Normal", scale: 1 }),
    large: Object.freeze({ id: "large", label: "Groß", scale: 1.35 }),
    huge: Object.freeze({ id: "huge", label: "Riesig", scale: 1.7 })
  });

  /**
   * Static game catalogs. Labels are player-facing standard German; keys and
   * structure are English domain data.
   */
  var Catalogs = Object.freeze({
    items: Object.freeze({
      coconut: { label: "Kokosnuss", plural: "Kokosnüsse", give: 1, respawn: 90, verb: "sammeln" },
      apple: { label: "Apfel", plural: "Äpfel", give: 3, respawn: 150, verb: "pflücken" },
      berry: { label: "Beeren", plural: "Beeren", give: 2, respawn: 80, verb: "pflücken" },
      wood: { label: "Holz", plural: "Holz", give: 2, respawn: 110, verb: "sammeln" },
      stone: { label: "Stein", plural: "Steine", give: 2, respawn: 110, verb: "sammeln" },
      fish: { label: "Fisch", plural: "Fische", give: 1, respawn: 150, verb: "fangen" },
      crab: { label: "Krebs", plural: "Krebse", give: 1, respawn: 180, verb: "aufnehmen" },
      starfish: { label: "Seestern", plural: "Seesterne", give: 1, respawn: 240, verb: "aufnehmen" },
      shell: { label: "Muschel", plural: "Muscheln", give: 1, respawn: 200, verb: "aufnehmen" },
      porcini: { label: "Steinpilz", plural: "Steinpilze", give: 1, respawn: 300, verb: "pflücken" },
      chanterelle: { label: "Pfifferling", plural: "Pfifferlinge", give: 1, respawn: 300, verb: "pflücken" },
      parasol: { label: "Parasol", plural: "Parasole", give: 1, respawn: 340, verb: "pflücken" },
      russula: { label: "Täubling", plural: "Täublinge", give: 1, respawn: 300, verb: "pflücken" },
      flyAgaric: { label: "Fliegenpilz", plural: "Fliegenpilze", give: 1, respawn: 340, verb: "pflücken" },
      daisy: { label: "Gänseblümchen", plural: "Gänseblümchen", give: 1, respawn: 240, verb: "pflücken" },
      poppy: { label: "Mohnblume", plural: "Mohnblumen", give: 1, respawn: 240, verb: "pflücken" },
      cornflower: { label: "Kornblume", plural: "Kornblumen", give: 1, respawn: 240, verb: "pflücken" },
      buttercup: { label: "Hahnenfuß", plural: "Hahnenfuß", give: 1, respawn: 240, verb: "pflücken" },
      lavender: { label: "Lavendel", plural: "Lavendel", give: 1, respawn: 280, verb: "pflücken" },
      clover: { label: "Kleeblüte", plural: "Kleeblüten", give: 1, respawn: 240, verb: "pflücken" }
    }),
    tools: Object.freeze({
      axe: { label: "Axt", cost: { wood: 3, stone: 2 }, craftTime: 3, desc: "Bäume fällen und Holz gewinnen" },
      shovel: { label: "Schaufel", cost: { wood: 2, stone: 3 }, craftTime: 3.5, desc: "Löcher graben und Äpfel pflanzen" },
      hammer: { label: "Hammer", cost: { wood: 4, stone: 3 }, craftTime: 4, desc: "Nötig für Bett, Schrank, Hütte, Haus und Brunnen; zertrümmert große Felsen" },
      rod: { label: "Angel", cost: { wood: 4 }, craftTime: 4, desc: "Am Ufer auswerfen (Taste E), warten und beim Biss einholen — wo Fische sichtbar sind, beißt es viel öfter" }
    }),
    toolOrder: Object.freeze(["axe", "shovel", "hammer", "rod"]),
    buildings: Object.freeze({
      fire: { label: "Lagerfeuer", cost: { wood: 5, stone: 3 }, buildTime: 5, desc: "Wärmt dich in der Nacht — geht überall auf der Insel" },
      mat: { label: "Kleine Matte", cost: { wood: 2, stone: 0 }, buildTime: 4, desc: "Einfache Schlafmatte für die Nacht" },
      bed: { label: "Bett", cost: { wood: 10, stone: 0 }, buildTime: 8, desc: "Bequem schlafen und gut erholen", hammer: true },
      cabinet: { label: "Schrank", cost: { wood: 12, stone: 0 }, buildTime: 10, desc: "Holzschrank mit Türen und Regalen — Vorräte einlagern (24 Fächer)", hammer: true },
      hut: { label: "Hütte", cost: { wood: 10, stone: 4 }, buildTime: 14, desc: "Groß genug zum Hineingehen und Schlafen", hammer: true },
      house: { label: "Haus", cost: { wood: 15, stone: 4 }, buildTime: 18, desc: "Richtiges Haus mit Fenstern, Schornstein und Veranda", hammer: true },
      well: { label: "Brunnen", cost: { wood: 0, stone: 12 }, buildTime: 12, desc: "Steinbrunnen mit frischem Wasser — trinken und Trinkgefäß füllen", hammer: true, shovel: true }
    }),
    buildOrder: Object.freeze(["fire", "mat", "bed", "cabinet", "hut", "house", "well"]),
    vesselCraftTime: 2.5
  });

  /** Inventory rules operating on the plain serializable game state. */
  class Inventory {
    constructor(state) {
      this.state = state;
    }

    canAfford(cost) {
      var inv = this.state.inv;
      return Object.keys(cost || {}).every(function (type) {
        return (inv[type] || 0) >= (cost[type] || 0);
      });
    }

    pay(cost) {
      if (!this.canAfford(cost)) return false;
      var inv = this.state.inv;
      Object.keys(cost || {}).forEach(function (type) {
        inv[type] = (inv[type] || 0) - (cost[type] || 0);
      });
      return true;
    }
  }

  /** Tool-belt rules: ownership and the currently equipped tool. */
  class ToolBelt {
    constructor(state) {
      this.state = state;
    }

    owns(type) {
      return !!this.state.tools[type];
    }

    equip(type) {
      /* Bare hands ("hand") are always available and mean no tool. */
      if (type !== "hand" && !this.owns(type)) return false;
      this.state.tools.equipped = type;
      return true;
    }

    grant(type, equip) {
      this.state.tools[type] = true;
      if (equip !== false) this.state.tools.equipped = type;
    }
  }

  /**
   * Storage rules for one placed cabinet ("Schrank").
   *
   * A cabinet has 24 compartments (slots); each compartment holds up to
   * 20 units of a single stackable item type. Only the five stackable
   * inventory items can be stored - tools stay on the tool belt and the
   * drinking vessel stays with the player, so equipped state can never
   * desync from storage. Every cabinet owns its own `contents` object;
   * transfers move an amount that is computed up front and then applied
   * to both sides, so items are never lost or duplicated, including
   * when the cabinet is (nearly) full: only what fits is deposited.
   */
  class CabinetStorage {
    constructor(contents) {
      this.contents = CabinetStorage.normalize(contents);
    }

    /** Slots occupied by the current contents. */
    usedSlots() {
      var slots = 0;
      CabinetStorage.ITEMS.forEach(function (type) {
        slots += Math.ceil(this.contents[type] / CabinetStorage.STACK_SIZE);
      }, this);
      return slots;
    }

    freeSlots() {
      return Math.max(0, CabinetStorage.SLOTS - this.usedSlots());
    }

    /** How many more units of `type` fit right now. */
    freeCapacityFor(type) {
      if (CabinetStorage.ITEMS.indexOf(type) < 0) return 0;
      var count = this.contents[type];
      var partial = count % CabinetStorage.STACK_SIZE;
      var roomInOpenSlot = partial === 0 ? 0 : CabinetStorage.STACK_SIZE - partial;
      return roomInOpenSlot + this.freeSlots() * CabinetStorage.STACK_SIZE;
    }

    /**
     * Move up to `amount` units of `type` from the player inventory
     * object `inv` into this cabinet. Returns the amount actually
     * moved (limited by what the player carries and what fits).
     */
    deposit(inv, type, amount) {
      var moved = Math.max(0, Math.min(
        Math.floor(amount) || 0,
        Math.floor(inv[type]) || 0,
        this.freeCapacityFor(type)));
      if (moved > 0) {
        inv[type] -= moved;
        this.contents[type] += moved;
      }
      return moved;
    }

    /**
     * Move up to `amount` units of `type` from this cabinet back into
     * the player inventory object `inv`. Returns the amount moved.
     */
    withdraw(inv, type, amount) {
      if (CabinetStorage.ITEMS.indexOf(type) < 0) return 0;
      var moved = Math.max(0, Math.min(
        Math.floor(amount) || 0,
        this.contents[type]));
      if (moved > 0) {
        this.contents[type] -= moved;
        inv[type] = (Math.floor(inv[type]) || 0) + moved;
      }
      return moved;
    }

    /** Plain serializable copy for the save game. */
    serialize() {
      var out = {};
      CabinetStorage.ITEMS.forEach(function (type) {
        out[type] = this.contents[type];
      }, this);
      return out;
    }

    /**
     * Sanitize arbitrary (e.g. loaded) contents: known item types only,
     * non-negative integers, and never more than the slot capacity.
     * Excess from a corrupt save is trimmed item by item.
     */
    static normalize(contents) {
      var out = {};
      var slotsLeft = CabinetStorage.SLOTS;
      CabinetStorage.ITEMS.forEach(function (type) {
        var raw = contents && typeof contents === "object" ? Number(contents[type]) : 0;
        var count = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
        var maxHere = slotsLeft * CabinetStorage.STACK_SIZE;
        count = Math.min(count, maxHere);
        out[type] = count;
        slotsLeft -= Math.ceil(count / CabinetStorage.STACK_SIZE);
      });
      return out;
    }
  }
  CabinetStorage.SLOTS = 24;
  CabinetStorage.STACK_SIZE = 20;
  CabinetStorage.ITEMS = Object.freeze(
    ["coconut", "apple", "berry", "wood", "stone",
     "fish", "crab", "starfish", "shell",
     "porcini", "chanterelle", "parasol", "russula", "flyAgaric",
     "daisy", "poppy", "cornflower", "buttercup", "lavender", "clover"]);

  /**
   * Rules for designated large boulders that can be smashed with the
   * hammer. Terrain, cliffs and mountains are never destructible -
   * only these boulder objects. Bigger boulders hold more material
   * (more hits); every hit yields a uniform random 1-3 stones.
   */
  class BoulderRules {
    /** Hits a boulder of the given size (radius scale) withstands. */
    static maxHits(size) {
      return MathUtils.clamp(Math.round(size * size * 1.7), 6, 20);
    }

    /** Stones from one hammer hit: uniform 1, 2 or 3. */
    static yieldFor(randomValue) {
      var r = randomValue == null ? Math.random() : randomValue;
      return 1 + Math.min(2, Math.floor(MathUtils.clamp(r, 0, 0.999999) * 3));
    }

    /** Remaining visual/collision scale for a damaged boulder. */
    static scaleFor(hitsLeft, maxHits) {
      if (hitsLeft <= 0) return 0;
      return 0.55 + 0.45 * (hitsLeft / Math.max(1, maxHits));
    }
  }

  /**
   * Organic tree age/size distribution for the forest.
   *
   * Instead of uniform tree heights, every tree gets an age factor
   * (relative to a mature tree of its species) from a continuous
   * distribution with recognizable age classes: young saplings,
   * half-grown trees, mature trees, large old trees, occasional
   * huge veterans and rare ancient giants that reach about twice
   * the previous maximum height (in addition to the landmark
   * giants). The caller mixes a per-tree random roll with grove
   * noise and a forest-edge bias, so age classes form natural
   * clusters and saplings favour clearings and edges instead of a
   * checkerboard. Because the grove noise can push the roll past 1,
   * the ancient threshold sits above 1: that keeps ancient giants
   * rare (a few per thousand trees) instead of several percent.
   * Approximate shares: 16% saplings, 26% half-grown, 48% mature,
   * 8% large, 3% huge, 0.3% ancient.
   */
  class TreeAgeRules {
    /**
     * @param roll 0..1 age roll (random mixed with grove/edge bias)
     * @param within 0..1 continuous variation inside the age class
     * @returns {{factor:number, ageClass:string}}
     */
    static ageFor(roll, within) {
      var r = MathUtils.clamp(roll, 0, 1.3);
      var w = MathUtils.clamp(within, 0, 1);
      if (r < 0.16) return { factor: 0.16 + w * 0.18, ageClass: "sapling" };
      if (r < 0.42) return { factor: 0.42 + w * 0.26, ageClass: "half" };
      if (r < 0.90) return { factor: 0.78 + w * 0.44, ageClass: "mature" };
      if (r < 0.985) return { factor: 1.30 + w * 0.35, ageClass: "large" };
      if (r < 1.12) return { factor: 1.80 + w * 0.50, ageClass: "huge" };
      /* Ancient giants: up to about twice the old maximum factor. */
      return { factor: 2.70 + w * 1.70, ageClass: "ancient" };
    }

    /**
     * Relative trunk thickness: saplings are slim, veterans massive.
     * Ancient giants keep thickening, but slower than their height
     * grows, so they read as towering old trees and not as barrels.
     */
    static trunkWidthFactor(factor) {
      if (factor < 1) return 0.55 + 0.45 * factor;
      if (factor <= 2.3) return 1 + (factor - 1) * 0.28;
      return 1.364 + (factor - 2.3) * 0.18;
    }

    /** Relative crown width: young crowns are small, old ones broad. */
    static crownFactor(factor) {
      if (factor < 1) return 0.68 + 0.32 * factor;
      if (factor <= 2.3) return 1 + (factor - 1) * 0.16;
      return 1.208 + (factor - 2.3) * 0.10;
    }

    /**
     * Felling hits scaled by size; saplings fall in 1-2 hits and an
     * ancient giant is a long job with the axe.
     */
    static hitsFor(factor, matureHits) {
      return Math.max(1, Math.round(
        matureHits * MathUtils.clamp(factor, 0.22, 4.4)));
    }

    /** Wood yield scaled by size; tiny saplings give almost none. */
    static woodFor(factor, matureWood) {
      if (factor < 0.25) return 0;
      if (factor < 0.42) return 1;
      return Math.max(1, Math.round(
        matureWood * MathUtils.clamp(factor * factor, 0.18, 8)));
    }
  }

  /**
   * How much ground a tree needs. Two trees never stand closer than the sum
   * of their radii: about 5.5 m between grown broadleaf trees, less between
   * young ones, pines and palms, and a wide clearing around an ancient
   * giant, whose crown shades everything under it.
   */
  class TreeSpacingRules {
    static radiusFor(height, kind) {
      var h = Math.min(height, 75);
      if (kind === "pine") return 0.7 + 0.125 * h;
      if (kind === "palm") return 0.6 + 0.09 * h;
      return 0.8 + 0.17 * h;
    }
  }

  /** Day/night clock rules. One game day lasts 20 real minutes. */
  class TimeSystem {
    static isNight(state) {
      return state.hour >= 19.2 || state.hour < 6.2;
    }

    static absoluteHours(state) {
      return (state.day - 1) * 24 + state.hour;
    }

    /** Advance time and return transition flags for presentation feedback. */
    static advance(state, dt) {
      var previousHour = state.hour;
      state.hour += dt * (24 / 1200);
      var newDay = false;
      if (state.hour >= 24) {
        state.hour -= 24;
        state.day++;
        newDay = true;
      }
      if (TimeSystem.isNight(state)) state.wasNight = true;
      var survivedNight = state.wasNight && previousHour < 6.5 && state.hour >= 6.5;
      if (survivedNight) state.wasNight = false;
      return { previousHour: previousHour, newDay: newDay, survivedNight: survivedNight };
    }

    /**
     * Jump to the next occurrence of `hour`. The day only changes when
     * midnight lies in between: after 24:00 advance() already counted it.
     */
    static skipToMorning(state, hour) {
      if (state.hour >= hour) state.day++;
      state.hour = hour;
      state.wasNight = false;
    }
  }

  /**
   * Survival rules for hunger, thirst, stamina, cold and health.
   * The caller supplies context (movement, shelter, fire) and turns the
   * returned flags into toasts/sound; this class never touches the DOM.
   */
  class SurvivalSystem {
    static tick(state, dt, context) {
      var clamp = MathUtils.clamp;
      var flags = {};
      // Already dead (e.g. from a fall): regeneration must not revive.
      if (state.health <= 0) return flags;

      state.hunger = clamp(state.hunger - dt * 0.045, 0, 100);
      var thirstRate = 0.052 +
        (state.hour > 10 && state.hour < 16.5 ? 0.022 : 0) +
        (state.speedNow > 0.4 ? 0.02 : 0) +
        (context.sprinting ? 0.032 : 0);
      state.thirst = clamp(state.thirst - dt * thirstRate, 0, 100);

      if (state.resting) {
        var restRate = (state.restingOn === "bed" || state.restingOn === "mat") ? 17 : 11;
        if (state.thirst < 20) restRate *= 0.55;
        state.stamina = clamp(state.stamina + dt * restRate, 0, 100);
        if (state.hunger > 40 && state.thirst > 40 && !state.cold) {
          state.health = clamp(state.health + dt *
            ((state.restingOn === "bed" || state.restingOn === "mat") ? 0.6 : 0.35), 0, 100);
        }
      } else if (state.speedNow <= 0.4 && !state.swimming && state.grounded && !context.climbing) {
        state.stamina = clamp(state.stamina +
          dt * 4.6 * (state.thirst < 20 ? 0.5 : 1), 0, 100);
      }

      state.cold = TimeSystem.isNight(state) && !context.nearFire && !context.sheltered;

      if (state.hunger <= 0) {
        state.health -= dt * 1.1;
        if (!state.announced.starve) {
          state.announced.starve = true;
          flags.starving = true;
        }
      } else if (state.hunger > 35) state.announced.starve = false;

      if (state.thirst <= 0) {
        state.health -= dt * 0.9;
        if (!state.announced.thirst) {
          state.announced.thirst = true;
          flags.thirsty = true;
        }
      } else if (state.thirst > 35) state.announced.thirst = false;

      if (state.cold) state.health -= dt * 0.42;
      if (state.resting && (state.cold || state.hunger <= 0 || state.thirst <= 0)) {
        flags.mustStandUp = true;
      }
      if (state.hunger > 68 && state.thirst > 55 && !state.cold) {
        state.health = clamp(state.health + dt * 0.8, 0, 100);
      }
      return flags;
    }
  }

  /**
   * Sea-life balance: real-world sizes and the two chance rules the
   * player asked for. Everything here is pure and unit-tested; the
   * presentation layer (sea-life.js, game-app.js) only feeds in how
   * many animals are actually visible near the bobber or the diver.
   *
   * Sizes are metres and deliberately life-size: a coconut gatherable
   * is about 28 cm long, so shells (3-9 cm), starfish (8-15 cm),
   * crabs (8-16 cm shell width) and the small fish (12-30 cm) all
   * read clearly smaller than the existing gatherables.
   */
  class SeaLifeRules {
    /**
     * Bite chance for one waiting window while fishing.
     * `visibleScore` weights the fish the player can actually see near
     * the bobber (closer fish count more; a school scores roughly
     * 3-6). No visible fish still leaves a real base chance, and a
     * visible school raises it substantially; the curve is monotonic
     * and capped below certainty.
     */
    static fishingChance(visibleScore) {
      var score = Math.max(0, Number(visibleScore) || 0);
      return Math.min(0.80, 0.12 + 0.68 * (1 - Math.exp(-score / 2.6)));
    }

    /**
     * Chance that one underwater search/pickup action finds something.
     * With a visible shell, starfish, crab or fish in reach the find
     * is very likely; searching bare seabed still has a small, clearly
     * lower, non-zero chance of turning up a hidden shell or starfish.
     */
    static diveFindChance(visibleCount) {
      var count = Math.max(0, Math.floor(Number(visibleCount) || 0));
      if (count <= 0) return 0.14;
      return Math.min(0.95, 0.84 + 0.04 * (count - 1));
    }

    /** Seconds of breath underwater before it runs out. */
    static breathSeconds() { return 30; }

    /**
     * Fill missing inventory/total fields of an older save with zero
     * (sea items, the sea total) without touching existing counts, so
     * migrating never loses or duplicates anything.
     */
    static migrateInventory(inv, totals) {
      var items = ["coconut", "apple", "berry", "wood", "stone",
        "fish", "crab", "starfish", "shell",
        "porcini", "chanterelle", "parasol", "russula", "flyAgaric",
        "daisy", "poppy", "cornflower", "buttercup", "lavender", "clover"];
      var outInv = {};
      items.forEach(function (type) {
        var raw = inv && typeof inv === "object" ? Number(inv[type]) : 0;
        outInv[type] = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
      });
      var outTotals = {};
      ["food", "wood", "stone", "eaten", "sea", "forage"].forEach(function (key) {
        var raw = totals && typeof totals === "object" ? Number(totals[key]) : 0;
        outTotals[key] = isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
      });
      return { inv: outInv, totals: outTotals };
    }
  }
  SeaLifeRules.SIZES = Object.freeze({
    coconut: Object.freeze([0.26, 0.30]),
    fish: Object.freeze([0.12, 0.30]),
    crab: Object.freeze([0.08, 0.16]),
    starfish: Object.freeze([0.08, 0.15]),
    shell: Object.freeze([0.03, 0.09])
  });
  SeaLifeRules.RESPAWN_HOURS = Object.freeze({
    fish: 1.5, crab: 2.5, starfish: 4, shell: 3
  });

  /**
   * Forage and placement rules: where things may lie, and what may be
   * eaten. Pure and unit-tested; world generation and the forage
   * streamer feed in the measured habitat values.
   *
   * - Fallen coconuts lie only directly under a palm crown (within
   *   the crown drip radius, a few metres from the trunk).
   * - Loose wood lies beside trees on the forest floor, weighted by
   *   forest density - not in the middle of a meadow.
   * - Mushrooms grow only in dense forest (high forest mask: shade,
   *   roots, moss and deadwood), never on meadow, beach or clearing.
   * - The fly agaric is poisonous: it can be picked and stored, but
   *   it is never food and the UI warns about it.
   */
  class ForageRules {
    /** Metres from a palm trunk a fallen coconut may lie. */
    static coconutDripRadius(palmScale) {
      return Math.min(3.0, Math.max(1.6, 1.5 * (palmScale || 1)));
    }
    static isUnderPalm(distance, palmScale) {
      return distance <= ForageRules.coconutDripRadius(palmScale);
    }
    /** Loose wood: beside a tree and/or on dense forest floor. */
    static isWoodSpot(distanceToTree, forestMask) {
      return distanceToTree <= 4.0 && forestMask >= 0.08 ||
        distanceToTree <= 2.2;
    }
    /** Mushrooms need dense forest shade. */
    static isMushroomHabitat(forestMask, moisture, slope) {
      return forestMask >= ForageRules.DENSE_FOREST &&
        moisture > -0.38 && slope < 0.78;
    }
    static isEdible(type) {
      return ["porcini", "chanterelle", "parasol", "russula"]
        .indexOf(type) >= 0;
    }
    static isPoisonous(type) { return type === "flyAgaric"; }
    static isMushroom(type) {
      return ForageRules.MUSHROOMS.indexOf(type) >= 0;
    }
    static isFlower(type) {
      return ForageRules.FLOWERS.indexOf(type) >= 0;
    }
  }
  ForageRules.DENSE_FOREST = 0.55;
  ForageRules.MUSHROOMS = Object.freeze(
    ["porcini", "chanterelle", "parasol", "russula", "flyAgaric"]);
  ForageRules.FLOWERS = Object.freeze(
    ["daisy", "poppy", "cornflower", "buttercup", "lavender", "clover"]);
  /* Life-size mushrooms: cap height roughly 5-20 cm per fruit body. */
  ForageRules.MUSHROOM_SIZE = Object.freeze([0.05, 0.20]);
  ForageRules.RESPAWN_HOURS = Object.freeze({ mushroom: 6, flower: 4 });

  /**
   * Palm habitat: palms grow only in the coastal beach band, never
   * inland among the other trees. The band is measured in metres
   * from the sea shoreline (not as a fraction of the island radius,
   * which put palms hundreds of metres inland on the big islands):
   * a short walk from the water, on low ground just above sea level,
   * on a gentle slope, and not on a lake shore or river bank deep
   * inland - only the sea coast counts as beach. River mouths inside
   * the band are fine as long as the trunk keeps clear of the channel.
   * World generation feeds in the measured spot values; every palm
   * placement path (groves, single trees, bank trees, starting beach,
   * regrowth) checks this one rule, and spots outside the band get a
   * local tree instead so forest density does not collapse.
   */
  class PalmHabitatRules {
    /**
     * @param spot {{shoreDistance:number, height:number, slope:number,
     *   inLake:boolean, riverDistance:number}} shoreDistance is metres
     *   inland from the sea shoreline (negative in the sea), height is
     *   metres above sea level.
     */
    static isHabitat(spot) {
      return spot.shoreDistance >= PalmHabitatRules.MIN_SHORE_DISTANCE &&
        spot.shoreDistance <= PalmHabitatRules.MAX_SHORE_DISTANCE &&
        spot.height >= PalmHabitatRules.MIN_HEIGHT &&
        spot.height <= PalmHabitatRules.MAX_HEIGHT &&
        spot.slope <= PalmHabitatRules.MAX_SLOPE &&
        !spot.inLake &&
        spot.riverDistance > PalmHabitatRules.MIN_RIVER_DISTANCE;
    }
    /**
     * The low coastal strip where other trees keep out, so palm groves
     * are not mixed into broadleaf/pine forest at the beach either.
     * Slightly wider and taller than the palm band itself: the forest
     * edge starts behind the palms. Cliff coasts above the height
     * limit keep their forest.
     */
    static isCoastalBand(shoreDistance, height) {
      return shoreDistance <= PalmHabitatRules.BAND_SHORE_DISTANCE &&
        height < PalmHabitatRules.BAND_MAX_HEIGHT;
    }
  }
  /* Metres inland from the sea shoreline a palm trunk may stand. */
  PalmHabitatRules.MIN_SHORE_DISTANCE = 3;
  PalmHabitatRules.MAX_SHORE_DISTANCE = 75;
  /* Metres above sea level: beach and low dune, never cliff top. */
  PalmHabitatRules.MIN_HEIGHT = 0.65;
  PalmHabitatRules.MAX_HEIGHT = 7;
  PalmHabitatRules.MAX_SLOPE = 0.6;
  PalmHabitatRules.MIN_RIVER_DISTANCE = 10;
  PalmHabitatRules.BAND_SHORE_DISTANCE = 82;
  PalmHabitatRules.BAND_MAX_HEIGHT = 8.5;

  /**
   * Drinking rules: fresh water (river, lake, well) can be drunk and
   * used to fill the vessel; seawater can do neither. The seawater
   * hint is attempt-only: merely approaching, wading, swimming or
   * diving in the sea must never produce it. That is why the two
   * decisions are separate pure functions:
   *
   * - contextAction() is what the proximity prompt may offer. In the
   *   sea it offers a neutral "drink" action while wading (nothing
   *   while swimming or diving, where the dive action wins), and it
   *   never returns the seawater hint itself.
   * - vesselOutcome() is what an explicit drink/fill attempt (key R,
   *   the inventory or build-panel vessel button) does. Only this
   *   attempt - or selecting the neutral context drink action - may
   *   surface the hint, once per attempt.
   *
   * Fresh water always wins over salt water (river mouths), a vessel
   * that still holds fresh water is drunk from even at sea, and
   * without a vessel the attempt stays a crafting attempt. The
   * caller feeds in the measured context and turns the result into
   * prompts, toasts and sound; this class never touches the DOM.
   */
  class DrinkRules {
    /**
     * @param ctx {{fresh:boolean, salt:boolean, swimming:boolean,
     *   diving:boolean, vesselOwned:boolean, vesselWater:number,
     *   thirst:number}}
     * @returns {"drink"|"fill"|"saltDrink"|null} the context action
     *   the prompt may offer, or null for no water action.
     */
    static contextAction(ctx) {
      if (ctx.fresh) {
        return ctx.thirst > 96 && ctx.vesselOwned && ctx.vesselWater < 3
          ? "fill" : "drink";
      }
      if (ctx.salt && !ctx.swimming && !ctx.diving) return "saltDrink";
      return null;
    }

    /**
     * @param ctx the contextAction() context plus {resting:boolean}
     * @returns {"fill"|"saltWater"|"drinkVessel"|"craftVessel"|"standUp"}
     *   "saltWater" means: show the seawater hint for this attempt.
     */
    static vesselOutcome(ctx) {
      if (ctx.resting) {
        return ctx.vesselOwned && ctx.vesselWater > 0
          ? "drinkVessel" : "standUp";
      }
      if (!ctx.vesselOwned) return "craftVessel";
      if (ctx.fresh && ctx.vesselWater < 3) return "fill";
      if (ctx.salt && !ctx.fresh && ctx.vesselWater <= 0) return "saltWater";
      return "drinkVessel";
    }
  }

  /**
   * Dug-pit rules: what a hole can become, decided only when the
   * player opens the pit menu and picks a choice - digging itself
   * never prompts about planting. A pit is open (menu state, maybe
   * deepened), planted with one fruit and covered, or a small seep
   * ("Wasserloch") that slowly refills. The seep is deliberately
   * weaker than a built well: at most three sips, refilling over
   * hours, while the well is unlimited.
   *
   * Fruit: an apple grows an apple tree (small after two days, fruit
   * after four, as before), berries a berry bush (fruit after two
   * days), and a coconut a palm - but only in the coastal palm
   * habitat, so planted palms obey the same beach-only rule as wild
   * ones. Planting consumes exactly one fruit.
   *
   * Digging for water deepens the pit (stages 1-3) and succeeds by
   * site: low, moist ground near a river or lake is good; high,
   * dry, steep or rocky ground is poor; at the beach the seep is
   * salt water and not drinkable. The caller feeds in the measured
   * site and a random roll and turns the outcome into the world.
   */
  class PitRules {
    /** Plantable fruits with growth and harvest timing. */
    static fruitInfo(type) {
      return PitRules.FRUITS[type] || null;
    }

    /**
     * Menu options for planting: one entry per fruit with the carried
     * count and, when disabled, the reason code ("none" = no fruit
     * carried, "palmHabitat" = coconut outside the beach band).
     */
    static fruitOptions(inv, palmHabitat) {
      return Object.keys(PitRules.FRUITS).map(function (type) {
        var count = Math.max(0, Math.floor(Number(inv && inv[type]) || 0));
        var reason = count <= 0 ? "none"
          : type === "coconut" && !palmHabitat ? "palmHabitat" : null;
        return { type: type, count: count, enabled: !reason, reason: reason };
      });
    }

    /**
     * Plant one fruit: consumes exactly one from the inventory on
     * success and nothing on failure.
     * @returns {{ok:boolean, reason:string|null}}
     */
    static plant(inv, type, palmHabitat) {
      var option = PitRules.fruitOptions(inv, palmHabitat)
        .filter(function (o) { return o.type === type; })[0];
      if (!option) return { ok: false, reason: "unknown" };
      if (!option.enabled) return { ok: false, reason: option.reason };
      inv[type] -= 1;
      return { ok: true, reason: null };
    }

    /**
     * Chance (0.03-0.92) that deepening a pit at this site reaches
     * groundwater. `depth` is the stage the pit reaches with this
     * attempt (2 or 3); deeper is better, but never certain.
     * @param site {{height:number, moisture:number, slope:number,
     *   freshDistance:number, shoreDistance:number, depth:number}}
     *   height/shoreDistance in metres, moisture about -1..1,
     *   freshDistance metres to the nearest river or lake shore.
     */
    static waterChance(site) {
      var clamp = MathUtils.clamp;
      var chance = 0.08;
      chance += clamp(site.moisture, -1, 1) * 0.18;
      var near = clamp(1 - site.freshDistance / 140, 0, 1);
      chance += 0.42 * Math.pow(near, 1.5);
      chance += 0.18 * clamp(1 - (site.height - 4) / 36, 0, 1);
      chance -= 0.15 * clamp((site.height - 40) / 60, 0, 1);
      chance -= 0.25 * clamp(site.slope / 0.65, 0, 1);
      chance += (clamp(site.depth, 1, PitRules.MAX_DEPTH) - 1) * 0.12;
      return clamp(chance, 0.03, 0.92);
    }

    /** True where groundwater would be brackish sea water. */
    static isSaltSite(site) {
      return site.shoreDistance < 30 && site.height < 3;
    }

    /**
     * Outcome of one water-digging attempt for a roll in [0, 1):
     * "fresh" seep, "salt" seep at the beach, or "dry" deeper hole.
     */
    static waterOutcome(site, roll) {
      if (roll >= PitRules.waterChance(site)) return "dry";
      return PitRules.isSaltSite(site) ? "salt" : "fresh";
    }

    /** Seep water (sips) after refilling for `hours`, capped. */
    static refill(amount, hours) {
      return MathUtils.clamp(
        amount + Math.max(0, hours) * PitRules.REFILL_PER_HOUR,
        0, PitRules.WATER_CAPACITY);
    }

    /**
     * Save entry for one pit. The first four fields are the old
     * format ([x, z, plantedAt, lastHarvest]); fruit, depth, seep
     * water and its refill timestamp follow, so older builds ignore
     * the tail and older saves migrate through migrateHole().
     */
    static serializeHole(hole) {
      return [hole.x, hole.z,
        hole.plantedAt == null ? null : hole.plantedAt,
        hole.lastHarvest || 0,
        hole.fruit || null,
        hole.depth || 1,
        hole.water == null ? null : hole.water,
        hole.waterAt || 0];
    }

    /**
     * Read a save entry of any age into pit state, or null when the
     * entry is unusable. Old open pits migrate to the menu state
     * (depth 1, no fruit, no water); old planted pits are apple
     * trees, the only fruit that could be planted then.
     */
    static migrateHole(entry) {
      if (!Array.isArray(entry) ||
          !isFinite(entry[0]) || !isFinite(entry[1])) return null;
      var plantedAt = entry[2] == null || !isFinite(entry[2])
        ? null : Math.max(0, entry[2]);
      var fruit = PitRules.FRUITS[entry[4]] ? entry[4]
        : plantedAt != null ? "apple" : null;
      var water = plantedAt == null && isFinite(entry[6])
        ? MathUtils.clamp(entry[6], 0, PitRules.WATER_CAPACITY) : null;
      return {
        x: entry[0], z: entry[1],
        plantedAt: plantedAt,
        lastHarvest: isFinite(entry[3]) ? Math.max(0, entry[3]) : 0,
        fruit: fruit,
        depth: Math.floor(MathUtils.clamp(
          isFinite(entry[5]) ? entry[5] : 1, 1, PitRules.MAX_DEPTH)),
        water: water,
        waterAt: isFinite(entry[7]) ? Math.max(0, entry[7]) : 0
      };
    }
  }
  PitRules.MAX_DEPTH = 3;
  /* Sips a seep holds at most; one sip is one drink or one vessel sip. */
  PitRules.WATER_CAPACITY = 3;
  /* One sip every three game hours: a full seep takes nine hours. */
  PitRules.REFILL_PER_HOUR = 1 / 3;
  PitRules.FRUITS = Object.freeze({
    apple: Object.freeze({
      plantLabel: "Apfel", treeLabel: "Apfelbaum", ownLabel: "Dein Apfelbaum", pronoun: "er",
      sproutDays: 0.4, matureDays: 4, harvest: 3, regrowHours: 24
    }),
    berry: Object.freeze({
      plantLabel: "Beeren", treeLabel: "Beerenstrauch", ownLabel: "Dein Beerenstrauch", pronoun: "er",
      sproutDays: 0.4, matureDays: 2, harvest: 3, regrowHours: 24
    }),
    coconut: Object.freeze({
      plantLabel: "Kokosnuss", treeLabel: "Palme", ownLabel: "Deine Palme", pronoun: "sie",
      sproutDays: 1, matureDays: 6, harvest: 2, regrowHours: 48
    })
  });

  /**
   * Factory for the serializable player/game state. Transient interaction
   * references (nearNode etc.) are kept here for the presentation layer but
   * are never written to the save file.
   */
  class GameState {
    static create(spawn, groundY) {
      return {
        mode: "menu",
        px: spawn.x, pz: spawn.z, py: groundY, vy: 0, grounded: true,
        face: Math.PI, yaw: 0, pitch: 0.34,
        health: 100, hunger: 85, thirst: 85, stamina: 100,
        resting: false, restingOn: null, restY: 0,
        vessel: { owned: false, water: 0 },
        inv: { coconut: 0, apple: 0, berry: 0, wood: 0, stone: 0,
               fish: 0, crab: 0, starfish: 0, shell: 0,
               porcini: 0, chanterelle: 0, parasol: 0, russula: 0,
               flyAgaric: 0, daisy: 0, poppy: 0, cornflower: 0,
               buttercup: 0, lavender: 0, clover: 0 },
        totals: { food: 0, wood: 0, stone: 0, eaten: 0, sea: 0, forage: 0 },
        hour: 7.5, day: 1, wasNight: false, cold: false, swimming: false,
        diving: false, breath: 100,
        speedNow: 0, playTime: 0, menuAngle: 0.6,
        // Starting tools: axe, shovel and hammer are all on the belt
        // from the beginning; crafting them again is never required.
        tools: { axe: true, shovel: true, hammer: true, rod: false, equipped: "axe" },

        nearNode: null, nearHut: null, nearAction: null, nearTree: null,
        nearHole: null, nearSleep: null, nearCabinet: null, nearBoulder: null,
        buildOpen: false, buildKind: "fire", sleeping: false,
        inventoryOpen: false, planVisible: true,
        announced: {}
      };
    }
  }

  InselAdventure.MathUtils = MathUtils;
  InselAdventure.SeededRandom = SeededRandom;
  InselAdventure.GameConfig = GameConfig;
  InselAdventure.Catalogs = Catalogs;
  InselAdventure.Inventory = Inventory;
  InselAdventure.ToolBelt = ToolBelt;
  InselAdventure.CabinetStorage = CabinetStorage;
  InselAdventure.BoulderRules = BoulderRules;
  InselAdventure.TreeAgeRules = TreeAgeRules;
  InselAdventure.TreeSpacingRules = TreeSpacingRules;
  InselAdventure.TimeSystem = TimeSystem;
  InselAdventure.SurvivalSystem = SurvivalSystem;
  InselAdventure.SeaLifeRules = SeaLifeRules;
  InselAdventure.ForageRules = ForageRules;
  InselAdventure.PalmHabitatRules = PalmHabitatRules;
  InselAdventure.DrinkRules = DrinkRules;
  InselAdventure.PitRules = PitRules;
  InselAdventure.GameState = GameState;

  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure;
})(typeof window !== "undefined" ? window : globalThis);
