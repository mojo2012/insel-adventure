/**
 * Insel Adventure - the things of the game: the data of data/ and the texts of
 * lang/ put together in Catalogs, with the classes of entities/ among the buildings.
 *
 * Whoever needs an item, tool, recipe or building asks here and gets one object
 * with its numbers and its names. How to add one: a line in the data file and one
 * under the same key in every language; its icon is in inventory-panel.js. A new
 * building is a class in entities/, a new piece of a base one in pieces/; both need a
 * model, see README.md.
 */
(function (global) {
  "use strict";

  /** @type {GameParts} */
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.items)) {
    require("./data/items.js");
    require("./data/tools.js");
    require("./data/recipes.js");
    require("./texts.js");
    require("./entities/mat.js");
    require("./entities/bed.js");
    require("./entities/chest.js");
    require("./entities/cabinet.js");
    require("./entities/campfire.js");
    require("./entities/well.js");
    require("./entities/fish-trap.js");
    require("./entities/hut.js");
    require("./entities/house.js");
    require("./entities/furnace.js");
    require("./entities/kiln.js");
    require("./entities/forge.js");
    require("./entities/smokehouse.js");
    require("./entities/salt-pan.js");
    require("./entities/hole.js");
    require("./entities/ladder.js");
    require("./entities/rope.js");
    require("./pieces/foundation.js");
    require("./pieces/wall.js");
    require("./pieces/window.js");
    require("./pieces/doorway.js");
    require("./pieces/door.js");
    require("./pieces/half-wall.js");
    require("./pieces/floor.js");
    require("./pieces/stairs.js");
    require("./pieces/steps.js");
    require("./pieces/roof.js");
    require("./pieces/roof-corner.js");
    require("./pieces/gable.js");
  }

  /** Every entry of a table with its texts. An unknown text is left out here and found by the test. */
  function joined(table, texts, defaults) {
    var out = {};
    Object.keys(table).forEach(function (key) {
      out[key] = Object.freeze(Object.assign({}, defaults, table[key], texts[key]));
    });
    return Object.freeze(out);
  }
  /** The entries of a table a test picks, in the order of the file. */
  function pick(table, test) {
    return Object.freeze(Object.keys(table).filter(function (key) { return test(table[key]); }));
  }

  /** Fails when a class has no text its abilities ask for. @param {any} kinds its list @param {any} Kind @param {string} group @param {any} words */
  function worded(kinds, Kind, group, words) {
    kinds.texts(Kind).forEach(function (/** @type {string} */ name) {
      if (!words || !words[name]) throw new Error("Thing \"" + Kind.id + "\": the text \"" + name + "\" is missing under " + group + "." + Kind.id + " in the language file.");
    });
  }
  /** The classes of things that can be built, as entries of the building book; the texts their abilities ask for have to be there. */
  function built(/** @type {any[]} */ kinds, /** @type {Record<string, any>} */ texts) {
    var /** @type {Record<string, any>} */ out = {}, { BuildPlan, Placement } = InselAdventure.Abilities, of = InselAdventure.Entities.settings;
    kinds.forEach(function (Kind) {
      worded(InselAdventure.Entities, Kind, "buildings", texts[Kind.id]);
      if (of(Kind.id, BuildPlan)) out[Kind.id] = Object.assign({}, of(Kind.id, Placement), of(Kind.id, BuildPlan));
    });
    return out;
  }

  function build(data, texts) {
    var items = joined(data.items, texts.items, { give: 1, respawn: 0 });
    var tools = joined(data.tools, texts.tools), recipes = joined(data.recipes, texts.recipes), 
      buildings = joined(built(InselAdventure.Entities.all(), texts.buildings), texts.buildings);
    var all = function () { return true; };
    /* Every class of things, also what is not in the building book. */
    var /** @type {Record<string, any>} */ things = {};
    InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) { things[Kind.id] = /** @type {any} */ (buildings)[Kind.id] || Object.freeze(texts.buildings[Kind.id]); });
    /* What is made where: { forge: { makes: ["ironBar", ...] } }. */
    var /** @type {Record<string, any>} */ workshops = {}, Workshop = InselAdventure.Abilities.Workshop;
    Workshop.kinds().forEach(function (/** @type {string} */ id) { workshops[id] = InselAdventure.Entities.settings(id, Workshop); });
    /* The pieces of a base with their names, in the order of the building book. */
    var /** @type {Record<string, any>} */ pieces = {}, Pieces = InselAdventure.Pieces;
    Pieces.all().forEach(function (/** @type {any} */ Kind) {
      worded(Pieces, Kind, "pieces", texts.pieces[Kind.id]);
      pieces[Kind.id] = Object.freeze(Object.assign({}, Pieces.settings(Kind.id, InselAdventure.PieceAbilities.PartPlan), texts.pieces[Kind.id]));
    });
    /* What the player reads about ladders and ropes that are put up. */
    var Gears = InselAdventure.Gears;
    Gears.all().forEach(function (/** @type {any} */ Kind) { worded(Gears, Kind, "gear", texts.gear[Kind.id]); });
    return Object.freeze({
      items: items,
      eatOrder: Object.freeze(data.eatOrder),
      tools: tools,
      toolOrder: pick(tools, all),
      foundTools: pick(tools, function (tool) { return tool.found; }),
      recipes: recipes,
      recipeOrder: pick(recipes, all),
      buildings: buildings,
      things: Object.freeze(things),
      buildOrder: pick(buildings, function (building) { return !building.old; }),
      workshops: Object.freeze(workshops),
      pieces: Object.freeze(pieces),
      gear: Object.freeze(texts.gear),
      /* Words about being at a fire or workshop, and those every recipe may use. */
      places: Object.freeze(texts.places),
      work: Object.freeze(texts.work),
      vesselCraftTime: data.vesselCraftTime
    });
  }

  InselAdventure.Catalogs = build(InselAdventure.GameData, InselAdventure.Texts.words);
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Catalogs;
})(typeof window !== "undefined" ? window : globalThis);
