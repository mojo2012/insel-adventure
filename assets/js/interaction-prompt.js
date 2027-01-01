/**
 * Insel Adventure - what can be done right now: finds what the player means and shows
 * the prompt and the marker for it. There are two of it at a time: S.toolAction is what the
 * tool in the hand would do (left click, RT), S.nearAction what the world offers (E, B) or
 * what lies there (F, B). The prompt names the keys; PlayerActions carries it out.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const CELL = InselAdventure.GridCells.trees;
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            waterLevelAt, forestStreamer, treeGrid, reedBeds, seaLife, forage, ITEMS, nodes, controlHeading, markerGoal, hideActionSector,
            updateActionSector, places, S, parts, craftContext, TOOLS,
            nearCampfire, partName, placingAction, sitingAction, rockFaceHere, pruneLeft, aim, nearestAnimal, nameOf, gameAround, huntAction, stuckArrowNear,
            crownLeft, isPlantedAppleHole, plantedAppleTree, applesLeft, appleReserve, nearestFallenApple, netHint, netTool, fishing, waterAhead, nearestCabinet,
            absHours, nearestWindfall, nearestBoulder, barkStripsLeft, tallGrassAhead, fieldTool, fieldHere, isGiantTree,
            digSpot, digBlockReason, trenchAction, choiceMenuOpen, actionsHere, nearestSleepSpot, freshWaterNear, drinkContext,
            boundCode
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };
        const { CatchesFish, Container, House, Workshop } = InselAdventure.Abilities, PlayerActions = InselAdventure.PlayerActions;

        const Tools = InselAdventure.Tools, { Breaks, Butchers, CutsGrass, CutsLogs, CutsReed, Digs, DigsLittle, Fells, Mines, Prunes, CastsLine, Shoots, TakesBark, Throws } = InselAdventure.ToolAbilities;
        const Items = InselAdventure.Items, { Bait, Poisonous } = InselAdventure.ItemAbilities;
        const Wilds = InselAdventure.Wilds, { Shatters, Shaken, Peels, PickedInCrown, treeCan } = InselAdventure.WildAbilities;

        /* How large the marker lies on the ground at a tree, and how far a rock reaches around its middle. */
        const MARK = { tree: 0.75, treeSize: 0.28, boulderGirth: 0.92 };
        /* World actions that belong to a choice as soon as there is more than one thing to do here. */
        const CHOICES = ["choose", "climb", "shakeApples", "sleep", "bake", "glue", "workshop", "placeFishTrap", "fishTrap"];
        /* Where a rock can be climbed, drinking stands in the choice beside it. */
        const BESIDE_WALL = ["drink", "fill", "saltDrink"];

        /** Write markup only when it changed: the browser lays out every write again. */
        function setHtml(el, html) {
            if (el.__html === html) {
                return;
            }
            el.__html = html;
            el.innerHTML = html;
        }
        const { Growth, Hollow, Seep } = InselAdventure.Abilities;
        /** What lies in reach in front of the player: S.nearNode, S.nearTree, S.nearHole, ... */
        function findTargets(heading, forward) {
            S.nearNode = null; S.nearTree = null; S.nearHole = null;
            S.nearCabinet = nearestCabinet();
            if (S.nearCabinet && !forward(S.nearCabinet.x, S.nearCabinet.z)) {
                S.nearCabinet = null;
            }
            S.nearBoulder = nearestBoulder();
            S.nearSleep = nearestSleepSpot();
            S.nearReed = S.swimming || game.climbing.climb ? null : reedBeds.nearest(S.px, S.pz);
            if (S.nearReed && !forward(S.nearReed.x, S.nearReed.z)) {
                S.nearReed = null;
            }
            S.nearHut = S.nearSleep && S.nearSleep.ref ? S.nearSleep.ref : null;
            S.nearAction = null; S.toolAction = null;
            let i, dx, dz, d;
            let bestNode = Infinity;
            for (i = 0; i < nodes.length; i++) {
                const n = nodes[i];
                if (!n.available) {
                    continue;
                }
                if (n.tree && (n.tree.felled || n.tree.removed)) {
                    continue;
                }
                dx = n.x - S.px; dz = n.z - S.pz;
                if (dx > 4 || dx < -4 || dz > 4 || dz < -4) {
                    continue;
                }
                /* A bare apple tree is just a tree again: climb or fell it. */
                if (treeCan(n.tree, Shaken) && applesLeft(n.tree) <= 0) {
                    continue;
                }
                d = Math.hypot(dx, dz);
                if (d > 3.4) {
                    continue;
                }
                const nodeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, n.x, n.z, 0);
                if (nodeScore < bestNode) {
                    bestNode = nodeScore; S.nearNode = n;
                }
            }
            let bestHole = Infinity;
            game.entities.with(Hollow).forEach(function (/** @type {any} */ e) {
                /* A filled-in patch is no hole: no menu, no prompt, and it does not block digging there. */
                const hollow = e.get(Hollow);
                if (hollow.filled || Math.hypot(e.x - S.px, e.z - S.pz) > hollow.settings.reach) {
                    return;
                }
                const holeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, e.x, e.z, 0.6);
                if (holeScore < bestHole) {
                    bestHole = holeScore; S.nearHole = e;
                }
            });
            const cellX = Math.floor(S.px / CELL), cellZ = Math.floor(S.pz / CELL);
            let bestTree = 1e9;
            for (let gx = cellX - 1; gx <= cellX + 1; gx++) {
                for (let gz = cellZ - 1; gz <= cellZ + 1; gz++) {
                    const cell = treeGrid[gx + "," + gz];
                    if (!cell) {
                        continue;
                    }
                    for (i = 0; i < cell.length; i++) {
                        const tree = cell[i];
                        if (tree.felled) {
                            continue;
                        }
                        dx = tree.x - S.px; dz = tree.z - S.pz;
                        d = Math.hypot(dx, dz);
                        const reach = 3.3 + (tree.collider ? tree.collider.r * 0.55 : 0);
                        if (d > reach) {
                            continue;
                        }
                        const treeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, tree.x, tree.z,
                            tree.collider ? tree.collider.r : 0.3);
                        if (treeScore >= bestTree) {
                            continue;
                        }
                        bestTree = treeScore;
                        S.nearTree = tree;
                    }
                }
            }
            const streamed = forestStreamer.nearestTree(S.px, S.pz, heading);
            if (streamed && streamed.dist < bestTree) {
                S.nearTree = streamed.tree;
            }
            /* What grows up on the hill cannot be reached from a cave below. */
            const under = places.inside(S.px, S.pz, S.py);
            if (under && under.field) {
                S.nearNode = S.nearTree = S.nearHole = null;
            }
        }
        /** Something is already going on: an open chest, resting, climbing. */
        function busyPrompt() {
            let act = null;
            if (game.openCabinet) {
                act = { kind: "cabinet", cabinet: game.openCabinet, label: phrase("prompt.close"),
                    prompt: game.openCabinet.get(Container).says("isOpen"),
                    x: game.openCabinet.x, z: game.openCabinet.z, markerScale: 1.8 };
            } else if (S.resting) {
                act = S.restingOn === "cart" ? { kind: "stand", label: phrase("prompt.getOut"), prompt: phrase("prompt.rollGetOut"), x: S.px, z: S.pz, markerScale: 1.6 } : { kind: "stand", label: phrase("prompt.standUp"),
                    prompt: phrase("prompt.standUpStaminaRecovers"),
                    x: S.px, z: S.pz, markerScale: 1.6 };
            } else if (game.climbing.climb) {
                const inTree = game.climbing.climb.tree, crown = treeCan(inTree, PickedInCrown), left = crown ? crownLeft(inTree) : 0;
                const atCrown = crown && game.climbing.climb.surface.atCrown;
                act = crown ? { kind: "climbing",
                    label: Wilds.says(inTree.kind, atCrown && left === 0 ? "none" : "pick"),
                    x: S.px, z: S.pz, markerScale: 1,
                    prompt: game.climbing.climb.done ? "" : Wilds.says(inTree.kind, !atCrown ? "promptClimb" : left > 0 ? "promptRipe" : "promptNone", { left }) }
                    : game.climbing.climb.surface.gearOnly ? { kind: "climbing", label: phrase("prompt.slide"), x: S.px, z: S.pz, markerScale: 1,
                        prompt: game.climbing.climb.done ? "" : game.climbing.climb.surface.upper.get(Leans).says(game.climbing.climb.surface.perched ? "endPrompt" : "ridePrompt") }
                        : game.climbing.climb.surface.tree ? { kind: "climbing", label: phrase("prompt.slide"), x: S.px, z: S.pz, markerScale: 1,
                            prompt: game.climbing.climb.done ? "" : (game.climbing.climb.surface.perched ? phrase("prompt.canCatchBreathCrown") : phrase("prompt.climbAroundTrunkSlide")) }
                            : { kind: "climbing", label: phrase("prompt.letGo"), x: S.px, z: S.pz, markerScale: 1,
                                prompt: game.climbing.climb.fall || game.climbing.climb.done ? "" : phrase("prompt.climbSidewaysLetGo") };
            } else {
                return undefined;
            }
            return act;
        }
        const { Leans } = InselAdventure.GearAbilities, { Holds } = InselAdventure.RelicAbilities, { ClearedWithPick } = InselAdventure.FixtureAbilities;
        /** Finds, doors, ladders and storage right in front. */
        function doorPrompt(here) {
            const { wall, find, door } = here;
            let act = null;
            /* With the pickaxe in hand the fall of rock is work, no sight. */
            if (find && find.thing && find.thing instanceof ClearedWithPick && rockFaceHere()) {
                return undefined;
            }
            if (game.mineCart.near() && !find) {
                act = { kind: "cart", label: phrase("prompt.get"), prompt: game.mineCart.prompt, x: S.px, z: S.pz, markerScale: 1 };
            } else if (find) {
                const title = find.relic.title, says = find.thing ? find.thing.asks(find)
                    : find.relic.has(Holds) ? { label: phrase("prompt.open"), prompt: phrase("prompt.openTitle", { title }) }
                        : find.relic.stays ? { label: phrase("prompt.view"), prompt: phrase("prompt.lookTitle", { title }) }
                            : { label: phrase("prompt.take"), prompt: phrase("prompt.takeTitle", { title }) };
                act = { kind: "find", find: find, label: says.label, prompt: says.prompt, x: S.px, z: S.pz, markerScale: 1 };
            } else if (door) {
                act = { kind: "door", door: door, label: door.piece.get(InselAdventure.PieceAbilities.Swings).open ? phrase("prompt.closeDoor") : phrase("prompt.openDoor"),
                    prompt: door.piece.get(InselAdventure.PieceAbilities.Swings).open ? phrase("prompt.closeDoor2") : phrase("prompt.openDoor2"), x: S.px, z: S.pz, markerScale: 1 };
            } else if (wall && wall.surface.gearOnly) {
                act = { kind: "climb", spot: wall, label: wall.down ? phrase("prompt.climbDown") : phrase("prompt.climbUp"), x: S.px, z: S.pz, markerScale: 1,
                    prompt: wall.surface.upper.get(Leans).says(wall.down ? "downPrompt" : "upPrompt") };
            } else if (wall && wall.safe) {
                act = { kind: "climb", spot: wall, label: wall.down ? phrase("prompt.climbDown2") : phrase("prompt.climb"), x: S.px, z: S.pz, markerScale: 1,
                    prompt: wall.down ? phrase("prompt.climbDownVines") : phrase("prompt.pushAgainstWallPress") };
            } else if (S.nearCabinet) {
                const holds = S.nearCabinet.get(Container);
                act = { kind: "cabinet", cabinet: S.nearCabinet, label: holds.says("open"),
                    prompt: holds.says("openPrompt", { used: holds.storage.usedSlots(), slots: holds.storage.slots }),
                    x: S.nearCabinet.x, z: S.nearCabinet.z, markerScale: holds.settings.mark };
            } else {
                return undefined;
            }
            return act;
        }
        /** Where something is made: the nearest place in reach. */
        function workshopPrompt() {
            const place = !S.swimming && Workshop.here(game.entities)[0];
            if (!place) {
                return undefined;
            }
            const shop = place.get(Workshop);
            return { kind: "workshop", title: InselAdventure.Catalogs.buildings[place.kind].label, workshop: shop, label: shop.words.use, prompt: shop.prompt(craftContext()), x: place.x, z: place.z, markerScale: shop.settings.mark };
        }
        /** Traps, rocks for which another tool is needed, arrows and beds. */
        function workPrompt() {
            let act = null;
            const trap = CatchesFish.near(game.entities);
            if (trap) {
                const catches = trap.get(CatchesFish), full = catches.total > 0;
                act = { kind: "fishTrap", trap: trap, title: catches.says("label"), trapTotal: catches.total, label: catches.says(full ? "empty" : "label"), prompt: catches.prompt(), x: trap.x, z: trap.z, markerScale: 1.0 };
            } else if (S.nearBoulder && !Tools.held(S, Breaks)) {
                const bd = S.nearBoulder, breaker = Tools.needed(S, Breaks);
                act = Object.assign({ boulder: bd, x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 },
                    Tools.choose(S, Breaks) && !S.swimming ? { kind: "equip", tool: breaker.tool, label: breaker.says("take"), prompt: breaker.says("breakTake") }
                        : { kind: "info", label: Wilds.says(bd.kind, "name"), prompt: breaker.says("breakTake"), info: Wilds.says(bd.kind, "needsTool") });
            } else if (game.thrownSpear && game.thrownSpear.stuck &&
          Math.hypot(game.thrownSpear.x - S.px, game.thrownSpear.z - S.pz) < 3.2) {
                const thrown = Tools.skill(game.thrownSpear.kind, Throws);
                act = { kind: "retrieveSpear", label: thrown.says("pickUp"), prompt: thrown.says("pickUpPrompt"),
                    x: game.thrownSpear.x, z: game.thrownSpear.z, markerScale: 0.8 };
            } else if (stuckArrowNear() && !S.swimming && !game.climbing.climb) {
                const stuckArrow = stuckArrowNear();
                act = { kind: "retrieveArrow", arrow: stuckArrow, label: phrase("prompt.pickUpArrow"),
                    prompt: phrase("prompt.pickUpArrowAgain"),
                    x: stuckArrow.x, z: stuckArrow.z, markerScale: 0.7 };
            } else if (S.nearSleep) {
                act = { kind: "sleep", spot: S.nearSleep, title: InselAdventure.Catalogs.buildings[S.nearSleep.kind].label,
                    label: phrase("prompt.sleep"),
                    prompt: InselAdventure.Catalogs.buildings[S.nearSleep.kind].prompt,
                    x: S.nearSleep.x, z: S.nearSleep.z, markerScale: 2.2 };
            } else {
                return undefined;
            }
            return act;
        }
        /** Apples in the grass and what grows in planted pits. */
        function plantedPrompt(here) {
            const { hole, fallen } = here;
            let act = null;
            if (fallen) {
                act = { kind: "fallenApple", apple: fallen, label: phrase("prompt.pickUpApple"),
                    prompt: phrase("prompt.pickUpApple2"),
                    x: fallen.x, z: fallen.z, markerScale: 0.55 };
            } else if (hole && isPlantedAppleHole(hole) && hole.get(Growth).mature) {
                const own = plantedAppleTree(hole);
                const ownLeft = applesLeft(own), ownSpot = game.climbing.plantedClimbSpot(hole);
                if (ownLeft > appleReserve(own)) {
                    act = { kind: "shakeApples", title: phrase("prompt.appleTree"), tree: own, label: phrase("prompt.shakeTree"),
                        prompt: phrase("prompt.shakeAppleTreeOwn", { ownLeft }),
                        x: hole.x, z: hole.z, markerScale: 1.5 };
                } else if (ownLeft > 0 && ownSpot) {
                    act = { kind: "climb", title: phrase("prompt.appleTree"), spot: ownSpot, label: phrase("prompt.climbUp2"),
                        prompt: phrase("prompt.applesLeftOwnLeft", { ownLeft }),
                        x: hole.x, z: hole.z, markerScale: 1.5 };
                } else if (ownLeft > 0) {
                    act = { kind: "info", label: phrase("prompt.appleTree"),
                        prompt: phrase("prompt.applesTooTight", { left: ownLeft }), info: phrase("prompt.applesTooTight", { left: ownLeft }),
                        x: hole.x, z: hole.z, markerScale: 1.5 };
                } else {
                    act = { kind: "info", hole: hole, label: phrase("prompt.appleTree"),
                        prompt: phrase("prompt.appleTreeHasNo"),
                        info: phrase("prompt.appleTreeHasNoApples"),
                        x: hole.x, z: hole.z, markerScale: 1.5 };
                }
            } else if (hole && hole.get(Growth).ripe) {
                const harvestType = hole.get(Growth).fruit;
                act = { kind: "harvest", hole: hole,
                    label: phrase("prompt.pickPlural", { plural: ITEMS[harvestType].plural }),
                    prompt: phrase("prompt.pickPlural2", { plural: ITEMS[harvestType].plural }),
                    x: hole.x, z: hole.z, markerScale: 1.5 };
            } else if (hole && hole.get(Growth).fruit === null) {
                /* Neutral prompt only: the choices appear in the pit menu. */
                act = { kind: "pitMenu", hole: hole, label: phrase("prompt.chooseAction"),
                    prompt: hole.get(Seep).sips() !== null ? phrase("prompt.waterHoleChooseAction") : phrase("prompt.holeChooseAction"),
                    x: hole.x, z: hole.z, markerScale: 1.3 };
            } else {
                return undefined;
            }
            return act;
        }
        /** What lies about to be picked up. */
        function pickupPrompt(here) {
            const { windfall, seaPickup, foragePickup } = here;
            let act = null;
            if (seaPickup) {
                const seaLabel = ITEMS[seaPickup.type].label;
                act = { kind: "seaPickup", pickup: seaPickup,
                    label: seaPickup.fish ? phrase("prompt.catchFish") : phrase("prompt.pickUp"),
                    prompt: seaPickup.fish ? phrase("prompt.catchSeaLabel", { seaLabel }) : phrase("prompt.pickUpSeaLabel", { seaLabel }),
                    x: seaPickup.x, z: seaPickup.z, markerScale: 0.55 };
            } else if (foragePickup) {
                const forageLabel = ITEMS[foragePickup.type].label;
                act = { kind: "foragePickup", pickup: foragePickup, label: phrase("prompt.pick"),
                    prompt: Items.trait(foragePickup.type, Poisonous) ? phrase("prompt.pickForageLabelPoisonous", { forageLabel }) : phrase("prompt.pickForageLabel", { forageLabel }),
                    x: foragePickup.x, z: foragePickup.z, markerScale: 0.55 };
            } else if (S.diving) {
                act = { kind: "diveSearch", label: phrase("prompt.searchBottom"),
                    prompt: phrase("prompt.searchBottomShellsStarfish"),
                    x: S.px, z: S.pz, markerScale: 1.1 };
            } else if (windfall && !Tools.held(S, CutsLogs) && (!S.nearTree || windfall.reach < Math.hypot(S.nearTree.x - S.px, S.nearTree.z - S.pz) - 0.6)) {
                const cutter = Tools.needed(S, CutsLogs);
                act = { kind: "equip", tool: cutter.tool, label: cutter.says("take"), prompt: cutter.says("cutTake"), x: windfall.x, z: windfall.z, markerScale: 0.9 };
            } else {
                return undefined;
            }
            return act;
        }
        /** How long until a planted tree or bush bears. */
        function ripensText(hole, days) {
            return phrase("prompt.ownLabelGrowingWill", { ownLabel: hole.get(Growth).info.ownLabel, days, plural: ITEMS[hole.get(Growth).fruit].plural });
        }
        /** Fruit, gathered things, trees and pits. */
        function treePrompt(here) {
            const { hole } = here;
            let act = null;
            if (S.nearNode && treeCan(S.nearNode.tree, Shaken)) {
                const appleTarget = S.nearNode.tree;
                const hangingLeft = applesLeft(appleTarget);
                const trunkSpot = game.climbing.treeClimbSpot(appleTarget);
                if (hangingLeft > appleReserve(appleTarget)) {
                    act = { kind: "shakeApples", tree: appleTarget, label: phrase("prompt.shakeTree"),
                        prompt: phrase("prompt.shakeAppleTreeHanging", { hangingLeft }),
                        x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
                } else if (trunkSpot) {
                    act = { kind: "climb", spot: trunkSpot, label: phrase("prompt.climbUp2"),
                        prompt: phrase("prompt.applesLeftHangingLeft", { hangingLeft }),
                        x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
                } else {
                    act = { kind: "info", label: appleTarget.label,
                        prompt: phrase("prompt.applesTooTight", { left: hangingLeft }), info: phrase("prompt.applesTooTight", { left: hangingLeft }),
                        x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
                }
            } else if (S.nearNode) {
                const item = ITEMS[S.nearNode.type];
                act = { kind: "collect", node: S.nearNode,
                    label: InselAdventure.capital(item.verb),
                    prompt: phrase("prompt.press", { action: phrase("prompt.verbItem", { item: item.label, verb: item.verb }) }),
                    x: S.nearNode.x, z: S.nearNode.z,
                    markerScale: S.nearNode.marker };
            } else if (S.nearTree) {
                /* Climbing, shaking, a ladder, another tool: the choice menu knows what there is here. */
                const t = S.nearTree, at = { tree: t, x: t.x, z: t.z, markerScale: treeMark(t) };
                act = actionsHere().some((/** @type {any} */ one) => one.enabled)
                    ? Object.assign({ kind: "choose", label: phrase("prompt.chooseAction"), title: t.label, prompt: phrase("prompt.labelChooseAction", { label: t.label }) }, at)
                    : Tools.held(S, Fells) ? undefined
                        : Object.assign({ kind: "craft", label: phrase("prompt.makeAxe"), prompt: phrase("prompt.treeNeedAxeKey") }, at);
            } else if (hole) {
                const { age, info: fruitInfo } = hole.get(Growth);
                const info = age < fruitInfo.matureDays
                    ? ripensText(hole, Math.max(1, Math.ceil(fruitInfo.matureDays - age)))
                    : isPlantedAppleHole(hole)
                        ? phrase("prompt.ownLabelHasNo", { ownLabel: fruitInfo.ownLabel })
                        : (fruitInfo.regrowHours > 24 ? phrase("prompt.ownLabelWillBear", { ownLabel: fruitInfo.ownLabel, plural: ITEMS[hole.get(Growth).fruit].plural }) : phrase("prompt.ownLabelWillBearPlural", { ownLabel: fruitInfo.ownLabel, plural: ITEMS[hole.get(Growth).fruit].plural }));
                act = { kind: "info", hole: hole, label: fruitInfo.treeLabel,
                    prompt: info, info: info, x: hole.x, z: hole.z, markerScale: 1.5 };
            } else {
                return undefined;
            }
            return act;
        }
        /** The campfire, and everything at the water. */
        function waterPrompt(here) {
            let /** @type {any} */ layable;
            const { wall, fresh, waterAct } = here;
            let act = null;
            if (nearCampfire()) {
                const fire = nearCampfire();
                const glueOpt = InselAdventure.BirchRules.recipeOption("birchGlue", {
                    inv: S.inv, nearFire: true
                });
                /* One dish possible: it is made at once. Several: a choice. */
                const meals = InselAdventure.CookRules.possible(S.inv).concat(InselAdventure.CookRules.besides("always"))
                    .filter(function (type) {
                        return InselAdventure.BirchRules.recipeOption(type, { inv: S.inv, nearFire: true }).enabled;
                    });
                if (meals.length > 1) {
                    act = { kind: "choose", title: phrase("actionMenu.campfire"), label: phrase("prompt.cook"), prompt: phrase("prompt.grillCookCampfire"),
                        x: fire.x, z: fire.z, markerScale: 1.6 };
                } else if (meals.length) {
                    act = { kind: "bake", title: phrase("actionMenu.campfire"), meal: meals[0], label: InselAdventure.Catalogs.recipes[meals[0]].label,
                        prompt: InselAdventure.Catalogs.recipes[meals[0]].prompt || phrase("prompt.campfireTitle", { title: InselAdventure.Catalogs.recipes[meals[0]].title }),
                        x: fire.x, z: fire.z, markerScale: 1.6 };
                } else {
                    act = { kind: "glue", title: phrase("actionMenu.campfire"), label: phrase("prompt.birchGlue"),
                        prompt: glueOpt.enabled ? phrase("prompt.makeBirchGlueCampfire") : glueOpt.reason === glueOpt.recipe.using ? phrase("prompt.makeBirchGlueCampfireNeed") : phrase("prompt.makeBirchGlueCampfireNeed2"),
                        x: fire.x, z: fire.z, markerScale: 1.6 };
                }
            } else if ((layable = S.tools.equipped === "hand" && !S.swimming && CatchesFish.offer(game.entities))) {
                act = { kind: "placeFishTrap", trap: { world: game.entities, id: layable.id }, label: layable.words.layShort, prompt: layable.prompt, x: layable.x, z: layable.z, markerScale: 0.9 };
            } else if (waterAct === "fill") {
                act = { kind: "fill", src: fresh, label: phrase("prompt.fillVessel"),
                    prompt: phrase("drinking.fill." + fresh.place),
                    x: fresh.x, z: fresh.z, markerScale: 1.7 };
            } else if (waterAct === "drink") {
                act = { kind: "drink", src: fresh, label: phrase("prompt.drink"),
                    prompt: InselAdventure.hints(phrase("drinking.drink." + fresh.place), S.vessel.owned && S.vessel.water < 3 && phrase("prompt.fillDrinkingVessel")),
                    x: fresh.x, z: fresh.z, markerScale: 1.7 };
            } else if (wall) {
                act = { kind: "climb", spot: wall, label: phrase("prompt.climb"), x: S.px, z: S.pz, markerScale: 1, prompt: phrase("prompt.pushAgainstWallPressClimb", { grip: InselAdventure.Climbing.ClimbRules.gripName(wall.surface.at().grip, false) }) };
            } else if (waterAct === "saltDrink") {
                /* Neutral drink action only: no seawater hint until the player
                   actually selects it (see saltWaterHint). */
                act = { kind: "saltDrink", label: phrase("prompt.drink"),
                    prompt: phrase("prompt.drink2"),
                    x: S.px, z: S.pz, markerScale: 1.7 };
            } else if (S.swimming) {
                act = { kind: "info", label: phrase("prompt.action"),
                    prompt: phrase("prompt.holdDiveSearchBottom"),
                    info: phrase("prompt.holdDiveWatchAir"),
                    x: S.px, z: S.pz, markerScale: 1.4 };
            } else {
                return undefined;
            }
            return act;
        }
        /** The size of the marker at a tree. @param {any} tree */
        function treeMark(tree) {
            return MARK.tree + tree.s * MARK.treeSize;
        }
        /* ---------- What the tool in the hand would do ---------- */
        /** It is at work already: the bow is drawn, a piece is being placed, the line is out. */
        function atWorkPrompt() {
            let act = null;
            if (aim.draw.drawing) {
                act = { kind: aim.skill.action, label: aim.skill.says("loose"),
                    prompt: aim.skill.telling(game), x: S.px, z: S.pz, markerScale: 1 };
            } else if (game.siting && !S.swimming) {
                act = sitingAction();
            } else if (parts.chosen && !S.swimming) {
                act = placingAction();
            } else if (fishing.phase === "bite") {
                act = { kind: "reel", label: phrase("prompt.reelNow"),
                    prompt: phrase("prompt.biteQuickReel"),
                    x: fishing.x, z: fishing.z, markerScale: 0.8 };
            } else if (fishing.phase === "waiting" || fishing.phase === "casting") {
                const seenFish = seaLife.visibleFishNear(fishing.x, fishing.z, InselAdventure.GameData.fishing.seen);
                act = { kind: "reel", label: phrase("prompt.reel"),
                    prompt: fishing.phase === "casting"
                        ? phrase("prompt.castingLine")
                        : !Items.carried(S, Bait)
                            ? phrase("prompt.noFishBitesWithout")
                            : (seenFish.count > 0
                                ? phrase("prompt.fishFloatNibblingEarthworm")
                                : phrase("prompt.quietWaterAroundFloat")),
                    x: fishing.x, z: fishing.z, markerScale: 0.8 };
            } else {
                return undefined;
            }
            return act;
        }
        /** Animals: one to cut up, one for the net. */
        function gamePrompt(/** @type {any} */ here) {
            return Tools.held(S, Butchers) && huntAction() || netTool(here.forward) || undefined;
        }
        /** Stone, rock and veins of ore. */
        function rockPrompt(/** @type {any} */ here) {
            const { heading } = here, breaks = Tools.held(S, Breaks), bd = S.nearBoulder;
            let act = null;
            if (breaks && S.nearNode && Wilds.ability(S.nearNode.type, Shatters) &&
          (!bd || InselAdventure.ActionSector.score(S.px, S.pz, heading, S.nearNode.x, S.nearNode.z, 0) <=
            InselAdventure.ActionSector.score(S.px, S.pz, heading, bd.x, bd.z, bd.s * MARK.boulderGirth))) {
                act = { kind: "smashStonePile", node: S.nearNode, label: phrase("prompt.smashStonePile"), prompt: breaks.says("breakPile"),
                    x: S.nearNode.x, z: S.nearNode.z, markerScale: S.nearNode.marker };
            } else if (breaks && bd) {
                act = { kind: "smash", boulder: bd, label: Wilds.says(bd.kind, "smash"), prompt: breaks.says("breakRock", { blows: bd.hitsLeft }),
                    x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 };
            } else if (rockFaceHere()) {
                const face = rockFaceHere();
                const spotHere = InselAdventure.MiningRules.spotNear(game.mineSpots, face.x, face.y, face.z);
                const tiredHere = spotHere && InselAdventure.MiningRules.exhausted(spotHere, absHours());
                act = { kind: "mine", face: face, label: face.clears ? phrase("prompt.clearRubble") : face.ore ? phrase("prompt.mineVein") : phrase("prompt.mineRock"),
                    prompt: face.clears ? Tools.held(S, Mines).says("clearFall", { left: face.left })
                        : face.ore ? (tiredHere ? phrase("prompt.breakLabelOutVein", { label: ITEMS[face.ore].label }) : phrase("prompt.breakLabelOutVein2", { label: ITEMS[face.ore].label }))
                            : tiredHere
                                ? phrase("prompt.mineRockSpotExhausted")
                                : phrase("prompt.mineRockStoneRare"),
                    x: face.x, z: face.z, markerScale: 1.1 };
            } else {
                return undefined;
            }
            return act;
        }
        /** The piece of the base the hammer is aimed at. */
        function piecePrompt() {
            if (!parts.aimed) {
                return undefined;
            }
            return { kind: "part", hit: parts.aimed, label: phrase("prompt.buildingPart"),
                prompt: phrase("prompt.partUpgradeTearDown", { part: partName(parts.aimed.piece) }), x: S.px, z: S.pz, markerScale: 1 };
        }
        /** Reeds, a trunk on the ground, a tree. */
        function woodPrompt(/** @type {any} */ here) {
            const { windfall } = here, reeds = Tools.held(S, CutsReed), cuts = Tools.held(S, CutsLogs);
            const prunes = Tools.held(S, Prunes), fells = Tools.held(S, Fells), t = S.nearTree, bark = treeCan(t, Peels) && Tools.held(S, TakesBark);
            const at = t && { tree: t, x: t.x, z: t.z, markerScale: treeMark(t) };
            if (S.nearReed && reeds) {
                return { kind: "cutReed", clump: S.nearReed, label: Wilds.says(S.nearReed.kind, "cut"), prompt: reeds.says("reedPrompt"),
                    x: S.nearReed.x, z: S.nearReed.z, markerScale: 0.9 };
            }
            if (windfall && cuts && (!t || windfall.reach < Math.hypot(t.x - S.px, t.z - S.pz) - 0.6)) {
                return { kind: "cutUp", windfall: windfall, tree: windfall.tree, label: cuts.says("cut"), prompt: cuts.says("cutPrompt", { label: windfall.label, left: windfall.left }),
                    x: windfall.x, z: windfall.z, markerScale: 0.9 };
            }
            if (!t) {
                return undefined;
            }
            if (prunes) {
                const pruneN = pruneLeft(t);
                return Object.assign(pruneN >= 1
                    ? { kind: "prune", label: phrase("prompt.cutOffBranches"), prompt: prunes.says("prunePrompt", { label: t.label, pruneN }) }
                    : { kind: "info", label: t.label, prompt: phrase("prompt.labelHasBeenPruned", { label: t.label }), info: phrase("prompt.treeHasBeenPruned") }, at);
            }
            if (bark) {
                const strips = barkStripsLeft(t);
                return Object.assign(strips >= 1
                    ? { kind: "cutBark", label: phrase("prompt.cutBark"), prompt: phrase("prompt.labelCutBirchBark", { label: t.label, strips }) }
                    : { kind: "info", label: t.label, prompt: phrase("prompt.labelHasBeenStripped", { label: t.label }), info: phrase("prompt.birchHasBeenStripped") }, at);
            }
            if (fells && fells.can(t)) {
                return Object.assign({ kind: "chop", label: fells.says("fell"), prompt: fells.says("fellPrompt", { label: t.label, blows: fells.left(t) }) }, at);
            }
            if (isGiantTree(t) && (fells || cuts)) {
                return Object.assign({ kind: "giantInfo", label: t.label, prompt: phrase("prompt.labelAncientGiantFar", { label: t.label, tool: TOOLS[S.tools.equipped].label }) }, at);
            }
            return undefined;
        }
        /** Tall grass in front; whoever mows a path is not stopped by a tree beside it. */
        function grassPrompt() {
            const spot = tallGrassAhead();
            return spot ? { kind: "cutGrass", spot: spot, label: phrase("prompt.cutGrass"), prompt: Tools.held(S, CutsGrass).says("grassPrompt"),
                x: spot.x, z: spot.z, markerScale: spot.r } : undefined;
        }
        /** The line, where there is water to cast it into. */
        function rodPrompt() {
            if (!waterAhead()) {
                return undefined;
            }
            let act = null;
            const worms = Items.count(S, Bait), castSeen = seaLife.visibleFishNear(
                S.px + Math.sin(controlHeading()) * 10, S.pz + Math.cos(controlHeading()) * 10, 7);
            act = { kind: "cast", label: Tools.held(S, CastsLine).says("aim"),
                prompt: !worms ? phrase("prompt.castFishingRodBut") : (castSeen.count > 0 ? phrase("prompt.castFishingRodEarthworm", { worms: worms }) : phrase("prompt.castFishingRodEarthwormBait", { worms: worms })),
                x: S.px + Math.sin(controlHeading()) * 9, z: S.pz + Math.cos(controlHeading()) * 9,
                markerScale: 0.9 };
            return act;
        }
        /** Nothing in front of it: what the tool in hand does on open ground. */
        function groundPrompt() {
            let act = null;
            const shoots = Tools.held(S, Shoots), throws = Tools.held(S, Throws), little = Tools.held(S, DigsLittle), digs = Tools.held(S, Digs);
            if (shoots && !S.swimming) {
                act = { kind: "shoot", label: shoots.says("aim"), prompt: shoots.says("holdPrompt", { arrows: S.inv[shoots.missile] || 0 }),
                    x: S.px, z: S.pz, markerScale: 1 };
            } else if (throws && !S.swimming && !game.thrownSpear) {
                const prey = nearestAnimal(throws.settings.thrust.reach, true);
                const target = !prey && InselAdventure.Hunt.pick({ x: S.px, y: S.py, z: S.pz }, controlHeading(), throws.settings.sees, gameAround());
                act = prey
                    ? { kind: "thrustSpear", animal: prey, label: throws.says("thrust"), prompt: throws.says("thrustPrompt"),
                        x: prey.x, z: prey.z, markerScale: 0.9 }
                    : target
                        ? { kind: "throwSpear", label: throws.says("aim"),
                            prompt: throws.says("holdAt", { animal: nameOf(target), meters: Math.round(Math.hypot(target.x - S.px, target.z - S.pz)) }),
                            x: target.x, z: target.z, markerScale: 1.1 }
                        : { kind: "throwSpear", label: throws.says("aim"), prompt: throws.says("holdPrompt"), x: S.px, z: S.pz, markerScale: 1 };
            } else if (little && !S.swimming) {
                const small = digSpot("trowel");
                act = { kind: "trowelDig", label: phrase("prompt.digLittle"), prompt: little.says("digPrompt"),
                    x: small.x, z: small.z, markerScale: 0.45 };
            } else if (digs) {
                const spot = digSpot();
                const digReason = digBlockReason(spot);
                act = digReason
                    ? { kind: "info", label: phrase("prompt.dig"), prompt: digReason, info: digReason,
                        x: spot.x, z: spot.z, markerScale: 1.05 }
                    : { kind: "dig", label: phrase("prompt.dig"),
                        prompt: phrase("prompt.digHoleDigTrench"),
                        x: spot.x, z: spot.z, markerScale: 1.05 };
            } else {
                return undefined;
            }
            return act;
        }
        function nearestInteract() {
            /* One selection rule for every control mode: only what lies in
               the forward sector around the control heading (mouse aim or
               facing) can be meant, nearest the centre line first. Nothing
               behind the player is ever selected. */
            const heading = controlHeading();
            function forward(x, z, r) {
                return InselAdventure.ActionSector.inSectorRadius(S.px, S.pz, heading, x, z, 1e9, r || 0);
            }
            findTargets(heading, forward);
            const prompt = $("prompt");
            if (S.mode !== "playing" || S.sleeping || S.inventoryOpen || choiceMenuOpen()) {
                const choice = choiceMenuOpen() ? game.choiceText : "";
                if (choice) {
                    setHtml(prompt, choice);
                }
                prompt.classList.toggle("show", !!choice); markerGoal.on = false;
                hideActionSector();
                return;
            }
            const wall = game.climbing.climbSpot(), windfall = S.swimming || game.climbing.climb ? null : nearestWindfall();
            const hole = S.nearHole, find = S.swimming && !S.diving ? null : places.nearestFind(S.px, S.py, S.pz);
            const door = S.swimming ? null : parts.nearestDoor(S.px, S.py, S.pz, heading);
            const fresh = freshWaterNear();
            const waterAct = InselAdventure.DrinkRules.contextAction(drinkContext(fresh));
            let seaPickup = seaLife.nearestPickup(S.px, S.py, S.pz, S.diving ? 2.1 : 1.9, S.diving);
            if (seaPickup && !forward(seaPickup.x, seaPickup.z)) {
                seaPickup = null;
            }
            let foragePickup = S.swimming ? null : forage.nearestPickup(S.px, S.pz, 2.0);
            if (foragePickup && !forward(foragePickup.x, foragePickup.z)) {
                foragePickup = null;
            }
            let fallen = S.swimming || game.climbing.climb ? null : nearestFallenApple(2.3);
            if (fallen && !forward(fallen.x, fallen.z)) {
                fallen = null;
            }
            const here = { wall, windfall, hole, find, door, fresh, waterAct, seaPickup, foragePickup, fallen, heading, forward };
            /** The first group that knows something to do decides; undefined means: not my business. @param {any[]} groups @returns {any} */
            function first(groups) {
                let /** @type {any} */ act = null;
                groups.some(function (prompts) {
                    const found = prompts(here);
                    if (found !== undefined) {
                        act = found;
                    }
                    return found !== undefined;
                });
                /* The sector is the truth about where one acts: a target outside it is no target, however
                   near it stands. What happens where one stands, and the cast line, stay exempt. */
                return act && ["sleep", "reel", "climbing", "stand"].indexOf(act.kind) < 0 &&
          !forward(act.x, act.z, act.kind === "smash" && act.boulder ? act.boulder.s * MARK.boulderGirth : 0) ? null : act;
            }
            const idle = !game.openCabinet && !S.resting && !game.climbing.climb;
            const tool = idle ? first([atWorkPrompt, gamePrompt, rockPrompt, piecePrompt, woodPrompt, fieldTool, grassPrompt, () => trenchAction() || undefined, rodPrompt, groundPrompt]) : null;
            /* While aiming, placing or fishing there is nothing else to do; placing is on both buttons. */
            const atWork = !!tool && atWorkPrompt() !== undefined;
            const act = atWork ? (["place", "site"].includes(tool.kind) ? tool : null) : choiceHere(netHint(reedHint(fieldHere(first([
                busyPrompt, () => huntAction() || undefined, doorPrompt, workshopPrompt, workPrompt, plantedPrompt, pickupPrompt, treePrompt, waterPrompt
            ]))), forward), wall);
            S.nearAction = act; S.toolAction = tool;
            updateActionSector(tool, windfall);
            showPrompt(act, tool);
            /* Autofocus marker: a small quiet dot at the selected target. With the mouse the centre dot
               aims instead, so no marker. Nothing to point at where the player already stands. */
            const goal = [act, tool].find((one) => one && Math.hypot(one.x - S.px, one.z - S.pz) > 0.35);
            markerGoal.on = !!goal;
            if (goal) {
                markerGoal.x = goal.x; markerGoal.z = goal.z;
                markerGoal.y = goal.kind === "netAnimal" ? goal.y
                    : goal.kind === "sleep" && goal.spot.ref.has(House)
                        ? goal.spot.ref.get(House).floorY + 0.15
                        : goal.kind === "sleep" && goal.spot.ref.y != null ? goal.spot.ref.y + 0.15
                            : goal.kind === "reel" || goal.kind === "cast"
                                ? waterLevelAt(goal.x, goal.z) + 0.07 : null;
            }
        }
        /** Reeds stand where one drinks: mention them, but leave the water first. @param {any} act */
        function reedHint(act) {
            if (!S.nearReed || Tools.held(S, CutsReed) || act && act.kind !== "fill" && act.kind !== "drink") {
                return act;
            }
            const blade = Tools.choose(S, CutsReed), hint = blade ? blade.says("reedTake") : Wilds.says(S.nearReed.kind, "needsToolHint");
            if (act) {
                act.prompt += " · " + hint;
                return act;
            }
            return Object.assign({ prompt: hint, x: S.nearReed.x, z: S.nearReed.z, markerScale: 0.9 },
                blade ? { kind: "equip", tool: blade.tool, label: blade.says("take") } : { kind: "craft", label: phrase("prompt.makeKnife") });
        }
        /** One thing to do is done at once; where there are more, the action becomes the choice of them. @param {any} act @param {any} wall */
        function choiceHere(act, wall) {
            const water = !!act && BESIDE_WALL.includes(act.kind);
            if (!act || PlayerActions.isCollect(act) || !(water ? wall : CHOICES.includes(act.kind)) ||
          act.kind === "workshop" && !act.workshop.settings.also.length) {
                return act;
            }
            const able = actionsHere().filter((/** @type {any} */ one) => one.enabled);
            if (able.length + (water ? 1 : 0) > 1) {
                const title = act.title || S.nearTree && S.nearTree.label || "";
                return Object.assign({}, act, { kind: "choose", label: phrase("prompt.chooseAction"), title, first: water ? act : null,
                    prompt: ["choose", "fishTrap"].includes(act.kind) ? act.prompt : title ? phrase("prompt.labelChooseAction", { label: title }) : phrase("prompt.chooseHere") });
            }
            return ["choose", "workshop"].includes(act.kind) && able.length ? Object.assign({}, act, { kind: "entry", entry: able[0], label: able[0].title, prompt: phrase("prompt.labelClimbTitle", { label: act.title, climbTitle: able[0].title }) }) : act;
        }
        /** Both actions in one line, each with the key as bound, not as printed in the texts. @param {any} act @param {any} tool */
        function showPrompt(act, tool) {
            const prompt = $("prompt"), label = (/** @type {string} */ id) => InselAdventure.GameSettings.label(boundCode && boundCode(id));
            const /** @type {Record<string, string>} */ keys = { E: label("interact"), F: label("collect"), G: label("choice") };
            /** @param {string} text @param {string} [use] what stands for E */
            function keyed(text, use) {
                return text ? text.replace(/<b>([^<]+)<\/b>/g, (all, key) => keys[key] ? "<b>" + (key === "E" && use || keys[key]) + "</b>" : all) : text;
            }
            /* Where E goes to the tool, the world keeps quiet. */
            const world = act && !(tool && act !== tool && PlayerActions.yieldsTo(act, tool)) ? act : null, both = tool && tool !== world ? tool : null;
            const text = InselAdventure.hints(world && keyed(world.prompt), both && keyed(both.prompt, phrase("prompt.leftClick")));
            if (text) {
                setHtml(prompt, text);
            }
            prompt.classList.toggle("show", !!text && (!game.fourShown || !!act && InselAdventure.GameData.fourButtons.notes.includes(act.kind)));
        }

        return {
            setHtml, nearestInteract
        };
    }

    InselAdventure.InteractionPrompt = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.InteractionPrompt;
    }
})(typeof window !== "undefined" ? window : globalThis);
