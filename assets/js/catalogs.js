/**
 * Insel Adventure - the things of the game: the data of data/ and the texts of
 * lang/ put together in Catalogs.
 *
 * Whoever needs an item, tool, recipe or building asks here and gets one object
 * with its numbers and its names. How to add one: a line in the data file and one
 * under the same key in every language; its icon is in inventory-panel.js. A new
 * building also needs its model, see workshops.js and game-app.js.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  if (typeof require === "function" && !InselAdventure.GameData) {
    require("./data/items.js");
    require("./data/tools.js");
    require("./data/recipes.js");
    require("./data/buildings.js");
    require("./lang/de.js");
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

  function build(data, texts) {
    var items = joined(data.items, texts.items, { give: 1, respawn: 0 });
    var tools = joined(data.tools, texts.tools), recipes = joined(data.recipes, texts.recipes), buildings = joined(data.buildings, texts.buildings);
    var all = function () { return true; };
    return Object.freeze({
      items: items,
      eatOrder: Object.freeze(data.eatOrder),
      tools: tools,
      toolOrder: pick(tools, all),
      foundTools: pick(tools, function (tool) { return tool.found; }),
      recipes: recipes,
      recipeOrder: pick(recipes, all),
      buildings: buildings,
      buildOrder: pick(buildings, function (building) { return !building.old; }),
      workshops: Object.freeze(data.workshops),
      /* Words about being at a fire or workshop, and those every recipe may use. */
      places: Object.freeze(texts.places),
      work: Object.freeze(texts.work),
      vesselCraftTime: data.vesselCraftTime
    });
  }

  /** "{count} Fackeln fertig!" with { count: 2 }: the text with everything in braces filled in. */
  InselAdventure.fillText = function (text, values) {
    return text.replace(/\{(\w+)\}/g, function (all, name) { return values[name] == null ? all : values[name]; });
  };
  InselAdventure.Catalogs = build(InselAdventure.GameData, InselAdventure.Languages.de);
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.Catalogs;
})(typeof window !== "undefined" ? window : globalThis);
