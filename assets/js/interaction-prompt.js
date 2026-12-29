/**
 * Insel Adventure - what E and F do right now: finds what the player means and shows
 * the prompt, the buttons and the marker for it. Collectibles (isCollect) light
 * the collect button and name the collect key, everything else the action
 * button and the interact key. PlayerActions carries it out.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    var phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        var {
            waterLevelAt, isBirch, forestStreamer, treeGrid, reedBeds, seaLife, forage, ITEMS, nodes, controlHeading, markerGoal, hideActionSector,
            updateActionSector, places, S, parts, craftContext, TOOLS,
            nearCampfire, partName, placingAction, sitingAction, rockFaceHere, pruneLeft, bowAim, nearestAnimal, nameOf, gameAround, huntAction, stuckArrowNear,
            nutsLeft, isPlantedAppleHole, plantedAppleTree, applesLeft, appleReserve, nearestFallenApple, netAction, fishing, castSpot, nearestCabinet,
            absHours, nearestWindfall, nearestBoulder, barkStripsLeft, tallGrassAhead, fieldAction, isGiantTree,
            digSpot, digBlockReason, trenchAction, choiceMenuOpen, actionsHere, nearestSleepSpot, freshWaterNear, drinkContext,
            boundCode, isCollect
        } = game;
        var $ = function (id) {
            return document.getElementById(id);
        };
        var { CatchesFish, Container, House, Workshop } = InselAdventure.Abilities;

        var Tools = InselAdventure.Tools, { Breaks, CutsGrass, CutsLogs, CutsReed, Digs, DigsLittle, Fells, Mines, Prunes, Shoots, TakesBark, Throws } = InselAdventure.ToolAbilities;
        var Items = InselAdventure.Items, { Bait, Poisonous } = InselAdventure.ItemAbilities;
        var Wilds = InselAdventure.Wilds, { Shatters } = InselAdventure.WildAbilities;

        /** Write markup only when it changed: the browser lays out every write again. */
        function setHtml(el, html) {
            if (el.__html === html) {
                return;
            }
            el.__html = html;
            el.innerHTML = html;
        }
        var { Growth, Hollow, Seep } = InselAdventure.Abilities;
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
            S.nearAction = null;
            var i, dx, dz, d;
            var bestNode = Infinity;
            for (i = 0; i < nodes.length; i++) {
                var n = nodes[i];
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
                if (n.type === "apple" && applesLeft(n.tree) <= 0) {
                    continue;
                }
                d = Math.hypot(dx, dz);
                if (d > 3.4) {
                    continue;
                }
                var nodeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, n.x, n.z, 0);
                if (nodeScore < bestNode) {
                    bestNode = nodeScore; S.nearNode = n;
                }
            }
            var bestHole = Infinity;
            game.entities.with(Hollow).forEach(function (/** @type {any} */ e) {
                /* A filled-in patch is no hole: no menu, no prompt, and it does not block digging there. */
                var hollow = e.get(Hollow);
                if (hollow.filled || Math.hypot(e.x - S.px, e.z - S.pz) > hollow.settings.reach) {
                    return;
                }
                var holeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, e.x, e.z, 0.6);
                if (holeScore < bestHole) {
                    bestHole = holeScore; S.nearHole = e;
                }
            });
            var cellX = Math.floor(S.px / 40), cellZ = Math.floor(S.pz / 40);
            var bestTree = 1e9;
            for (var gx = cellX - 1; gx <= cellX + 1; gx++) {
                for (var gz = cellZ - 1; gz <= cellZ + 1; gz++) {
                    var cell = treeGrid[gx + "," + gz];
                    if (!cell) {
                        continue;
                    }
                    for (i = 0; i < cell.length; i++) {
                        var tree = cell[i];
                        if (tree.felled) {
                            continue;
                        }
                        dx = tree.x - S.px; dz = tree.z - S.pz;
                        d = Math.hypot(dx, dz);
                        var reach = 3.3 + (tree.collider ? tree.collider.r * 0.55 : 0);
                        if (d > reach) {
                            continue;
                        }
                        var treeScore = InselAdventure.ActionSector.score(S.px, S.pz, heading, tree.x, tree.z,
                            tree.collider ? tree.collider.r : 0.3);
                        if (treeScore >= bestTree) {
                            continue;
                        }
                        bestTree = treeScore;
                        S.nearTree = tree;
                    }
                }
            }
            var streamed = forestStreamer.nearestTree(S.px, S.pz, heading);
            if (streamed && streamed.dist < bestTree) {
                S.nearTree = streamed.tree;
            }
            /* What grows up on the hill cannot be reached from a cave below. */
            var under = places.inside(S.px, S.pz, S.py);
            if (under && under.field) {
                S.nearNode = S.nearTree = S.nearHole = null;
            }
        }
        /** Something is already going on: aiming, an open chest, resting, climbing. */
        function busyPrompt() {
            var act = null;
            if (bowAim.draw.drawing) {
                act = { kind: bowAim.weapon.action, label: bowAim.weapon.says("loose"),
                    prompt: bowAim.weapon.says("flight", { arrows: S.inv[bowAim.weapon.missile] || 0 }), x: S.px, z: S.pz, markerScale: 1 };
            } else if (game.openCabinet) {
                act = { kind: "cabinet", cabinet: game.openCabinet, label: phrase("prompt.close"),
                    prompt: game.openCabinet.get(Container).says("isOpen"),
                    x: game.openCabinet.x, z: game.openCabinet.z, markerScale: 1.8 };
            } else if (S.resting) {
                act = S.restingOn === "cart" ? { kind: "stand", label: phrase("prompt.getOut"), prompt: phrase("prompt.rollGetOut"), x: S.px, z: S.pz, markerScale: 1.6 } : { kind: "stand", label: phrase("prompt.standUp"),
                    prompt: phrase("prompt.standUpStaminaRecovers"),
                    x: S.px, z: S.pz, markerScale: 1.6 };
            } else if (game.climbing.climb) {
                var palm = game.climbing.climb.tree && game.climbing.climb.tree.type === "palm";
                var appleTree = game.climbing.climb.tree && game.climbing.climb.tree.type === "apple";
                var nuts = palm ? nutsLeft(game.climbing.climb.tree) : 0;
                var hanging = appleTree ? applesLeft(game.climbing.climb.tree) : 0;
                var atCrown = (palm || appleTree) && game.climbing.climb.surface.atCrown;
                act = palm ? { kind: "climbing",
                    label: atCrown && nuts === 0 ? phrase("prompt.noRipeNuts") : phrase("prompt.pickCoconuts"),
                    x: S.px, z: S.pz, markerScale: 1,
                    prompt: game.climbing.climb.done ? "" : atCrown
                        ? (nuts > 0
                            ? phrase("prompt.pickCoconutsNutsRipe", { nuts })
                            : phrase("prompt.noRipeCoconutsClimb"))
                        : phrase("prompt.climbCrownPickCoconuts") }
                    : appleTree ? { kind: "climbing",
                        label: atCrown && hanging === 0 ? phrase("prompt.noApplesLeft") : phrase("prompt.pickApples"),
                        x: S.px, z: S.pz, markerScale: 1,
                        prompt: game.climbing.climb.done ? "" : atCrown
                            ? (hanging > 0
                                ? phrase("prompt.pickApplesHangingStill", { hanging })
                                : phrase("prompt.noApplesLeftTree"))
                            : phrase("prompt.climbCrownPickApples") }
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
        var { Leans } = InselAdventure.GearAbilities;
        /** Finds, doors, ladders and storage right in front. */
        function doorPrompt(here) {
            var { wall, find, door } = here;
            var act = null;
            /* With the pickaxe in hand the fall of rock is work, no sight. */
            if (find && find.relic.id === InselAdventure.RelicLog.FALL && rockFaceHere()) {
                return undefined;
            }
            if (game.mineCart.near() && !find) {
                act = { kind: "cart", label: phrase("prompt.get"), prompt: phrase("prompt.getIntoMineCart"), x: S.px, z: S.pz, markerScale: 1 };
            } else if (find) {
                act = { kind: "find", find: find, label: find.fire && find.fire !== "gate" ? phrase("prompt.light") : find.relic.id === InselAdventure.RelicLog.FALL ? phrase("prompt.view") : find.relic.loot || find.gate ? phrase("prompt.open") : find.relic.stays ? phrase("prompt.view") : phrase("prompt.take"),
                    prompt: find.fire && find.fire !== "gate" ? phrase("prompt.lightTitle", { title: find.relic.title }) : find.fire || find.relic.id === InselAdventure.RelicLog.FALL ? phrase("prompt.lookTitle", { title: find.relic.title }) : find.relic.loot || find.gate ? phrase("prompt.openTitle", { title: find.relic.title }) : find.relic.stays ? phrase("prompt.lookTitle", { title: find.relic.title }) : phrase("prompt.takeTitle", { title: find.relic.title }),
                    x: S.px, z: S.pz, markerScale: 1 };
            } else if (game.siting && !S.swimming) {
                act = sitingAction();
            } else if (parts.chosen && !S.swimming) {
                act = placingAction();
            } else if (door && !(parts.aimed && !parts.aimed.piece.has(InselAdventure.PieceAbilities.Swings))) {
                /* With the hammer the piece looked at comes first, a door only when meant. */
                act = { kind: "door", door: door, label: door.piece.get(InselAdventure.PieceAbilities.Swings).open ? phrase("prompt.closeDoor") : phrase("prompt.openDoor"),
                    prompt: door.piece.get(InselAdventure.PieceAbilities.Swings).open ? phrase("prompt.closeDoor2") : phrase("prompt.openDoor2"), x: S.px, z: S.pz, markerScale: 1 };
            } else if (wall && wall.surface.gearOnly) {
                act = { kind: "climb", spot: wall, label: wall.down ? phrase("prompt.climbDown") : phrase("prompt.climbUp"), x: S.px, z: S.pz, markerScale: 1,
                    prompt: wall.surface.upper.get(Leans).says(wall.down ? "downPrompt" : "upPrompt") };
            } else if (wall && wall.safe) {
                act = { kind: "climb", spot: wall, label: wall.down ? phrase("prompt.climbDown2") : phrase("prompt.climb"), x: S.px, z: S.pz, markerScale: 1,
                    prompt: wall.down ? phrase("prompt.climbDownVines") : phrase("prompt.pushAgainstWallPress") };
            } else if (S.nearCabinet) {
                var holds = S.nearCabinet.get(Container);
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
            var place = !S.swimming && Workshop.here(game.entities)[0];
            if (!place) {
                return undefined;
            }
            var shop = place.get(Workshop);
            return { kind: "workshop", workshop: shop, label: shop.words.use, prompt: shop.prompt(craftContext()), x: place.x, z: place.z, markerScale: shop.settings.mark };
        }
        /** Traps, rocks, arrows, beds and pieces of the base. */
        function workPrompt(here) {
            var { heading } = here;
            var act = null, breaks = Tools.held(S, Breaks);
            var trap = CatchesFish.near(game.entities);
            if (trap) {
                var catches = trap.get(CatchesFish), full = catches.total > 0;
                act = { kind: "fishTrap", trap: trap, trapTotal: catches.total, label: catches.says(full ? "empty" : "label"), prompt: catches.prompt(), x: trap.x, z: trap.z, markerScale: 1.0 };
            } else if (breaks && S.nearNode && Wilds.ability(S.nearNode.type, Shatters) &&
          (!S.nearBoulder || InselAdventure.ActionSector.score(S.px, S.pz, heading, S.nearNode.x, S.nearNode.z, 0) <=
            InselAdventure.ActionSector.score(S.px, S.pz, heading, S.nearBoulder.x, S.nearBoulder.z, S.nearBoulder.s * 0.92))) {
                act = { kind: "smashStonePile", node: S.nearNode, label: phrase("prompt.smashStonePile"), prompt: breaks.says("breakPile"),
                    x: S.nearNode.x, z: S.nearNode.z, markerScale: S.nearNode.marker };
            } else if (S.nearBoulder) {
                var bd = S.nearBoulder, breaker = Tools.needed(S, Breaks);
                act = Object.assign({ boulder: bd, x: bd.x, z: bd.z, markerScale: 1.1 + bd.s * 0.75 },
                    breaks ? { kind: "smash", label: phrase("prompt.smash"), prompt: breaks.says("breakRock", { blows: bd.hitsLeft }) }
                        : Tools.choose(S, Breaks) && !S.swimming ? { kind: "equip", tool: breaker.tool, aside: true, label: breaker.says("take"), prompt: breaker.says("breakTake") }
                            : { kind: "info", label: phrase("prompt.rock"), prompt: breaker.says("breakTake"), info: phrase("prompt.equipHammerKey3") });
            } else if (game.thrownSpear && game.thrownSpear.stuck &&
          Math.hypot(game.thrownSpear.x - S.px, game.thrownSpear.z - S.pz) < 3.2) {
                var thrown = Tools.skill(game.thrownSpear.kind, Throws);
                act = { kind: "retrieveSpear", label: thrown.says("pickUp"), prompt: thrown.says("pickUpPrompt"),
                    x: game.thrownSpear.x, z: game.thrownSpear.z, markerScale: 0.8 };
            } else if (stuckArrowNear() && !S.swimming && !game.climbing.climb) {
                var stuckArrow = stuckArrowNear();
                act = { kind: "retrieveArrow", arrow: stuckArrow, label: phrase("prompt.pickUpArrow"),
                    prompt: phrase("prompt.pickUpArrowAgain"),
                    x: stuckArrow.x, z: stuckArrow.z, markerScale: 0.7 };
            } else if (rockFaceHere()) {
                var face = rockFaceHere();
                var spotHere = InselAdventure.MiningRules.spotNear(game.mineSpots, face.x, face.y, face.z);
                var tiredHere = spotHere && InselAdventure.MiningRules.exhausted(spotHere, absHours());
                act = { kind: "mine", face: face, label: face.fall ? phrase("prompt.clearRubble") : face.ore ? phrase("prompt.mineVein") : phrase("prompt.mineRock"),
                    prompt: face.fall ? Tools.held(S, Mines).says("clearFall", { left: face.left })
                        : face.ore ? (tiredHere ? phrase("prompt.breakLabelOutVein", { label: ITEMS[face.ore].label }) : phrase("prompt.breakLabelOutVein2", { label: ITEMS[face.ore].label }))
                            : tiredHere
                                ? phrase("prompt.mineRockSpotExhausted")
                                : phrase("prompt.mineRockStoneRare"),
                    x: face.x, z: face.z, markerScale: 1.1 };
            } else if (S.nearSleep) {
                act = { kind: "sleep", spot: S.nearSleep,
                    label: phrase("prompt.sleep"),
                    prompt: InselAdventure.Catalogs.buildings[S.nearSleep.kind].prompt,
                    x: S.nearSleep.x, z: S.nearSleep.z, markerScale: 2.2 };
            } else if (parts.aimed) {
                act = { kind: "part", hit: parts.aimed, label: phrase("prompt.buildingPart"),
                    prompt: phrase("prompt.partUpgradeTearDown", { part: partName(parts.aimed.piece) }), x: S.px, z: S.pz, markerScale: 1 };
            } else {
                return undefined;
            }
            return act;
        }
        /** Apples in the grass and what grows in planted pits. */
        function plantedPrompt(here) {
            var { hole, fallen } = here;
            var act = null;
            if (fallen) {
                act = { kind: "fallenApple", apple: fallen, label: phrase("prompt.pickUpApple"),
                    prompt: phrase("prompt.pickUpApple2"),
                    x: fallen.x, z: fallen.z, markerScale: 0.55 };
            } else if (hole && isPlantedAppleHole(hole) && hole.get(Growth).mature) {
                var own = plantedAppleTree(hole);
                var ownLeft = applesLeft(own), ownSpot = game.climbing.plantedClimbSpot(hole);
                if (ownLeft > appleReserve(own)) {
                    act = { kind: "shakeApples", tree: own, label: phrase("prompt.shakeTree"),
                        prompt: phrase("prompt.shakeAppleTreeOwn", { ownLeft }),
                        x: hole.x, z: hole.z, markerScale: 1.5 };
                } else if (ownLeft > 0 && ownSpot && S.tools.equipped === "hand") {
                    act = { kind: "climb", spot: ownSpot, label: phrase("prompt.climbUp2"),
                        prompt: phrase("prompt.applesLeftOwnLeft", { ownLeft }),
                        x: hole.x, z: hole.z, markerScale: 1.5 };
                } else if (ownLeft > 0) {
                    act = { kind: "choose", label: phrase("prompt.chooseAction"),
                        prompt: phrase("prompt.applesLeftOwnLeftThey", { ownLeft }),
                        x: hole.x, z: hole.z, markerScale: 1.5 };
                } else {
                    act = { kind: "info", hole: hole, label: phrase("prompt.appleTree"),
                        prompt: phrase("prompt.appleTreeHasNo"),
                        info: phrase("prompt.appleTreeHasNoApples"),
                        x: hole.x, z: hole.z, markerScale: 1.5 };
                }
            } else if (hole && hole.get(Growth).ripe) {
                var harvestType = hole.get(Growth).fruit;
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
        /** The rod, and what lies about to be picked up or cut. */
        function pickupPrompt(here) {
            var { windfall, seaPickup, foragePickup } = here;
            var act = null, reeds = Tools.held(S, CutsReed);
            if (fishing.phase === "bite") {
                act = { kind: "reel", label: phrase("prompt.reelNow"),
                    prompt: phrase("prompt.biteQuickReel"),
                    x: fishing.x, z: fishing.z, markerScale: 0.8 };
            } else if (fishing.phase === "waiting" || fishing.phase === "casting") {
                var seenFish = seaLife.visibleFishNear(fishing.x, fishing.z, InselAdventure.GameData.fishing.seen);
                act = { kind: "reel", label: phrase("prompt.reel"),
                    prompt: fishing.phase === "casting"
                        ? phrase("prompt.castingLine")
                        : !Items.carried(S, Bait)
                            ? phrase("prompt.noFishBitesWithout")
                            : (seenFish.count > 0
                                ? phrase("prompt.fishFloatNibblingEarthworm")
                                : phrase("prompt.quietWaterAroundFloat")),
                    x: fishing.x, z: fishing.z, markerScale: 0.8 };
            } else if (seaPickup) {
                var seaLabel = ITEMS[seaPickup.type].label;
                act = { kind: "seaPickup", pickup: seaPickup,
                    label: seaPickup.fish ? phrase("prompt.catchFish") : phrase("prompt.pickUp"),
                    prompt: seaPickup.fish ? phrase("prompt.catchSeaLabel", { seaLabel }) : phrase("prompt.pickUpSeaLabel", { seaLabel }),
                    x: seaPickup.x, z: seaPickup.z, markerScale: 0.55 };
            } else if (foragePickup) {
                var forageLabel = ITEMS[foragePickup.type].label;
                act = { kind: "foragePickup", pickup: foragePickup, label: phrase("prompt.pick"),
                    prompt: Items.trait(foragePickup.type, Poisonous) ? phrase("prompt.pickForageLabelPoisonous", { forageLabel }) : phrase("prompt.pickForageLabel", { forageLabel }),
                    x: foragePickup.x, z: foragePickup.z, markerScale: 0.55 };
            } else if (S.nearReed && reeds) {
                act = { kind: "cutReed", clump: S.nearReed, label: Wilds.says(S.nearReed.kind, "cut"), prompt: reeds.says("reedPrompt"),
                    x: S.nearReed.x, z: S.nearReed.z, markerScale: 0.9 };
            } else if (S.diving) {
                act = { kind: "diveSearch", label: phrase("prompt.searchBottom"),
                    prompt: phrase("prompt.searchBottomShellsStarfish"),
                    x: S.px, z: S.pz, markerScale: 1.1 };
            } else if (windfall && (!S.nearTree || windfall.reach < Math.hypot(S.nearTree.x - S.px, S.nearTree.z - S.pz) - 0.6)) {
                var cuts = Tools.held(S, CutsLogs), cutter = cuts || Tools.needed(S, CutsLogs);
                act = Object.assign({ windfall: windfall, tree: windfall.tree, x: windfall.x, z: windfall.z, markerScale: 0.9 },
                    cuts ? { kind: "cutUp", label: cuts.says("cut"), prompt: cuts.says("cutPrompt", { label: windfall.label, left: windfall.left }) }
                        : { kind: "equip", tool: cutter.tool, label: cutter.says("take"), prompt: cutter.says("cutTake") });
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
            var { hole } = here;
            var act = null;
            if (S.nearNode && S.nearNode.type === "apple") {
                var appleTarget = S.nearNode.tree;
                var hangingLeft = applesLeft(appleTarget);
                var trunkSpot = game.climbing.treeClimbSpot(appleTarget);
                if (hangingLeft > appleReserve(appleTarget)) {
                    act = { kind: "shakeApples", tree: appleTarget, label: phrase("prompt.shakeTree"),
                        prompt: phrase("prompt.shakeAppleTreeHanging", { hangingLeft }),
                        x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
                } else if (trunkSpot && S.tools.equipped === "hand") {
                    act = { kind: "climb", spot: trunkSpot, label: phrase("prompt.climbUp2"),
                        prompt: phrase("prompt.applesLeftHangingLeft", { hangingLeft }),
                        x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
                } else {
                    act = { kind: "choose", label: phrase("prompt.chooseAction"),
                        prompt: phrase("prompt.applesLeftHangingLeftThey", { hangingLeft }),
                        x: S.nearNode.x, z: S.nearNode.z, markerScale: 1.1 };
                }
            } else if (S.nearNode) {
                var item = ITEMS[S.nearNode.type];
                act = { kind: "collect", node: S.nearNode,
                    label: InselAdventure.capital(item.verb),
                    prompt: phrase("prompt.press", { action: phrase("prompt.verbItem", { item: item.label, verb: item.verb }) }),
                    x: S.nearNode.x, z: S.nearNode.z,
                    markerScale: S.nearNode.marker };
            } else if (S.nearTree) {
                /* The hand decides: what fells trees fells, the empty hand climbs, with any
                   other tool one has to choose. */
                var t = S.nearTree, trunk = game.climbing.treeClimbSpot(t), prunes = Tools.held(S, Prunes), fells = Tools.held(S, Fells);
                var feller = Tools.choose(S, Fells, function (/** @type {any} */ skill) {
                    return skill.can(t);
                });
                if (prunes) {
                    var pruneN = pruneLeft(t);
                    act = pruneN >= 1
                        ? { kind: "prune", tree: t, label: phrase("prompt.cutOffBranches"),
                            prompt: prunes.says("prunePrompt", { label: t.label, pruneN }),
                            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 }
                        : { kind: "info", tree: t, label: t.label,
                            prompt: phrase("prompt.labelHasBeenPruned", { label: t.label }),
                            info: phrase("prompt.treeHasBeenPruned"),
                            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
                } else if (isBirch(t) && Tools.held(S, TakesBark)) {
                    var strips = barkStripsLeft(t);
                    act = strips >= 1
                        ? { kind: "cutBark", tree: t, label: phrase("prompt.cutBark"),
                            prompt: phrase("prompt.labelCutBirchBark", { label: t.label, strips }),
                            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 }
                        : { kind: "info", tree: t, label: t.label,
                            prompt: phrase("prompt.labelHasBeenStripped", { label: t.label }),
                            info: phrase("prompt.birchHasBeenStripped"),
                            x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
                } else if (fells && fells.can(t)) {
                    act = { kind: "chop", tree: t, label: fells.says("fell"), prompt: fells.says("fellPrompt", { label: t.label, blows: fells.left(t) }),
                        x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
                } else if (isGiantTree(t) && (fells || Tools.held(S, CutsLogs))) {
                    act = { kind: "giantInfo", tree: t, label: t.label,
                        prompt: phrase("prompt.labelAncientGiantFar", { label: t.label, tool: TOOLS[S.tools.equipped].label }),
                        x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
                } else if (trunk && S.tools.equipped === "hand") {
                    act = { kind: "climb", spot: trunk, label: game.climbing.climbTitle(t), prompt: trunk.surface.gear ? phrase("prompt.labelClimbTitle", { label: t.label, climbTitle: game.climbing.climbTitle(t) }) : phrase("prompt.climbLabel", { label: t.label }),
                        x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
                } else if (trunk) {
                    act = { kind: "choose", label: phrase("prompt.chooseAction"), prompt: phrase("prompt.labelChooseAction", { label: t.label }),
                        x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
                } else if (feller && !S.swimming) {
                    act = { kind: "equip", tool: feller.tool, aside: true, tree: t, label: feller.says("take"), prompt: feller.says("fellTake", { label: t.label }),
                        x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
                } else {
                    act = { kind: "craft", tree: t, aside: true, label: phrase("prompt.makeAxe"),
                        prompt: phrase("prompt.treeNeedAxeKey"),
                        x: t.x, z: t.z, markerScale: 0.75 + t.s * 0.28 };
                }
            } else if (hole) {
                var { age, info: fruitInfo } = hole.get(Growth);
                var info = age < fruitInfo.matureDays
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
            var /** @type {any} */ layable;
            var { wall, fresh, waterAct } = here;
            var act = null;
            if (nearCampfire()) {
                var fire = nearCampfire();
                var glueOpt = InselAdventure.BirchRules.recipeOption("birchGlue", {
                    inv: S.inv, nearFire: true
                });
                /* One dish possible: E makes it. Several: E asks which. */
                var meals = InselAdventure.CookRules.possible(S.inv).concat(InselAdventure.CookRules.besides("always"))
                    .filter(function (type) {
                        return InselAdventure.BirchRules.recipeOption(type, { inv: S.inv, nearFire: true }).enabled;
                    });
                if (meals.length > 1) {
                    act = { kind: "choose", cooking: true, label: phrase("prompt.cook"), prompt: phrase("prompt.grillCookCampfire"),
                        x: fire.x, z: fire.z, markerScale: 1.6 };
                } else if (meals.length) {
                    act = { kind: "bake", meal: meals[0], label: InselAdventure.Catalogs.recipes[meals[0]].label,
                        prompt: InselAdventure.Catalogs.recipes[meals[0]].prompt || phrase("prompt.campfireTitle", { title: InselAdventure.Catalogs.recipes[meals[0]].title }),
                        x: fire.x, z: fire.z, markerScale: 1.6 };
                } else {
                    act = { kind: "glue", label: phrase("prompt.birchGlue"),
                        prompt: glueOpt.enabled ? phrase("prompt.makeBirchGlueCampfire") : glueOpt.reason === glueOpt.recipe.using ? phrase("prompt.makeBirchGlueCampfireNeed") : phrase("prompt.makeBirchGlueCampfireNeed2"),
                        x: fire.x, z: fire.z, markerScale: 1.6 };
                }
            } else if ((layable = S.tools.equipped === "hand" && !S.swimming && CatchesFish.offer(game.entities))) {
                act = { kind: "placeFishTrap", trap: { world: game.entities, id: layable.id }, label: layable.words.layShort, prompt: layable.prompt, x: layable.x, z: layable.z, markerScale: 0.9 };
            } else if (castSpot()) {
                var worms = Items.count(S, Bait), castSeen = seaLife.visibleFishNear(
                    S.px + Math.sin(controlHeading()) * 10, S.pz + Math.cos(controlHeading()) * 10, 7);
                act = { kind: "cast", label: phrase("prompt.castLine"),
                    prompt: !worms ? phrase("prompt.castFishingRodBut") : (castSeen.count > 0 ? phrase("prompt.castFishingRodEarthworm", { worms: worms }) : phrase("prompt.castFishingRodEarthwormBait", { worms: worms })),
                    x: S.px + Math.sin(controlHeading()) * 9, z: S.pz + Math.cos(controlHeading()) * 9,
                    markerScale: 0.9 };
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
                act = { kind: "info", label: phrase("prompt.dive"),
                    prompt: phrase("prompt.holdDiveSearchBottom"),
                    info: phrase("prompt.holdDiveWatchAir"),
                    x: S.px, z: S.pz, markerScale: 1.4 };
            } else {
                return undefined;
            }
            return act;
        }
        /** Nothing here: what the tool in hand could do. */
        function toolPrompt() {
            var act = null;
            var shoots = Tools.held(S, Shoots), throws = Tools.held(S, Throws), little = Tools.held(S, DigsLittle), digs = Tools.held(S, Digs);
            if (shoots && !S.swimming) {
                act = { kind: "shoot", label: shoots.says("aim"), prompt: shoots.says("holdPrompt", { arrows: S.inv[shoots.missile] || 0 }),
                    x: S.px, z: S.pz, markerScale: 1 };
            } else if (throws && !S.swimming && !game.thrownSpear) {
                var prey = nearestAnimal(throws.settings.thrust.reach, true);
                var target = !prey && InselAdventure.Hunt.pick({ x: S.px, y: S.py, z: S.pz }, controlHeading(), throws.settings.sees, gameAround());
                act = prey
                    ? { kind: "thrustSpear", animal: prey, label: throws.says("thrust"), prompt: throws.says("thrustPrompt"),
                        x: prey.x, z: prey.z, markerScale: 0.9 }
                    : target
                        ? { kind: "throwSpear", label: throws.says("aim"),
                            prompt: throws.says("holdAt", { animal: nameOf(target), meters: Math.round(Math.hypot(target.x - S.px, target.z - S.pz)) }),
                            x: target.x, z: target.z, markerScale: 1.1 }
                        : { kind: "throwSpear", label: throws.says("aim"), prompt: throws.says("holdPrompt"), x: S.px, z: S.pz, markerScale: 1 };
            } else if (little && !S.swimming) {
                var small = digSpot("trowel");
                act = { kind: "trowelDig", label: phrase("prompt.digLittle"), prompt: little.says("digPrompt"),
                    x: small.x, z: small.z, markerScale: 0.45 };
            } else if (digs) {
                var spot = digSpot();
                var digReason = digBlockReason(spot);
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
            var heading = controlHeading();
            function forward(x, z, r) {
                return InselAdventure.ActionSector.inSectorRadius(S.px, S.pz, heading, x, z, 1e9, r || 0);
            }
            findTargets(heading, forward);
            var prompt = $("prompt"), actBtn = $("btnAct"), collectBtn = $("btnCollect");
            if (S.mode !== "playing" || S.sleeping || S.inventoryOpen || choiceMenuOpen()) {
                prompt.classList.remove("show"); markerGoal.on = false;
                hideActionSector();
                actBtn.classList.remove("ready");
                if (collectBtn) {
                    collectBtn.classList.remove("ready");
                }
                $("btnMore").style.display = "none";
                $("btnDescend").style.display = "none";
                return;
            }
            var wall = game.climbing.climbSpot(), windfall = S.swimming || game.climbing.climb ? null : nearestWindfall();
            var hole = S.nearHole, find = S.swimming && !S.diving ? null : places.nearestFind(S.px, S.py, S.pz);
            var door = S.swimming ? null : parts.nearestDoor(S.px, S.py, S.pz, heading);
            var fresh = freshWaterNear();
            var waterAct = InselAdventure.DrinkRules.contextAction(drinkContext(fresh));
            var seaPickup = seaLife.nearestPickup(S.px, S.py, S.pz, S.diving ? 2.1 : 1.9, S.diving);
            if (seaPickup && !forward(seaPickup.x, seaPickup.z)) {
                seaPickup = null;
            }
            var foragePickup = S.swimming ? null : forage.nearestPickup(S.px, S.pz, 2.0);
            if (foragePickup && !forward(foragePickup.x, foragePickup.z)) {
                foragePickup = null;
            }
            var fallen = S.swimming || game.climbing.climb ? null : nearestFallenApple(2.3);
            if (fallen && !forward(fallen.x, fallen.z)) {
                fallen = null;
            }
            var here = { wall, windfall, hole, find, door, fresh, waterAct, seaPickup, foragePickup, fallen, heading };
            /* The first group that knows something to do decides; undefined means: not my business. */
            var /** @type {any} */ act = null;
            [busyPrompt, doorPrompt, workshopPrompt, workPrompt, plantedPrompt, pickupPrompt, treePrompt, waterPrompt, toolPrompt].some(function (prompts) {
                var found = prompts(here);
                if (found !== undefined) {
                    act = found;
                }
                return found !== undefined;
            });
            if (S.nearReed && (!act || act.kind === "fill" || act.kind === "drink")) {
                /* Reeds stand where one drinks: mention them, but leave the water first. */
                var blade = Tools.choose(S, CutsReed), reedHint = blade ? blade.says("reedTake") : Wilds.says(S.nearReed.kind, "needsToolHint");
                if (act) {
                    act.prompt += " · " + reedHint;
                } else {
                    act = Object.assign({ prompt: reedHint, x: S.nearReed.x, z: S.nearReed.z, markerScale: 0.9 },
                        blade ? { kind: "equip", tool: blade.tool, label: blade.says("take") } : { kind: "craft", label: phrase("prompt.makeKnife") });
                }
            }
            /* Whoever mows a path is not stopped by every tree beside it; G still offers the rest. */
            var grassSpot = !act || act.aside || ["choose", "climb", "info"].indexOf(act.kind) >= 0 ? tallGrassAhead() : null;
            if (grassSpot) {
                act = { kind: "cutGrass", spot: grassSpot, label: phrase("prompt.cutGrass"),
                    prompt: Tools.held(S, CutsGrass).says("grassPrompt"),
                    x: grassSpot.x, z: grassSpot.z, markerScale: grassSpot.r };
            }
            act = huntAction() || fieldAction(act) || act;
            act = trenchAction(act) || act;
            act = netAction(act, forward);
            /* The sector is the truth about where E and F act: a target outside
               it is no target, however near it stands. Sleeping where one stands
               and reeling in a cast line stay exempt - both happen here, not
               over there. With no act left, E swings into empty air. */
            if (act && ["sleep", "reel", "climbing", "stand"].indexOf(act.kind) < 0 &&
          !forward(act.x, act.z, act.kind === "smash" && act.boulder ? act.boulder.s * 0.92 : 0)) {
                act = null;
            }
            S.nearAction = act;
            updateActionSector(act, windfall);
            var climbChoice = !!(act && act.kind === "climbing" && game.climbing.climb &&
        (game.climbing.climb.surface.tree || game.climbing.climb.surface.gearOnly) && !game.climbing.climb.done && !game.climbing.climb.pick);
            var more = climbChoice || act && ["choose", "pitMenu", "climbing"].indexOf(act.kind) < 0 && (S.nearTree || S.nearNode || isPlantedAppleHole(S.nearHole) || wall || S.nearReed || act.kind === "sleep" || act.kind === "bake" || act.kind === "mine" || act.kind === "cutGrass" || act.kind === "fishTrap" || act.kind === "workshop" && act.workshop.settings.also.length || act.kind === "placeFishTrap" || act.kind === "door" && parts.aimed) && actionsHere().length > 1;
            $("btnMore").style.display = more ? "" : "none";
            /* Descending gets its own touch button; jump/rest make room for it. */
            $("btnDescend").style.display = climbChoice ? "flex" : "none";
            $("btnJump").style.display = game.climbing.climb ? "none" : "";
            $("btnRest").style.display = game.climbing.climb ? "none" : "";
            /* The keys as bound, not as printed in the texts: E in a prompt is
               the interact key, F the collect key, wherever they now sit. */
            var interactKey = InselAdventure.GameSettings.label(boundCode && boundCode("interact"));
            var collectKey = InselAdventure.GameSettings.label(boundCode && boundCode("collect"));
            function keyed(text) {
                return text ? text.replace("<b>E</b>", "<b>" + interactKey + "</b>")
                    .replace("<b>F</b>", "<b>" + collectKey + "</b>") : text;
            }
            var collectable = isCollect(act);
            /* The stone pile under the hammer: E smashes it, F still collects. */
            var pileCollect = !!(act && act.kind === "smashStonePile");
            if (act) {
                setHtml(prompt, keyed(InselAdventure.hints(act.prompt,
                    pileCollect && phrase("prompt.collectStonePile"),
                    more && !climbChoice && phrase("prompt.otherAction"))));
                prompt.classList.toggle("show", !!act.prompt);
                setHtml(actBtn, (collectable ? phrase("prompt.action") : act.label) +
          " <small>" + interactKey + "</small>");
                actBtn.classList.toggle("ready", !collectable);
                if (collectBtn) {
                    setHtml(collectBtn, (collectable ? act.label
                        : pileCollect ? phrase("prompt.collectStone")
                            : phrase("prompt.gather")) + " <small>" + collectKey + "</small>");
                    collectBtn.classList.toggle("ready", collectable || pileCollect);
                }
                /* Autofocus marker: a small quiet dot at the selected target.
                   With the mouse the centre dot aims instead, so no marker.
                   Nothing to point at where the player already stands. */
                markerGoal.on = Math.hypot(act.x - S.px, act.z - S.pz) > 0.35;
                markerGoal.x = act.x; markerGoal.z = act.z;
                markerGoal.y = act.kind === "netAnimal" ? act.y
                    : act.kind === "sleep" && act.spot.ref.has(House)
                        ? act.spot.ref.get(House).floorY + 0.15
                        : act.kind === "sleep" && act.spot.ref.y != null ? act.spot.ref.y + 0.15
                            : act.kind === "reel" || act.kind === "cast"
                                ? waterLevelAt(act.x, act.z) + 0.07 : null;
            } else {
                prompt.classList.remove("show");
                setHtml(actBtn, (Tools.held(S, Digs) ? phrase("prompt.dig") : phrase("prompt.action")) + " <small>" + interactKey + "</small>");
                actBtn.classList.remove("ready");
                if (collectBtn) {
                    setHtml(collectBtn, phrase("prompt.gather") + " <small>" + collectKey + "</small>");
                    collectBtn.classList.remove("ready");
                }
                markerGoal.on = false;
            }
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
