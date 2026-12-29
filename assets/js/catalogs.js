/**
 * Insel Adventure - the things of the game: the data of data/ and the texts of
 * lang/ put together in Catalogs, with the classes of entities/, tools/, items/, animals/, wilds/, sites/, fixtures/, goals/ and relics/.
 *
 * Whoever needs an item, tool, recipe or building asks here and gets one object
 * with its numbers and its names. A new item is a class in items/ and needs its texts in
 * every language and an icon in inventory-panel.js. A new building is a class in entities/,
 * a new piece of a base one in pieces/, a new tool one in tools/, a new animal one in animals/; they need a model, see
 * README.md.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.itemOrder)) {
        require("./data/items.js");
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
        require("./tools/axe.js");
        require("./tools/shovel.js");
        require("./tools/hammer.js");
        require("./tools/rod.js");
        require("./tools/knife.js");
        require("./tools/saw.js");
        require("./tools/bow.js");
        require("./tools/spear.js");
        require("./tools/sickle.js");
        require("./tools/trowel.js");
        require("./tools/machete.js");
        require("./tools/bandsaw.js");
        require("./tools/hoe.js");
        require("./tools/scythe.js");
        require("./tools/net.js");
        require("./tools/pickaxe.js");
        require("./items/fruit.js");
        require("./items/mushrooms.js");
        require("./items/flowers.js");
        require("./items/catch.js");
        require("./items/materials.js");
        require("./items/ores.js");
        require("./items/crafted.js");
        require("./items/smelted.js");
        require("./items/grain.js");
        require("./items/preserved.js");
        require("./items/dishes.js");
        require("./animals/iguana.js");
        require("./animals/boar.js");
        require("./animals/monkey.js");
        require("./animals/deer.js");
        require("./animals/horse.js");
        require("./animals/diplodocus.js");
        require("./animals/macaw.js");
        require("./animals/shark.js");
        require("./animals/manta.js");
        require("./animals/turtle.js");
        require("./animals/fish.js");
        require("./animals/crab.js");
        require("./animals/butterfly.js");
        require("./animals/frog.js");
        require("./animals/songbird.js");
        require("./wilds/mushrooms.js");
        require("./wilds/flowers.js");
        require("./wilds/shore.js");
        require("./wilds/piles.js");
        require("./wilds/stands.js");
        require("./wilds/trees-leafy.js");
        require("./wilds/trees-conifers.js");
        require("./wilds/trees-palms.js");
        require("./wilds/trees-fruit.js");
        require("./wilds/stones.js");
        require("./wilds/trunks.js");
        require("./data/world.js");
        require("./data/caves.js");
        require("./sites/cliff.js");
        require("./sites/caves.js");
        require("./sites/sun-people.js");
        require("./sites/woods.js");
        require("./sites/coast.js");
        require("./sites/st-barbara.js");
        require("./sites/fire-mountain.js");
        require("./sites/albatros.js");
        require("./sites/aurora.js");
        require("./fixtures/sun-people.js");
        require("./fixtures/st-barbara.js");
        require("./goals/first-days.js");
        require("./goals/settling.js");
        require("./goals/exploring.js");
        require("./goals/milestones.js");
        require("./relics/cliff.js");
        require("./relics/caves.js");
        require("./relics/mine.js");
        require("./relics/sun-people.js");
        require("./relics/village.js");
        require("./relics/morgenstern.js");
        require("./relics/settlement.js");
        require("./relics/colliery.js");
        require("./relics/fire-mountain.js");
        require("./relics/woods.js");
        require("./relics/albatros.js");
        require("./relics/aurora.js");
    }

    /** Every entry of a table with its texts. An unknown text is left out here and found by the test. */
    function joined(table, texts, defaults) {
        const out = {};
        Object.keys(table).forEach(function (key) {
            out[key] = Object.freeze(Object.assign({}, defaults, table[key], texts[key]));
        });
        return Object.freeze(out);
    }
    /** The entries of a table a test picks, in the order of the file. */
    function pick(table, test) {
        return Object.freeze(Object.keys(table).filter(function (key) {
            return test(table[key]);
        }));
    }

    /** Fails when a class has no text its abilities ask for. @param {any} kinds its list @param {any} Kind @param {string} group @param {any} words */
    function worded(kinds, Kind, group, words) {
        kinds.texts(Kind).forEach(function (/** @type {string} */ name) {
            if (!words || !words[name]) {
                throw new Error("Thing \"" + Kind.id + "\": the text \"" + name + "\" is missing under " + group + "." + Kind.id + " in the language file.");
            }
        });
    }
    /** The classes of things that can be built, as entries of the building book; the texts their abilities ask for have to be there. */
    function built(/** @type {any[]} */ kinds, /** @type {Record<string, any>} */ texts) {
        const /** @type {Record<string, any>} */ out = {}, { BuildPlan, Placement } = InselAdventure.Abilities, of = InselAdventure.Entities.settings;
        kinds.forEach(function (Kind) {
            worded(InselAdventure.Entities, Kind, "buildings", texts[Kind.id]);
            if (of(Kind.id, BuildPlan)) {
                out[Kind.id] = Object.assign({}, of(Kind.id, Placement), of(Kind.id, BuildPlan));
            }
        });
        return out;
    }

    /** The names in the order of the list, those it leaves out at the end. @param {string[]} list @param {string[]} names @param {string} where */
    function ordered(list, names, where) {
        list.forEach(function (name) {
            if (names.indexOf(name) < 0) {
                throw new Error(where + " in data/items.js: there is no \"" + name + "\".");
            }
        });
        return list.concat(names.filter(function (name) {
            return list.indexOf(name) < 0;
        }));
    }
    /**
     * What the classes of items/ say: { items: their tab, recipes: what they are made of }, each in the
     * order of the inventory and the building book. Fails when a text is missing or a recipe asks for
     * something that does not exist.
     * @param {any} data @param {any} texts
     */
    function carried(data, texts) {
        const { Items, ItemAbilities: { Recipe, Used } } = InselAdventure, /** @type {Record<string, any>} */ items = {}, /** @type {Record<string, any>} */ recipes = {};
        function named(/** @type {(Kind: any) => any} */ test) {
            return Items.all().filter(test).map(function (/** @type {any} */ Kind) {
                return Kind.id;
            });
        }
        const all = named(function () {
                return true;
            }), made = named(function (Kind) {
                return Items.settings(Kind.id, Recipe);
            });
        ordered(data.itemOrder, all, "itemOrder").forEach(function (id) {
            const Kind = Items.get(id);
            worded(Items, Kind, "items", texts.items[id]);
            if (Kind.abilities.filter(function (/** @type {any} */ a) {
                return a instanceof Used;
            }).length > 1) {
                throw new Error("Thing \"" + id + "\": there is only one button in the inventory, so it can have only one use.");
            }
            items[id] = { category: Kind.category };
        });
        ordered(data.recipeOrder, made, "recipeOrder").forEach(function (id) {
            const recipe = recipes[id] = Items.settings(id, Recipe), who = "Thing \"" + id + "\": Recipe";
            function there(/** @type {string} */ field, /** @type {string[]} */ names, /** @type {string[]} */ known, /** @type {string} */ what) {
                names.forEach(function (name) {
                    if (known.indexOf(name) < 0) {
                        throw new Error(who + "." + field + ": there is no " + what + " \"" + name + "\".");
                    }
                });
            }
            ["cost", "altCost", "bonus"].forEach(function (field) {
                there(field, Object.keys(recipe[field] || {}), all, "item");
            });
            there("fuel", recipe.fuel || [], all, "item");
            there("using", recipe.using ? [recipe.using] : [], all, "item");
            there("proves", recipe.proves || [], made, "recipe");
            there("leadsTo", recipe.leadsTo ? [recipe.leadsTo] : [], made, "recipe");
            there("at", recipe.at || [], Object.keys(texts.places), "place");
            Recipe.said.forEach(function (/** @type {string} */ name) {
                if (!(texts.recipes[id] || {})[name]) {
                    throw new Error("Thing \"" + id + "\": the text \"" + name + "\" is missing under recipes." + id + " in the language file.");
                }
            });
        });
        return { items: items, recipes: recipes, eaten: ordered(data.eatOrder, named(function (Kind) {
            return Items.settings(Kind.id, InselAdventure.ItemAbilities.Food);
        }), "eatOrder") };
    }

    function build(data, texts) {
        const things = carried(data, texts), items = joined(things.items, texts.items);
        /* The tools in the order of the belt, with what they cost and their names. */
        const /** @type {Record<string, any>} */ made = {}, Tools = InselAdventure.Tools, Craft = InselAdventure.ToolAbilities.Craft;
        Tools.all().forEach(function (/** @type {any} */ Kind) {
            worded(Tools, Kind, "tools", texts.tools[Kind.id]);
            made[Kind.id] = Tools.settings(Kind.id, Craft);
            if (!made[Kind.id]) {
                throw new Error("Thing \"" + Kind.id + "\": a tool needs the ability Craft, which says what it is made of.");
            }
        });
        InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) {
            ((InselAdventure.Entities.settings(Kind.id, InselAdventure.Abilities.BuildPlan) || {}).tools || []).forEach(function (/** @type {string} */ type) {
                if (!made[type]) {
                    throw new Error("Thing \"" + Kind.id + "\": there is no tool \"" + type + "\" to build it with.");
                }
            });
        });
        const tools = joined(made, texts.tools), recipes = joined(things.recipes, texts.recipes),
            buildings = joined(built(InselAdventure.Entities.all(), texts.buildings), texts.buildings);
        const all = function () {
            return true;
        };
        /* Every class of things, also what is not in the building book. */
        const /** @type {Record<string, any>} */ standing = {};
        InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) {
            standing[Kind.id] = /** @type {any} */ (buildings)[Kind.id] || Object.freeze(texts.buildings[Kind.id]);
        });
        /* What is made where: { forge: { makes: ["ironBar", ...] } }. */
        const /** @type {Record<string, any>} */ workshops = {}, Workshop = InselAdventure.Abilities.Workshop;
        Workshop.kinds().forEach(function (/** @type {string} */ id) {
            workshops[id] = InselAdventure.Entities.settings(id, Workshop);
        });
        /* The pieces of a base with their names, in the order of the building book. */
        const /** @type {Record<string, any>} */ pieces = {}, Pieces = InselAdventure.Pieces;
        Pieces.all().forEach(function (/** @type {any} */ Kind) {
            worded(Pieces, Kind, "pieces", texts.pieces[Kind.id]);
            pieces[Kind.id] = Object.freeze(Object.assign({}, Pieces.settings(Kind.id, InselAdventure.PieceAbilities.PartPlan), texts.pieces[Kind.id]));
        });
        /* What the player reads about ladders and ropes that are put up. */
        const Gears = InselAdventure.Gears;
        Gears.all().forEach(function (/** @type {any} */ Kind) {
            worded(Gears, Kind, "gear", texts.gear[Kind.id]);
        });
        /* What the player reads about the animals. */
        const Animals = InselAdventure.Animals;
        Animals.all().forEach(function (/** @type {any} */ Kind) {
            worded(Animals, Kind, "animals", texts.animals[Kind.id]);
            if (!texts.animals[Kind.id].label) {
                throw new Error("Thing \"" + Kind.id + "\": the text \"label\" is missing under animals." + Kind.id + " in the language file.");
            }
        });
        /* What the player reads about what grows and lies there, and what can be sown. */
        const { Wilds, WildAbilities: { Gives, OnFields, Crumbles, Vein } } = InselAdventure, { Items, ItemAbilities: { Seed } } = InselAdventure;
        Wilds.all().forEach(function (/** @type {any} */ Kind) {
            const gives = Wilds.settings(Kind.id, Gives);
            worded(Wilds, Kind, "wilds", texts.wilds[Kind.id]);
            if (!gives && (Wilds.ability(Kind.id, Crumbles) || Wilds.ability(Kind.id, Vein))) {
                throw new Error("Thing \"" + Kind.id + "\": what Crumbles or is a Vein needs the ability Gives, which says what comes out of it.");
            }
            if (gives && !(gives.item in items)) {
                throw new Error("Thing \"" + Kind.id + "\": Gives.item: there is no item \"" + gives.item + "\".");
            }
        });
        Items.all().forEach(function (/** @type {any} */ Kind) {
            const seed = Items.settings(Kind.id, Seed);
            if (seed && !Wilds.settings(seed.grows, OnFields)) {
                throw new Error("Thing \"" + Kind.id + "\": Seed.grows: nothing called \"" + seed.grows + "\" grows OnFields.");
            }
        });
        /* The places of the island and what is written about them on the map. */
        const { Sites, SiteAbilities: { Hollow } } = InselAdventure, looks = Sites.looks(data.world.places), world = data.world;
        world.sights.forEach(function (/** @type {any} */ sight) {
            looks[sight.id] = { sign: sight.sign, tip: sight.tip, known: !!sight.known };
        });
        Object.keys(world.numbered).forEach(function (list) {
            const named = world.numbered[list], many = Math.min(world[list].length, named.first || Infinity);
            for (let i = 1; i <= many; i++) {
                looks[named.id + i] = { sign: named.sign, tip: named.tip };
            }
        });
        const places = Sites.named(data.world.places).map(function (/** @type {any} */ one) {
            const hollow = Sites.settings(one.entry.kind, Hollow), plan = hollow && (one.entry.room || hollow.plan);
            if (hollow && !data.caves[plan]) {
                throw new Error("places in data/world.js: \"" + one.id + "\" needs a room, one of " + Object.keys(data.caves).join(", ") + ".");
            }
            return one.id;
        });
        Object.keys(looks).forEach(function (id) {
            [["names", id], ["titles", id], ["tips", looks[id].tip]].forEach(function (/** @type {any} */ one) {
                if (!texts.ui.sights[one[0]][one[1]]) {
                    throw new Error("Place \"" + id + "\": the text \"" + one[1] + "\" is missing under ui.sights." + one[0] + " in the language file.");
                }
            });
        });
        /* What moves in the places, and what is written about it. */
        const { Fixtures, FixtureAbilities: { Opened, GivesWay, TakesKeys, RollsOnRails, Ridden } } = InselAdventure, { Railway } = InselAdventure.SiteAbilities;
        Fixtures.all().forEach(function (/** @type {any} */ Kind) {
            worded(Fixtures, Kind, "fixtures", texts.fixtures[Kind.id]);
            if (!Fixtures.ability(Kind.id, Opened) !== !Fixtures.ability(Kind.id, GivesWay)) {
                throw new Error("Thing \"" + Kind.id + "\": what bars the way needs both, how it is opened (TakesKeys, ClearedWithPick, OpenedByFires) and what it does then (Sinks, Vanishes).");
            }
        });
        Sites.all().forEach(function (/** @type {any} */ Kind) {
            const rails = Sites.settings(Kind.id, Railway), who = "Thing \"" + Kind.id + "\": Railway.";
            if (rails && !(Fixtures.ability(rails.lorry, RollsOnRails) && Fixtures.ability(rails.lorry, Ridden) && Fixtures.get(rails.lorry).model)) {
                throw new Error(who + "lorry: \"" + rails.lorry + "\" is nothing with a model that RollsOnRails and is Ridden.");
            }
            if (rails && rails.shut && !Fixtures.ability(rails.shut.by, Opened)) {
                throw new Error(who + "shut.by: there is nothing called \"" + rails.shut.by + "\" that can be opened.");
            }
        });
        /* What there is to do, and what the logbook says about it. */
        const Goals = InselAdventure.Goals;
        Goals.all().forEach(function (/** @type {any} */ Kind) {
            worded(Goals, Kind, "goals", texts.goals[Kind.id]);
        });
        const Milestones = InselAdventure.Milestones;
        Milestones.all().forEach(function (/** @type {any} */ Kind) {
            worded(Milestones, Kind, "milestones", texts.milestones[Kind.id]);
            if (!(texts.milestones[Kind.id] || {}).text) {
                throw new Error("Milestone \"" + Kind.id + "\": the text is missing under milestones." + Kind.id + " in the language file.");
            }
        });
        InselAdventure.Animals.all().forEach(function (/** @type {any} */ Kind) {
            Kind.abilities.forEach(function (/** @type {any} */ ability) {
                const id = ability.settings.milestone;
                if (id && !Milestones.get(id)) {
                    throw new Error("Animal \"" + Kind.id + "\": there is no milestone \"" + id + "\".");
                }
            });
        });
        Goals.check((/** @type {string} */ item) => item in items, (/** @type {string} */ recipe) => recipe in recipes, texts.goals);
        /* What there is to find, and what is written about it. */
        const { Relics, RelicAbilities: { Tells, Holds, IsTool, OpensGate } } = InselAdventure;
        Relics.all().forEach(function (/** @type {any} */ Kind) {
            const who = "Thing \"" + Kind.id + "\": ", holds = Relics.settings(Kind.id, Holds), tool = Relics.settings(Kind.id, IsTool);
            worded(Relics, Kind, "relics", texts.relics[Kind.id]);
            if (!holds && !Relics.ability(Kind.id, Tells)) {
                throw new Error(who + "a find needs the ability Tells or Holds, else there is nothing in it for the player.");
            }
            if (places.indexOf(Kind.place) < 0) {
                throw new Error(who + "there is no place \"" + Kind.place + "\" in data/world.js. There are: " + places.join(", ") + ".");
            }
            Object.keys(holds ? holds.items : {}).forEach(function (item) {
                if (!(item in items)) {
                    throw new Error(who + "Holds.items: there is no item \"" + item + "\".");
                }
            });
            const opens = Relics.settings(Kind.id, OpensGate);
            if (opens && !Fixtures.ability(opens.gate, TakesKeys)) {
                throw new Error(who + "OpensGate.gate: there is nothing called \"" + opens.gate + "\" that TakesKeys.");
            }
            if (tool && !(tool.tool in tools)) {
                throw new Error(who + "IsTool.tool: there is no tool \"" + tool.tool + "\".");
            }
        });
        return Object.freeze({
            items: items,
            eatOrder: Object.freeze(things.eaten),
            tools: tools,
            toolOrder: pick(tools, all),
            foundTools: pick(tools, function (tool) {
                return tool.found;
            }),
            recipes: recipes,
            recipeOrder: pick(recipes, all),
            buildings: buildings,
            things: Object.freeze(standing),
            buildOrder: pick(buildings, function (building) {
                return !building.old;
            }),
            workshops: Object.freeze(workshops),
            pieces: Object.freeze(pieces),
            gear: Object.freeze(texts.gear),
            animals: Object.freeze(texts.animals),
            wilds: Object.freeze(texts.wilds),
            fixtures: Object.freeze(texts.fixtures),
            goals: Object.freeze(texts.goals),
            milestones: Object.freeze(texts.milestones),
            relics: Object.freeze(texts.relics),
            /* Sign and explanation of everything that can be discovered. */
            sights: Object.freeze(looks),
            /* Words about being at a fire or workshop, and those every recipe may use. */
            places: Object.freeze(texts.places),
            work: Object.freeze(texts.work),
            vessel: Object.freeze(data.vessel)
        });
    }

    InselAdventure.Catalogs = build(InselAdventure.GameData, InselAdventure.Texts.words);
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Catalogs;
    }
})(typeof window !== "undefined" ? window : globalThis);
