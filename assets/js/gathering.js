/**
 * Insel Adventure - picking up, collecting, eating, small animals for the net and digging with the trowel.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            waterLevelAt, waterDepthAt, groundH, tire, RIPE_NUT, writeEntry, seaLife, swarms, forage, ITEMS, emptyNode,
            S, noiseBurst, sfx, reached, discoverItem, toast, refreshHUD, bumpChip, absHours, chipBurst
        } = game;


        const Tools = InselAdventure.Tools, { DigsLittle, Nets } = InselAdventure.ToolAbilities;
        const Items = InselAdventure.Items, { Counts, Food, Gathered, Poisonous } = InselAdventure.ItemAbilities;
        const Wilds = InselAdventure.Wilds, { Shatters, Shaken, treeCan } = InselAdventure.WildAbilities;
        const Animals = InselAdventure.Animals, { Netted } = InselAdventure.AnimalAbilities;

        /* ---------- Digging a little ---------- */
        function trowelDig() {
            const digs = Tools.held(S, DigsLittle);
            if (!digs) {
                return;
            }
            if (S.swimming || game.climbing.climb) {
                toast(phrase("gathering.cantDig"));
                sfx.denied();
                return;
            }
            if (S.stamina < digs.settings.needs) {
                toast(phrase("gathering.exhaustedRestSitDown"));
                sfx.denied();
                return;
            }
            const spot = game.pits.digSpot("trowel");
            game.work.beginAction("trowel", { x: spot.x, z: spot.z, r: 0 }, function () {
                tire(digs.settings.stamina);
                chipBurst(spot.x, groundH(spot.x, spot.z) + 0.3, spot.z, 0x5d4226, 12, 2.0, 1.8);
                const clay = game.pits.findClay(spot.x, spot.z, false);
                const worms = game.pits.findWorms(spot.x, spot.z);
                if (worms.count > 0 && !worms.isNew) {
                    toast(InselAdventure.sentences(game.pits.wormWords(worms), clay > 0 ? phrase("gathering.plusClayClay", { clay }) : phrase("gathering.allWithoutBigHole")));
                } else if (clay > 0) {
                    toast(phrase("gathering.foundClayClayClay", { clay }));
                } else if (worms.count > 0) {
                    /* The discovery toast already spoke. */
                } else if (Math.random() < 0.3) {
                    S.inv.grassTuft = (S.inv.grassTuft || 0) + 1;
                    bumpChip("grassTuft");
                    toast(phrase("gathering.dugUp1Grass"));
                } else {
                    toast(phrase("gathering.justDirtProperHole"));
                }
                refreshHUD();
                game.saving.saveGame("action");
            });
        }


        function collect(node) {
            /* Apples are never picked wholesale from the ground: shaking the
               trunk drops a few, climbing harvests the rest. */
            if (treeCan(node.tree, Shaken)) {
                game.apples.shakeAppleTree(node.tree); return;
            }
            game.work.beginAction("pick", { x: node.x, z: node.z, r: node.tree ? 0.3 : 0, height: groundH(node.x, node.z) - S.py + node.hand }, function () {
                if (!node.available) {
                    return;
                }
                const found = Items.trait(node.type, Gathered).settings;
                emptyNode(node, found.respawn);
                gainItem(node.type, found.give);
            });
        }
        /** A stone pile under the hammer: smashed apart, a little more stone. */
        function smashStonePile(node) {
            const shatters = node && Wilds.settings(node.type, Shatters);
            if (!shatters || !node.available) {
                return;
            }
            if (S.stamina < shatters.needs) {
                toast(phrase("gathering.exhaustedRestSitDown"));
                sfx.denied();
                return;
            }
            game.work.beginAction("smash", { x: node.x, z: node.z, r: 0.35 }, function () {
                if (!node.available) {
                    return;
                }
                const found = Items.trait(node.type, Gathered).settings;
                emptyNode(node, found.respawn);
                tire(shatters.stamina);
                sfx.smash();
                chipBurst(game.work.playerAction.hitX, S.py + 0.6, game.work.playerAction.hitZ, 0x8d8a80, 12, 2.6, 2.2);
                gainItem(node.type, found.give + (Math.random() < shatters.more ? 1 : 0));
            });
        }
        /** Gathered: into the inventory, with sound and message. */
        function gainItem(type, give) {
            const item = ITEMS[type], counts = Items.trait(type, Counts);
            S.inv[type] += give;
            if (Items.trait(type, Food)) {
                S.totals.food += give;
            }
            if (counts) {
                S.totals[counts.settings.as] += give;
            }
            sfx.pickup();
            bumpChip(type);
            toast("+" + give + " " + (give > 1 ? item.plural : item.label));
            if (S.totals.food >= 3 && !S.announced.food) {
                S.announced.food = true;
                setTimeout(function () {
                    toast(phrase("gathering.goodNowWoodStone"));
                }, 1300);
            }
            refreshHUD();
            game.saving.saveGame("action");
        }

        /* Ripe (brown) coconuts in the crowns, for those who climb up there. */
        const palmNuts = new InselAdventure.PalmNuts();
        function ripeNutsOf(palm) {
            return palm.entries.filter(function (e) {
                return e.part === "coconut" && e.color === RIPE_NUT;
            });
        }
        /** @param {any} palm */
        function nutsLeft(palm) {
            return palmNuts.left(palm.id, ripeNutsOf(palm).length, absHours());
        }
        /** How many somebody up in the crown of a tree could pick (PickedInCrown). @param {any} tree @returns {number} */
        function crownLeft(tree) {
            return treeCan(tree, Shaken) ? game.apples.applesLeft(tree) : nutsLeft(tree);
        }
        /** Picks there: one nut, or all apples at once; false when there is none. @param {any} tree @returns {boolean} */
        function pickInCrown(tree) {
            return treeCan(tree, Shaken) ? game.apples.pickAllApples(tree) : pickNut(tree);
        }
        /** Shows only the nuts that have not been picked. */
        function showNuts(palm) {
            const missing = palmNuts.missing(palm.id, absHours());
            ripeNutsOf(palm).forEach(function (e, i) {
                const gone = i < missing;
                if (!!e.gone === gone) {
                    return;
                }
                e.gone = gone;
                if (e.mesh && !palm.felled) {
                    writeEntry(e, 1);
                }
            });
        }
        function pickNut(palm) {
            if (!palmNuts.take(palm.id, ripeNutsOf(palm).length, absHours())) {
                return false;
            }
            showNuts(palm);
            gainItem("coconut", Items.trait("coconut", Gathered).settings.give);
            return true;
        }


        function eat(type) {
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            if (type && !Items.trait(type, Food)) {
                if (Items.trait(type, Poisonous)) {
                    toast(ITEMS[type].eaten);
                }
                sfx.denied();
                return;
            }
            if (!type) {
                type = InselAdventure.Catalogs.eatOrder.find(function (food) {
                    return S.inv[food] > 0;
                });
            }
            if (!type || S.inv[type] <= 0) {
                toast(phrase("gathering.haveNothingEatGather")); sfx.denied(); return;
            }
            if (S.hunger > 96) {
                toast(phrase("gathering.completelyFull")); return;
            }
            S.inv[type]--;
            S.totals.eaten++;
            Items.trait(type, Food).nourish(S);
            sfx.eat();
            game.work.beginAction("eat");
            toast(ITEMS[type].eaten);
            refreshHUD();
            game.saving.saveGame();
        }

        /* ================= Sea finds, fishing and diving search =================
           Beach and seabed finds are picked up with the normal action (E).
           Fishing: cast from a shore, rock or wreck edge facing water; the
           bite chance per waiting window comes from SeaLifeRules and depends
           on the fish actually visible near the bobber - a visible school
           makes a bite much more likely, empty water keeps a small chance.
           Diving search: a visible find in reach is very likely collected,
           searching bare seabed only rarely turns something up. */
        function collectSea(type, quiet) {
            S.inv[type] = (S.inv[type] || 0) + 1;
            S.totals.sea = (S.totals.sea || 0) + 1;
            if (Items.trait(type, Food)) {
                S.totals.food += 1;
            }
            sfx.pickup();
            bumpChip(type);
            if (!quiet) {
                toast(ITEMS[type].got);
            }
            refreshHUD();
            game.saving.saveGame("action");
        }
        function pickupSea(pickup) {
            function take() {
                const type = seaLife.collect(pickup, absHours(), performance.now() / 1000);
                if (type) {
                    collectSea(type);
                }
            }
            /* Swimming hands need no bending down, and fast animals do not wait. */
            if (S.swimming) {
                take(); return;
            }
            game.work.beginAction("pick", { x: pickup.x, z: pickup.z, r: 0, height: pickup.y - S.py }, take);
        }
        /* ================= Small animals and the net =================
           Each of swarms looks after its animals: nearest(x, z, accept) one the net could reach { kind, x, y, z,
           rests, aloft: in the air }, net(x, z) the one under it, startle(x, z, reach), and maybe cry(animal), release(item, x, z). */
        function noNetting() {
            return S.swimming || S.diving || game.climbing.climb;
        }
        /** Where the marker lies for a small animal. @param {any} animal */
        function markAt(animal) {
            return { x: animal.x, y: animal.aloft ? animal.y : null, z: animal.z, markerScale: Animals.trait(animal.kind, Netted).settings.marker };
        }
        /** The animal the net in the hand would catch, or null. @param {any} forward @returns {any} */
        function netTool(forward) {
            if (noNetting() || !Tools.held(S, Nets)) {
                return null;
            }
            return swarms.reduce(function (/** @type {any} */ now, /** @type {any} */ swarm) {
                const animal = swarm.nearest(S.px, S.pz, forward), small = animal && Animals.trait(animal.kind, Netted);
                return animal ? Object.assign({ kind: "netAnimal", animal: animal, swarm: swarm, label: small.says("catch"), prompt: small.says(animal.rests && small.words.netResting ? "netResting" : "netPrompt") }, markAt(animal)) : now;
            }, null);
        }
        /** Without the net in hand it only speaks up when nothing else does, or beside the water. @param {any} act what else there is @param {any} forward @returns {any} */
        function netHint(act, forward) {
            if (noNetting() || Tools.held(S, Nets)) {
                return act;
            }
            const stowed = Tools.choose(S, Nets);
            return swarms.reduce(function (/** @type {any} */ now, /** @type {any} */ swarm) {
                const animal = swarm.nearest(S.px, S.pz, forward), small = animal && Animals.trait(animal.kind, Netted);
                if (!animal) {
                    return now;
                }
                if (now) {
                    return small.beside(now.kind) ? Object.assign(now, { prompt: InselAdventure.hints(now.prompt, small.says(stowed ? "netSwitch" : "needNet")) }) : now;
                }
                return Object.assign(markAt(animal), stowed
                    ? { kind: "equip", tool: stowed.tool, label: stowed.says("take"), prompt: small.says("netTake") }
                    : { kind: "craft", label: phrase("gathering.makeNet"), prompt: small.says("needNet") });
            }, act);
        }
        /** @param {{ animal: any, swarm: any }} act */
        function netAnimal(act) {
            const nets = Tools.held(S, Nets), swarm = act.swarm, small = Animals.trait(act.animal.kind, Netted);
            if (!nets) {
                return;
            }
            if (S.stamina < nets.settings.stamina) {
                toast(phrase("gathering.exhaustedRestSitDown")); sfx.denied(); return;
            }
            /* The net comes down where the animal was when the stroke began. */
            const x = act.animal.x, z = act.animal.z;
            game.work.beginAction("net", { x: x, z: z, r: 0 }, function () {
                const got = swarm.net(x, z), wet = waterDepthAt(x, z) > 0.05;
                tire(nets.settings.stamina);
                noiseBurst(0.12, wet ? 1300 : 2400, 0.2);
                if (wet) {
                    chipBurst(x, waterLevelAt(x, z) + 0.05, z, 0xd8ecf2, 12, 1.1, 1.6);
                }
                if (!got || small.settings.always) {
                    swarm.startle(x, z, small.settings.scares);
                }
                if (!got) {
                    toast(small.says("missed"));
                    refreshHUD();
                    return;
                }
                bagAnimal(got, swarm);
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /** Caught: into the bag with it. @param {any} got @param {any} swarm */
        function bagAnimal(got, swarm) {
            const small = Animals.trait(got.kind, Netted), item = small.settings.item, milestone = small.settings.milestone;
            S.inv[item] = (S.inv[item] || 0) + 1;
            if (Items.trait(item, Food)) {
                S.totals.food += 1;
            }
            sfx.pickup();
            if (swarm.cry) {
                swarm.cry(got);
            }
            bumpChip(item);
            /* The discovery toast already spoke when it is the first one. */
            if (milestone || !discoverItem(item)) {
                toast(small.says("caught", { count: S.inv[item] }));
            }
            if (milestone) {
                reached(milestone);
            }
        }
        /** Let one from the collection go again, right here. @param {string} item in the inventory */
        function release(item) {
            if (!(S.inv[item] > 0)) {
                return;
            }
            const x = S.px + Math.sin(S.face || 0) * 1.2, z = S.pz + Math.cos(S.face || 0) * 1.2;
            /** @type {any} */
            let free = null;
            swarms.forEach(function (/** @type {any} */ swarm) {
                if (!free && swarm.release) {
                    free = swarm.release(item, x, z);
                }
            });
            if (!free) {
                return;
            }
            S.inv[item]--;
            toast(Animals.trait(free.kind, Netted).says("released", { count: S.inv[item] }));
            refreshHUD();
            game.saving.saveGame("action");
        }


        function pickupForage(pickup) {
            game.work.beginAction("pick", { x: pickup.x, z: pickup.z, r: 0, height: groundH(pickup.x, pickup.z) - S.py + 0.05 }, function () {
                const type = forage.collect(pickup, absHours());
                if (!type) {
                    return;
                }
                S.inv[type] = (S.inv[type] || 0) + 1;
                S.totals.forage = (S.totals.forage || 0) + 1;
                if (Items.trait(type, Food)) {
                    S.totals.food += 1;
                }
                sfx.pickup();
                bumpChip(type);
                toast(Items.trait(type, Poisonous)
                    ? phrase("gathering.n1LabelPickedPoisonous", { label: ITEMS[type].label })
                    : phrase("gathering.n1LabelPicked", { label: ITEMS[type].label }));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }

        return {
            trowelDig, collect, smashStonePile, gainItem, palmNuts, crownLeft, showNuts, pickInCrown, eat, collectSea, pickupSea, netTool, netHint,
            netAnimal, release, pickupForage
        };
    }

    InselAdventure.Gathering = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Gathering;
    }
})(typeof window !== "undefined" ? window : globalThis);
