/**
 * Insel Adventure - the choice menu (G) and the pit menu: everything that can be
 * done at this spot.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            palmHabitatAt, tallGrass, ITEMS, S, parts, craftContext,
            initAudio, ICONS, closeOtherDialogs, dialogsChanged, costText,
            equipTool, nearCampfire, craftItem, fuelText, toast, openBuildTab, partName, toggleDoor, openPartMenu, rockFaceHere, mineRock, pruneLeft,
            pruneBranches, isPlantedAppleHole, plantedAppleTree, applesLeft, appleReserve, shakeAppleTree, fishing, actionBusy, absHours,
            barkStripsLeft, cutReed, tallGrassAhead, cutTallGrass, cutBark, isGiantTree, chopTree, digSpot,
            digBlockReason, digHole, pitSite, plantFruit, digForWater, fillInPit, openSleepMenu, drinkDirect, fillVessel
        } = game;
        const { WildAbilities: { Peels, Shaken, treeCan } } = InselAdventure;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Choice menu =================
           Several things to do in one place: at a dug pit, at a tree or, with G,
           wherever there is more than one action. While it is open
           the player stands still: movement keys are ignored, Esc/E, the
           close button, tapping outside or "Abbrechen" leave everything as
           it is, and number keys pick an enabled choice on desktop. */
        let choiceMenuIsOpen = false;
        let menuChoices = [];
        /* All entries of the open choice but the one that only leaves; with a finger or a
           gamepad they stand on the four buttons (four-buttons.js) and no panel opens. */
        let /** @type {any[]} */ entries = [], onButtons = false;
        /** Making one thing here as a choice, or what is missing for it. */
        function recipeChoice(type) {
            const option = InselAdventure.BirchRules.recipeOption(type, craftContext()), recipe = option.recipe, place = InselAdventure.Catalogs.places[option.reason];
            const fuel = {};
            let desc;
            if (option.fuel) {
                fuel[option.fuel] = 1;
            }
            if (option.enabled) {
                desc = InselAdventure.fillText(recipe.menu || recipe.desc, { fuel: costText(fuel), count: recipe.yield || 1 });
            } else if (place) {
                desc = place.need + ".";
            } else if (option.reason === "fuel") {
                desc = InselAdventure.fillText(recipe.fuelNeed || InselAdventure.Catalogs.work.fuelMissing, { fuel: fuelText(recipe) });
            } else if (option.reason === "material") {
                desc = recipe.material || phrase("actionMenu.missingMaterialsCost", { cost: costText(recipe.cost) });
            } else {
                desc = InselAdventure.fillText(ITEMS[recipe.using].missing, { name: recipe.label });
            }
            return { icon: ICONS[type], title: recipe.title, desc: desc, enabled: option.enabled, run: function () {
                craftItem(type);
            } };
        }
        function choiceMenuOpen() {
            return choiceMenuIsOpen;
        }
        /** at: the place to look at; fill(wrap) sets title and text and adds the choices. */
        function openChoiceMenu(at, fill) {
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            closeOtherDialogs("choice");
            choiceMenuIsOpen = true;
            Object.keys(game.input.keys).forEach(function (k) {
                game.input.keys[k] = false;
            });
            game.input.joyVec.x = 0; game.input.joyVec.y = 0;
            S.face = Math.atan2(at.x - S.px, at.z - S.pz);
            menuChoices = []; entries = [];
            onButtons = game.input.fourShown;
            $("pitOptions").innerHTML = "";
            fill($("pitOptions"));
            $("pitPanel").setAttribute("aria-label", $("pitTitle").textContent);
            $("pitOverlay").classList.toggle("open", !onButtons);
            dialogsChanged();
        }
        function openPitMenu(hole) {
            if (hole) {
                openChoiceMenu(hole, function (wrap) {
                    fillPitMenu(wrap, hole);
                });
            }
        }
        /** The shake choice for an apple tree, wild or planted. */
        function shakeChoice(target) {
            const left = applesLeft(target), reserve = appleReserve(target);
            return { icon: ICONS.apple, title: phrase("actionMenu.shakeTree"),
                desc: left > reserve
                    ? phrase("actionMenu.shakeTrunkFewApples", { left })
                    : left > 0
                        ? phrase("actionMenu.applesLeftLeftThey", { left })
                        : phrase("actionMenu.noApplesLeftUp"),
                enabled: left > reserve && S.stamina >= 2,
                run: function () {
                    shakeAppleTree(target);
                } };
        }
        const Tools = InselAdventure.Tools, { Breaks, CutsGrass, CutsReed, Digs, Fells, Prunes, TakesBark } = InselAdventure.ToolAbilities;
        /** Everything that can be done right here, whatever is in the hand. */
        function actionsHere() {
            let list = [];
            const node = S.nearNode, tree = S.nearTree;
            let spot;
            if (game.climbing.climb || S.skid || S.resting || S.swimming || game.openCabinet || fishing.phase !== "idle" && fishing.phase) {
                return list;
            }
            if (node && treeCan(node.tree, Shaken)) {
                list.push(shakeChoice(node.tree));
            }
            /* What lies there is collected with F, never from this menu. */
            if (isPlantedAppleHole(S.nearHole) && S.nearHole.get(InselAdventure.Abilities.Growth).mature) {
                const ownTree = plantedAppleTree(S.nearHole);
                list.push(shakeChoice(ownTree));
                const ownSpot = game.climbing.plantedClimbSpot(S.nearHole);
                if (ownSpot) {
                    list.push({ icon: ICONS.hand, title: game.climbing.climbTitle(ownTree),
                        desc: !ownSpot.surface.gear && S.stamina < InselAdventure.GameData.climbing.begins.rock ? phrase("actionMenu.tooExhausted")
                            : phrase("actionMenu.upTrunkIntoCrown"),
                        enabled: S.stamina >= (ownSpot.surface.gear ? 3 : 12),
                        run: function () {
                            game.climbing.startClimb(ownSpot);
                        } });
                }
                list.push.apply(list, game.climbing.gearChoices(ownTree, ownSpot));
            }
            if (tree) {
                spot = game.climbing.treeClimbSpot(tree);
                if (spot) {
                    list.push({ icon: ICONS.hand, title: game.climbing.climbTitle(tree), desc: !spot.surface.gear && S.stamina < InselAdventure.GameData.climbing.begins.rock ? phrase("actionMenu.tooExhausted") : treeCan(tree, Shaken) ? phrase("actionMenu.upTrunkIntoCrown") : phrase("actionMenu.upTrunkIntoCrownCosts"), enabled: S.stamina >= (spot.surface.gear ? 3 : 12), run: function () {
                        game.climbing.startClimb(spot);
                    } });
                }
                list.push.apply(list, game.climbing.gearChoices(tree, spot));
                if (treeCan(tree, Peels)) {
                    const strips = barkStripsLeft(tree), peels = Tools.choose(S, TakesBark);
                    list.push({ icon: ICONS[Tools.needed(S, TakesBark).tool], title: phrase("actionMenu.cutBirchBark"),
                        desc: !peels ? phrase("actionMenu.needKnife1Wood")
                            : strips < 1 ? phrase("actionMenu.birchHasBeenStripped")
                                : S.stamina < 3 ? phrase("actionMenu.tooExhausted")
                                    : phrase("actionMenu.peelOffStripBark", { strips }),
                        enabled: !!peels && strips >= 1 && S.stamina >= 3,
                        run: function () {
                            equipTool(peels.tool, false); cutBark(tree);
                        } });
                }
                /* Ancient giants are far too thick for the axe: with every tree comes the tool that fells it. */
                const fits = function (/** @type {any} */ skill) {
                        return skill.can(tree);
                    }, fells = Tools.choose(S, Fells, fits), asked = Tools.needed(S, Fells, fits);
                list.push({ icon: ICONS[asked.tool], title: asked.says("fell"),
                    desc: !fells ? (isGiantTree(tree) ? phrase("actionMenu.ancientGiantTooThickAxe") : phrase("actionMenu.needAxeKey"))
                        : S.stamina < fells.settings.needs ? phrase("actionMenu.tooExhausted") : fells.says("fellDesc", { blows: fells.left(tree) }),
                    enabled: !!fells && S.stamina >= fells.settings.needs,
                    run: function () {
                        equipTool(fells.tool, false); chopTree(tree);
                    } });
            }
            if (S.nearReed) {
                const clump = S.nearReed, cuts = Tools.choose(S, CutsReed);
                list.push({ icon: ICONS[InselAdventure.Wilds.settings(clump.kind, InselAdventure.WildAbilities.Gives).item], title: InselAdventure.Wilds.says(clump.kind, "cut"),
                    desc: !cuts ? phrase("actionMenu.needKnife1Wood")
                        : S.stamina < 2 ? phrase("actionMenu.tooExhausted") : cuts.says("reedDesc"),
                    enabled: !!cuts && S.stamina >= 2, run: function () {
                        cutReed(clump);
                    } });
            }
            if (S.nearSleep) {
                const sleepSpot = S.nearSleep, more = sleepSpot.ref.actions();
                if (more.length || parts.aimed) {
                    list.push({ icon: ICONS[sleepSpot.kind] || ICONS.bed, title: InselAdventure.Catalogs.buildings[sleepSpot.kind].sleep, desc: phrase("actionMenu.chooseHowLongNext"), enabled: true, run: function () {
                        openSleepMenu(sleepSpot);
                    } });
                }
                list = list.concat(more);
            }
            if (parts.aimed) {
                const hit = parts.aimed, near = parts.nearestDoor(S.px, S.py, S.pz, S.face);
                if (near) {
                    list.push({ icon: "", title: near.piece.get(InselAdventure.PieceAbilities.Swings).open ? phrase("actionMenu.closeDoor") : phrase("actionMenu.openDoor"), desc: "", enabled: true, run: function () {
                        toggleDoor(near);
                    } });
                }
                list.push({ icon: ICONS.hammer, title: phrase("actionMenu.partMakeChanges", { part: partName(hit.piece) }), desc: phrase("actionMenu.upgradeTearDownHammer"), enabled: true, run: function () {
                    openPartMenu(hit);
                } });
            }
            if (nearCampfire()) {
                InselAdventure.CookRules.possible(S.inv).forEach(function (/** @type {string} */ type) {
                    const dish = InselAdventure.Catalogs.recipes[type], able = !dish.using || S.inv[dish.using] > 0;
                    list.push({ icon: ICONS[type], title: dish.title,
                        desc: able ? (dish.yield ? phrase("actionMenu.listYieldServingsHunger", { list: Object.keys(dish.cost).map(function (raw) {
                            return dish.cost[raw] + "× " + ITEMS[raw].label;
                        }).join(", "), yield: dish.yield, hunger: InselAdventure.CookRules.hunger(type) }) : phrase("actionMenu.listHungerHunger", { list: Object.keys(dish.cost).map(function (raw) {
                            return dish.cost[raw] + "× " + ITEMS[raw].label;
                        }).join(", "), hunger: InselAdventure.CookRules.hunger(type) }))
                            : ITEMS[dish.using].missing,
                        enabled: able, run: function () {
                            craftItem(type);
                        } });
                });
                InselAdventure.CookRules.besides("always").forEach(function (/** @type {string} */ type) {
                    list.push(recipeChoice(type));
                });
                /* Glue is not made at once: the page of the book shows what it is for. */
                InselAdventure.CookRules.besides("book").forEach(function (/** @type {string} */ type) {
                    list.push(Object.assign(recipeChoice(type), { enabled: true, run: function () {
                        openBuildTab("supplies");
                    } }));
                });
            }
            const Workshop = InselAdventure.Abilities.Workshop;
            Workshop.here(game.entities).forEach(function (/** @type {any} */ e) {
                const { makes, also } = e.get(Workshop).settings;
                makes.concat(also).forEach(function (/** @type {string} */ type) {
                    list.push(recipeChoice(type));
                });
            });
            const CatchesFish = InselAdventure.Abilities.CatchesFish, trap = CatchesFish.near(game.entities), layable = !trap && CatchesFish.offer(game.entities);
            if (trap) {
                list = list.concat(trap.actions());
            } else if (layable) {
                list.push({ icon: ICONS[layable.id], title: layable.words.lay, desc: layable.words.layHint, enabled: true, run: function () {
                    CatchesFish.lay(game.entities, layable.id);
                } });
            }
            const wall = game.climbing.climbSpot();
            if (wall && wall.surface.gearOnly) {
                list.push({ icon: ICONS[wall.surface.upper.kind], title: wall.surface.upper.get(InselAdventure.GearAbilities.Leans).says(wall.down ? "down" : "up"), desc: phrase("actionMenu.safeAlmostEffortless"), enabled: S.stamina >= 3, run: function () {
                    game.climbing.startClimb(wall);
                } });
            } else if (wall) {
                list.push({ icon: ICONS.hand, title: wall.safe ? phrase("actionMenu.climbVines") : phrase("actionMenu.climbRockFace"), desc: wall.safe ? phrase("actionMenu.vinesHoldWellAlso") : phrase("actionMenu.gripSmootherSlowerClimb", { grip: InselAdventure.Climbing.ClimbRules.gripName(wall.surface.at().grip, false) }),
                    enabled: S.stamina >= InselAdventure.GameData.climbing.begins.rock, run: function () {
                        game.climbing.startClimb(wall);
                    } });
            }
            if (wall) {
                list.push.apply(list, game.climbing.rockChoices(wall));
            }
            /* The one that breaks most at a blow. */
            const breaks = Tools.owned(S, Breaks).sort(function (/** @type {any} */ a, /** @type {any} */ b) {
                    return b.settings.blows - a.settings.blows;
                })[0], faceHere = breaks && rockFaceHere(breaks);
            if (faceHere) {
                list.push({ icon: ICONS[breaks.tool], title: faceHere.clears ? phrase("actionMenu.clearRubble") : faceHere.ore ? phrase("actionMenu.mineOreVein") : phrase("actionMenu.mineRock"),
                    desc: faceHere.clears ? phrase("actionMenu.openUpCollapsedTunnel") : faceHere.ore ? phrase("actionMenu.breakOreOutVein") : breaks.says("breakFace"),
                    enabled: S.stamina >= 4,
                    run: function () {
                        equipTool(breaks.tool, false); mineRock(faceHere);
                    } });
            }
            const prunes = tree && Tools.choose(S, Prunes);
            if (prunes) {
                const pruneN2 = pruneLeft(tree);
                list.push({ icon: ICONS[prunes.tool], title: phrase("actionMenu.cutOffBranches"),
                    desc: pruneN2 < 1 ? phrase("actionMenu.treeHasBeenPruned") : prunes.says("pruneDesc", { pruneN: pruneN2 }),
                    enabled: pruneN2 >= 1 && S.stamina >= 3,
                    run: function () {
                        equipTool(prunes.tool, false); pruneBranches(tree);
                    } });
            }
            const clears = Tools.owned(S, CutsGrass, function (/** @type {any} */ skill) {
                return skill.settings.paths;
            })[0];
            if (clears && tallGrass.stands(S.px + Math.sin(S.face) * 1.6, S.pz + Math.cos(S.face) * 1.6, absHours())) {
                list.push({ icon: ICONS.grassTuft, title: phrase("actionMenu.clearTallGrass"),
                    desc: phrase("actionMenu.cutPathSickleMachete"),
                    enabled: S.stamina >= 3,
                    run: function () {
                        equipTool(clears.tool, false);
                        const spot = tallGrassAhead();
                        if (spot) {
                            cutTallGrass(spot);
                        }
                    } });
            }
            const digs = Tools.choose(S, Digs);
            if (digs && !tree && !S.nearHole) {
                const digReason = digBlockReason(digSpot());
                list.push({ icon: ICONS[digs.tool], title: phrase("actionMenu.digHole"),
                    desc: digReason || (S.stamina < 8
                        ? phrase("actionMenu.tooExhausted") : phrase("actionMenu.shovelCostsStamina")),
                    enabled: !digReason && S.stamina >= 8,
                    run: function () {
                        equipTool(digs.tool, false); digHole();
                    } });
            }
            return list;
        }
        /** The choice of actions; with only one or none there is nothing to choose. */
        function openActionMenu() {
            if (S.mode !== "playing" || S.sleeping || actionBusy()) {
                return;
            }
            if (game.climbing.climb) {
                game.climbing.openClimbMenu(); return;
            }
            if (S.nearAction && S.nearAction.kind === "pitMenu") {
                openPitMenu(S.nearAction.hole); return;
            }
            const list = actionsHere(), at = S.nearTree || S.nearNode || S.nearHole;
            if (list.length < 2) {
                toast(phrase("actionMenu.nothingChooseRightNow")); return;
            }
            openChoiceMenu(at || { x: S.px + Math.sin(S.face), z: S.pz + Math.cos(S.face) }, function (wrap) {
                $("pitTitle").textContent = S.nearAction && S.nearAction.cooking ? phrase("actionMenu.campfire") : S.nearTree ? S.nearTree.label
                    : isPlantedAppleHole(S.nearHole) ? phrase("actionMenu.appleTree") : phrase("actionMenu.chooseAction");
                $("pitSub").textContent = phrase("actionMenu.whatWouldLikeDo");
                list.concat({ title: phrase("actionMenu.cancel"), desc: phrase("actionMenu.noneTheseAfterAll"), enabled: true, leaves: true, run: function () {} }).forEach(function (choice) {
                    wrap.appendChild(menuChoiceButton(choice));
                });
            });
        }
        function closeChoiceMenu() {
            if (!choiceMenuIsOpen) {
                return;
            }
            choiceMenuIsOpen = false;
            menuChoices = []; entries = []; onButtons = false;
            $("pitOverlay").classList.remove("open");
            dialogsChanged();
        }
        function menuChoiceButton(choice) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "pitOption";
            btn.disabled = !choice.enabled;
            if (!choice.leaves) {
                entries.push(choice);
            }
            const key = choice.enabled && menuChoices.length < 9 ? menuChoices.length + 1 : null;
            btn.innerHTML = (choice.icon || "") +
        '<span class="pitText"><b>' + choice.title + "</b>" +
        '<span class="pitDesc">' + choice.desc + "</span></span>" +
        (key ? '<span class="pitKey">' + key + "</span>" : "");
            if (choice.enabled) {
                menuChoices.push(choice.run);
                btn.addEventListener("click", function () {
                    initAudio();
                    const run = choice.run;
                    closeChoiceMenu();
                    run();
                });
            }
            return btn;
        }
        function fillPitMenu(wrap, hole) {
            const hollow = hole.get(InselAdventure.Abilities.Hollow), seep = hole.get(InselAdventure.Abilities.Seep), amount = seep.sips();
            function heading(text) {
                const h = document.createElement("div");
                h.className = "pitHeading";
                h.textContent = text;
                wrap.appendChild(h);
            }
            /* Every open pit can be filled in again, seep included; what
               stays is the brown patch of loose earth. */
            function fillInChoice() {
                const option = hollow.filling({ shovel: !!Tools.choose(S, Digs), stamina: S.stamina });
                heading(phrase("actionMenu.fillPit"));
                wrap.appendChild(menuChoiceButton({
                    icon: ICONS[Tools.needed(S, Digs).tool],
                    title: phrase("actionMenu.fillPit"),
                    desc: option.reason === "shovel"
                        ? phrase("actionMenu.needShovel")
                        : option.reason === "stamina"
                            ? phrase("actionMenu.tooExhaustedFillGet")
                            : amount !== null
                                ? phrase("actionMenu.fillShovelCarefulWater")
                                : phrase("actionMenu.fillShovelPatchBrown"),
                    enabled: option.enabled,
                    run: function () {
                        fillInPit(hole);
                    }
                }));
            }
            if (amount !== null) {
                $("pitTitle").textContent = phrase("actionMenu.waterHole");
                $("pitSub").textContent = phrase("actionMenu.waterLevelDecimalMost", { decimal: InselAdventure.decimal(amount, 1), most: seep.settings.holds });
                heading(phrase("actionMenu.whatWouldLikeDo"));
                wrap.appendChild(menuChoiceButton({
                    icon: ICONS.vessel,
                    title: phrase("actionMenu.drink"),
                    desc: amount < 1 ? phrase("actionMenu.almostEmptyWaitUntil")
                        : S.thirst > 96 ? phrase("actionMenu.notThirsty")
                            : phrase("actionMenu.takeSipFreshWater"),
                    enabled: amount >= 1 && S.thirst <= 96,
                    run: function () {
                        drinkDirect({ kind: "source", place: "seep", source: hole, x: hole.x, z: hole.z });
                    }
                }));
                wrap.appendChild(menuChoiceButton({
                    icon: ICONS.vessel,
                    title: phrase("actionMenu.fillDrinkingVessel"),
                    desc: !S.vessel.owned ? phrase("actionMenu.dontHaveDrinkingVessel")
                        : S.vessel.water >= 3 ? phrase("actionMenu.drinkingVesselAlreadyFull")
                            : amount < 1 ? phrase("actionMenu.almostEmptyWaitUntil")
                                : phrase("actionMenu.fillVesselMuchWater"),
                    enabled: S.vessel.owned && S.vessel.water < 3 && amount >= 1,
                    run: function () {
                        fillVessel({ kind: "source", place: "seep", source: hole, x: hole.x, z: hole.z });
                    }
                }));
            } else {
                $("pitTitle").textContent = phrase("actionMenu.hole");
                $("pitSub").textContent = phrase("actionMenu.depthLevelDepthMost", { depth: hollow.depth, most: hollow.settings.deepest });
                heading(phrase("actionMenu.plantFruitFillHole"));
                const palmOk = palmHabitatAt(hole.x, hole.z);
                InselAdventure.PitRules.fruitOptions(S.inv, palmOk).filter(function (option) {
                    /* Of the many kinds only those at hand; the first shows where to look. */
                    return option.count > 0 || InselAdventure.PitRules.fruitInfo(option.type).grows !== "tree" || option.type === InselAdventure.FruitTrees.NAMES[0];
                }).forEach(function (option) {
                    const info = InselAdventure.PitRules.fruitInfo(option.type);
                    const desc = option.reason === "none"
                        ? (info.grows === "tree" ? phrase("actionMenu.noneFirstGatherApples") : info.grows === "bush" ? phrase("actionMenu.noneFirstPickBerries") : phrase("actionMenu.noneFirstGatherCoconuts"))
                        : option.reason === "palmHabitat"
                            ? phrase("actionMenu.palmOnlyGrowsBeach")
                            : info.grows === "tree"
                                ? phrase("actionMenu.growsIntoOwnTree", { treeLabel: info.treeLabel, days: info.matureDays, plural: ITEMS[option.type].plural })
                                : info.grows === "bush"
                                    ? phrase("actionMenu.growsIntoBerryBush")
                                    : phrase("actionMenu.growsIntoPalmBeach");
                    wrap.appendChild(menuChoiceButton({
                        icon: ICONS[option.type],
                        title: phrase("actionMenu.plantLabelPlantFill", { plantLabel: info.plantLabel, count: option.count }),
                        desc: desc,
                        enabled: option.enabled,
                        run: function () {
                            plantFruit(hole, option.type);
                        }
                    }));
                });
                heading(phrase("actionMenu.digWater"));
                const site = pitSite(hole, Math.min(hollow.settings.deepest, hollow.depth + 1));
                const chance = InselAdventure.PitRules.waterChance(site);
                const hint = InselAdventure.PitRules.isSaltSite(site)
                    ? phrase("actionMenu.beachWaterTurnsSalty")
                    : chance >= 0.55 ? phrase("actionMenu.dampDeepSoilGood")
                        : chance >= 0.3 ? phrase("actionMenu.groundMightYieldWater")
                            : phrase("actionMenu.dryHighGroundPoor");
                wrap.appendChild(menuChoiceButton({
                    icon: ICONS[Tools.needed(S, Digs).tool],
                    title: phrase("actionMenu.digWater"),
                    desc: !Tools.choose(S, Digs) ? phrase("actionMenu.needShovel")
                        : S.stamina < Tools.choose(S, Digs).settings.water ? phrase("actionMenu.tooExhaustedDigGet")
                            : phrase("actionMenu.hintCostsStamina", { hint }),
                    enabled: !!Tools.choose(S, Digs) && S.stamina >= Tools.choose(S, Digs).settings.water,
                    run: function () {
                        digForWater(hole);
                    }
                }));
            }
            fillInChoice();
            wrap.appendChild(menuChoiceButton({
                icon: "",
                title: phrase("actionMenu.cancel"),
                desc: amount !== null ? phrase("actionMenu.leaveWaterHole")
                    : phrase("actionMenu.leaveHole"),
                enabled: true, leaves: true,
                run: function () {}
            }));
        }

        return {
            get menuChoices() {
                return menuChoices;
            },
            /** What there is to choose on the four buttons, or null while nothing is or the panel shows it. */
            get buttonChoice() {
                return onButtons ? { title: $("pitTitle").textContent, entries } : null;
            }, choiceMenuOpen, openChoiceMenu, openPitMenu, actionsHere, openActionMenu, closeChoiceMenu,
            menuChoiceButton
        };
    }

    InselAdventure.ActionMenu = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ActionMenu;
    }
})(typeof window !== "undefined" ? window : globalThis);
