/**
 * Insel Adventure - what E and F do.
 *
 * interaction-prompt.js finds out what is meant and leaves it in S.nearAction as
 * { kind, ...what it is about }. ACTIONS says what to do for every kind, TOOL_USES what
 * a tool does with nothing in front. Collecting and interacting are separate:
 * what only lies there to be picked up (COLLECT_KINDS) is taken with the collect
 * button (F) and never with E, everything else is E and never F. Something new
 * to do needs a prompt there and a line here; tests/player-actions.test.js
 * finds a kind without one.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Pure picking up: ground wood, stone, coconuts and berries (collect),
       mushrooms, flowers and herbs (foragePickup), shells, starfish, crabs
       and fish at the shore (seaPickup), fallen apples, arrows and the spear
       taken back, finds and relics that are taken along (find), and emptying
       a fish trap that caught something. Shaking, felling, opening, lighting,
       cooking, climbing and the like stay interacting. */
    var COLLECT_KINDS = {
        collect: true, seaPickup: true, foragePickup: true, fallenApple: true,
        retrieveArrow: true, retrieveSpear: true, find: true, fishTrap: true
    };
    /** Is this prompt a collectible, taken with F instead of E? */
    function isCollect(act) {
        if (!act || !COLLECT_KINDS[act.kind]) {
            return false;
        }
        if (act.kind === "find") {
            /* Lighting a bowl, opening the gate, viewing what stays and the
               collapsed tunnel are interacting, not taking along. */
            var find = act.find || {}, relic = find.relic || {};
            return !find.fire && !find.gate && !relic.stays &&
        !(InselAdventure.RelicLog && relic.id === InselAdventure.RelicLog.FALL);
        }
        if (act.kind === "fishTrap") {
            return (act.trapTotal || 0) > 0;
        }
        return true;
    }

    function create(game) {
        var {
            S, controlHeading, noiseBurst, toast, equipTool, crafting, buildMenu, building, placing, hunting, gathering, apples, finds, angling, mining,
            storage, felling, fields, treeWork, pits, menus, sleeping, work
        } = game;

        /** kind: function (act, source); source: which button, for what is held and released. */
        var ACTIONS = {
            place: function () {
                building.placePart();
            },
            site: function () {
                placing.tryBuild(building.siting);
            },
            door: function (act) {
                building.toggleDoor(act.door);
            },
            part: function (act) {
                building.openPartMenu(act.hit);
            },
            cart: function () {
                game.mineCart.enter();
            },
            cabinet: function (act) {
                storage.openStorage(act.cabinet);
            },
            find: function (act) {
                finds.takeFind(act.find);
            },
            collect: function (act) {
                gathering.collect(act.node);
            },
            seaPickup: function (act) {
                gathering.pickupSea(act.pickup);
            },
            foragePickup: function (act) {
                gathering.pickupForage(act.pickup);
            },
            fallenApple: function (act) {
                apples.pickupFallenApple(act.apple);
            },
            shakeApples: function (act) {
                apples.shakeAppleTree(act.tree);
            },
            netAnimal: function (act) {
                gathering.netAnimal(act);
            },
            cast: function () {
                angling.startCast();
            },
            reel: function () {
                angling.reelIn();
            },
            diveSearch: function () {
                angling.diveSearch();
            },
            shoot: function (_act, source) {
                hunting.startBowDraw(source);
            },
            retrieveArrow: function (act) {
                hunting.retrieveArrow(act.arrow);
            },
            throwSpear: function (_act, source) {
                hunting.startBowDraw(source);
            },
            thrustSpear: function (act) {
                hunting.thrustSpear(act.animal);
            },
            retrieveSpear: function () {
                hunting.retrieveSpear();
            },
            butcher: function (act) {
                hunting.butcher(act.animal);
            },
            smash: function (act) {
                felling.smashBoulder(act.boulder);
            },
            smashStonePile: function (act) {
                gathering.smashStonePile(act.node);
            },
            mine: function (act) {
                mining.mineRock(act.face);
            },
            chop: function (act) {
                treeWork.chopTree(act.tree);
            },
            cutUp: function (act) {
                felling.cutWindfall(act.windfall);
            },
            prune: function (act) {
                mining.pruneBranches(act.tree);
            },
            cutBark: function (act) {
                treeWork.cutBark(act.tree);
            },
            giantInfo: function (act) {
                treeWork.giantReject(act.tree);
            },
            cutReed: function (act) {
                fields.cutReed(act.clump);
            },
            cutGrass: function (act) {
                fields.cutTallGrass(act.spot);
            },
            till: function (act) {
                fields.tillField(act.spot);
            },
            sow: function (act) {
                fields.sowField(act.spot);
            },
            reap: function () {
                fields.reapGrain();
            },
            harvest: function (act) {
                pits.harvestHole(act.hole);
            },
            dig: function () {
                pits.digHole();
            },
            trench: function () {
                pits.digTrench();
            },
            trowelDig: function () {
                gathering.trowelDig();
            },
            pitMenu: function (act) {
                menus.openPitMenu(act.hole);
            },
            fishTrap: function (act) {
                act.trap.get(InselAdventure.Abilities.CatchesFish).empty();
            },
            placeFishTrap: function (/** @type {any} */ act) {
                InselAdventure.Abilities.CatchesFish.lay(act.trap.world, act.trap.id);
            },
            bake: function (act) {
                crafting.craftItem(act.meal || "bread");
            },
            glue: function () {
                buildMenu.openBuildTab("supplies");
            },
            drink: function (act) {
                game.drinking.drinkDirect(act.src);
            },
            saltDrink: function () {
                game.drinking.saltWaterHint();
            },
            fill: function (act) {
                game.drinking.fillVessel(act.src);
            },
            sleep: function (act) {
                sleeping.openSleepMenu(act.spot);
            },
            stand: function () {
                game.resting.standUp();
            },
            climb: function (act) {
                game.climbing.startClimb(act.spot);
            },
            equip: function (/** @type {any} */ act) {
                equipTool(act.tool, true);
            },
            craft: function () {
                buildMenu.openBuildTab("tools");
            },
            workshop: function (act) {
                act.workshop.use();
            },
            choose: function () {
                menus.openActionMenu();
            },
            info: function (act) {
                toast(act.info);
            }
        };

        /** What E means with nothing in front: use the tool, cut the grass, or null. */
        function openGround() {
            var tool = S.tools[S.tools.equipped] && InselAdventure.Tools.tool(S.tools.equipped), /** @type {string | null} */ kind = null;
            if (tool) {
                tool.abilities.some(function (/** @type {any} */ skill) {
                    kind = skill.use(game); return !!kind;
                });
            }
            if (kind) {
                return { kind: kind };
            }
            var grass = fields.tallGrassAhead();
            return grass ? { kind: "cutGrass", spot: grass } : null;
        }

        /** The tool swings into empty air: forward, never behind the player. */
        function emptySwing() {
            if (S.tools.equipped === "hand" || !S.tools[S.tools.equipped] || S.swimming) {
                return;
            }
            var heading = controlHeading();
            S.face = heading;
            work.beginAction("swing", { x: S.px + Math.sin(heading) * 1.2,
                z: S.pz + Math.cos(heading) * 1.2, r: 0.3, stay: true }, null);
            if (work.playerAction) {
                work.playerAction.kind = "emptySwing";
            }
            noiseBurst(0.10, 900, 0.05);
        }

        /** E on a tree, wall, rope or ladder. */
        function whileClimbing() {
            if (game.climbing.climb.pick || game.climbing.climb.done) {
                return;
            }
            /* On a fruit tree E only ever means the fruit, never sliding down. */
            if (game.climbing.climb.tree && game.climbing.climb.tree.type === "palm") {
                game.climbing.harvestPalmNuts();
            } else if (game.climbing.climb.tree && game.climbing.climb.tree.type === "apple") {
                game.climbing.harvestTreeApples();
            } else if (game.climbing.climb.surface.tree || game.climbing.climb.surface.gearOnly) {
                game.climbing.climb.slide = !game.climbing.climb.slide;
            } else if (!game.climbing.climb.fall) {
                game.climbing.letGo("");
            }
        }

        function interact(source) {
            if (S.mode !== "playing" || S.sleeping || S.skid) {
                return;
            }
            if (menus.choiceMenuOpen()) {
                menus.closeChoiceMenu(); return;
            }
            if (storage.openCabinet) {
                storage.closeStorage(); return;
            }
            if (S.resting) {
                game.resting.standUp(); return;
            }
            if (game.climbing.climb) {
                whileClimbing(); return;
            }
            if (work.actionBusy()) {
                return;
            }
            /* What only lies there to be picked up is F's business: E neither
               collects it nor swings a tool at it. The prompt says so. */
            if (isCollect(S.nearAction)) {
                return;
            }
            var act = S.nearAction || openGround();
            if (!act) {
                emptySwing(); return;
            }
            if (ACTIONS[act.kind]) {
                ACTIONS[act.kind](act, source);
            }
            /* The work carries its kind, so holding E can repeat it. */
            if (work.playerAction && !work.playerAction.kind) {
                work.playerAction.kind = act.kind;
            }
        }

        /** F: pick up what lies there, and nothing else. */
        function collect(source) {
            if (S.mode !== "playing" || S.sleeping || S.skid || S.buildOpen) {
                return;
            }
            if (menus.choiceMenuOpen() || storage.openCabinet || S.resting ||
          game.climbing.climb) {
                return;
            }
            if (work.actionBusy()) {
                return;
            }
            var act = S.nearAction;
            /* A stone pile under the hammer is smashed with E, but the stones
               lying there are still collected with F. */
            if (act && act.kind === "smashStonePile") {
                act = { kind: "collect", node: act.node };
            }
            if (!isCollect(act)) {
                return;
            }
            if (ACTIONS[act.kind]) {
                ACTIONS[act.kind](act, source);
            }
            /* The work carries its kind, so holding F can repeat it. */
            if (work.playerAction && !work.playerAction.kind) {
                work.playerAction.kind = act.kind;
            }
        }

        return {
            ACTIONS, interact, collect, isCollect, COLLECT_KINDS
        };
    }

    InselAdventure.PlayerActions = { create: create, isCollect: isCollect, COLLECT_KINDS: COLLECT_KINDS };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlayerActions;
    }
})(typeof window !== "undefined" ? window : globalThis);
