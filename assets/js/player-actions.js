/**
 * Insel Adventure - what the tool, E and F do.
 *
 * interaction-prompt.js finds out what is meant and leaves it in S.toolAction (the tool in the hand)
 * and S.nearAction (the world) as { kind, ...what it is about }. ACTIONS says what to do for every
 * kind. Three verbs: use() works with the tool (left click, RT), interact() is for the world (E, B),
 * collect() picks up what only lies there (COLLECT_KINDS; F, on the buttons also B). The key E
 * also uses the tool where the world has nothing to offer, see pressKey(). Something new
 * to do needs a prompt there and a line here; tests/player-actions.test.js
 * finds a kind without one.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Pure picking up: ground wood, stone, coconuts and berries (collect),
       mushrooms, flowers and herbs (foragePickup), shells, starfish, crabs
       and fish at the shore (seaPickup), fallen apples, arrows and the spear
       taken back, finds and relics that are taken along (find), and emptying
       a fish trap that caught something. Shaking, felling, opening, lighting,
       cooking, climbing and the like stay interacting. */
    const COLLECT_KINDS = {
        collect: true, seaPickup: true, foragePickup: true, fallenApple: true,
        retrieveArrow: true, retrieveSpear: true, find: true, fishTrap: true
    };
    /* On the key E these leave the first place to the tool: taking another one, a mere notice, and at
       the water drinking, when line or net are just about to go into it. */
    const ASIDE = ["equip", "craft", "info", "saltDrink"], AT_WATER = ["drink", "fill"], INTO_WATER = ["cast", "netAnimal"];
    /** Does E go to the tool although the world offers act? @param {any} act @param {any} tool what the tool would do */
    function yieldsTo(act, tool) {
        return !!tool && (isCollect(act) || ASIDE.includes(act.kind) || AT_WATER.includes(act.kind) && INTO_WATER.includes(tool.kind));
    }
    /** Is this prompt a collectible, taken with F instead of E? */
    function isCollect(act) {
        if (!act || !COLLECT_KINDS[act.kind]) {
            return false;
        }
        if (act.kind === "find") {
            /* What moves in a place (fixture.js) and what stays there is
               interacting, not taking along. */
            const find = act.find || {}, relic = find.relic || {};
            return !find.thing && !relic.stays;
        }
        if (act.kind === "fishTrap") {
            return (act.trapTotal || 0) > 0;
        }
        return true;
    }

    function create(game) {
        const {
            S, controlHeading, noiseBurst, toast, equipTool, crafting, buildMenu, building, placing, hunting, ranged, gathering, apples, finds, angling, mining,
            storage, felling, fields, treeWork, pits, menus, sleeping, work
        } = game;
        const { WildAbilities: { PickedInCrown, treeCan } } = InselAdventure;

        /** kind: function (act, source); source: which button, for what is held and released. */
        const ACTIONS = {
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
            cast: function (_act, source) {
                ranged.holdAim(source);
            },
            reel: function () {
                angling.reelIn();
            },
            diveSearch: function () {
                angling.diveSearch();
            },
            shoot: function (_act, source) {
                ranged.holdAim(source);
            },
            retrieveArrow: function (act) {
                hunting.retrieveArrow(act.arrow);
            },
            throwSpear: function (_act, source) {
                ranged.holdAim(source);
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
            /* first: what stands in the choice besides what actionsHere() knows. */
            choose: function (/** @type {any} */ act) {
                const first = act.first;
                menus.openActionMenu(first && { title: first.label, run: () => carryOut(first) });
            },
            entry: function (/** @type {any} */ act) {
                act.entry.run();
            },
            info: function (act) {
                toast(act.info);
            }
        };

        /** What the tool does with nothing in front: its own work, cut the grass, or null. */
        function openGround() {
            const tool = S.tools[S.tools.equipped] && InselAdventure.Tools.tool(S.tools.equipped);
            /** @type {string | null} */
            let kind = null;
            if (tool) {
                tool.abilities.some(function (/** @type {any} */ skill) {
                    kind = skill.use(game); return !!kind;
                });
            }
            if (kind) {
                return { kind: kind };
            }
            const grass = fields.tallGrassAhead();
            return grass ? { kind: "cutGrass", spot: grass } : null;
        }

        /** The tool swings into empty air: forward, never behind the player. */
        function emptySwing() {
            if (S.tools.equipped === "hand" || !S.tools[S.tools.equipped] || S.swimming) {
                return;
            }
            const heading = controlHeading();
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
            if (treeCan(game.climbing.climb.tree, PickedInCrown)) {
                game.climbing.harvestCrown();
            } else if (game.climbing.climb.surface.tree || game.climbing.climb.surface.gearOnly) {
                game.climbing.climb.slide = !game.climbing.climb.slide;
            } else if (!game.climbing.climb.fall) {
                game.climbing.letGo("");
            }
        }

        /** Does what act says; the work carries its kind, so holding the button can repeat it. @param {any} act @param {string} [source] */
        function carryOut(act, source) {
            const run = /** @type {Record<string, (act: any, source?: string) => void>} */ (ACTIONS)[act.kind];
            if (run) {
                run(act, source);
            }
            if (work.playerAction && !work.playerAction.kind) {
                work.playerAction.kind = act.kind;
            }
        }
        /** Is something open or going on that takes every button first? */
        function busy() {
            return menus.choiceMenuOpen() || !!storage.openCabinet || !!S.resting || !!game.climbing.climb;
        }
        /** Left click, RT: the tool in the hand does its work, in the air if need be. The empty hand does what E does. @param {string} [source] */
        function use(source) {
            if (busy() || S.tools.equipped === "hand" && !S.toolAction) {
                interact(source); return;
            }
            if (S.mode !== "playing" || S.sleeping || S.skid || work.actionBusy()) {
                return;
            }
            const act = S.toolAction || openGround();
            if (act) {
                carryOut(act, source);
            } else {
                emptySwing();
            }
        }
        /** The key E: the world first, and the tool where there is nothing for E. @param {string} [source] */
        function pressKey(source) {
            const act = S.nearAction;
            if (busy() || act && !yieldsTo(act, S.toolAction)) {
                interact(source);
            } else {
                use(source);
            }
        }
        /** E, B: what the world offers, never the tool. @param {string} [source] */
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
            if (work.actionBusy(S.nearAction ? S.nearAction.kind : "none")) {
                return;
            }
            /* What only lies there to be picked up is the business of collect(). The prompt says so. */
            if (S.nearAction && !isCollect(S.nearAction)) {
                carryOut(S.nearAction, source);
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
            if (work.actionBusy(S.nearAction ? S.nearAction.kind : "none")) {
                return;
            }
            if (isCollect(S.nearAction)) {
                carryOut(S.nearAction, source);
            }
        }

        return {
            ACTIONS, use, pressKey, interact, collect, isCollect, COLLECT_KINDS
        };
    }

    InselAdventure.PlayerActions = { create: create, isCollect: isCollect, yieldsTo: yieldsTo, COLLECT_KINDS: COLLECT_KINDS };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PlayerActions;
    }
})(typeof window !== "undefined" ? window : globalThis);
