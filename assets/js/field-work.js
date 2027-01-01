/**
 * Insel Adventure - reeds, tall grass, fields and grain, and soft ground under the feet.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(THREE, game) {
        const {
            lava, mulberry, SPAWN, TERRAIN_SIZE, waterDepthAt, groundH, groundSlope, scene, models, tire, photoScans, groundTex, siteTaken, writeEntry, collisionGrid,
            reedBeds, addWind, sampleGround, tallGrassAt, tallGrass, grassClearings, tallGrassView, grass, raisedFloorAt, softGround, controlHeading, places,
            oldPaths, S, BUILDINGS, tone, noiseBurst, sfx, equipTool, toast, refreshHUD, bumpChip, beginAction, absHours, chipBurst
        } = game;

        const Tools = InselAdventure.Tools, { CutsReed, CutsGrass, Reaps, Tills } = InselAdventure.ToolAbilities;
        const Items = InselAdventure.Items, { Seed } = InselAdventure.ItemAbilities;
        const Wilds = InselAdventure.Wilds, { InClumps, OnFields, GrowsWild, CoversMeadows, Gives, kindAt } = InselAdventure.WildAbilities;
        const GRASS = /** @type {any} */ (Wilds.able(CoversMeadows)[0]).kind;
        /** Puts so many of an item in the bag. @param {string} item @param {number} count */
        function gain(item, count) {
            S.inv[item] = (S.inv[item] || 0) + count; bumpChip(item);
        }

        /* ================= Reeds and the mat made of them ================= */
        /** Shows clumps as they are: full grown, or cut down to the stubble. */
        function showReeds(clumps) {
            clumps.forEach(function (clump) {
                clump.entries.forEach(function (entry) {
                    entry.stubble = reedBeds.isCut(clump.id) ? clump.rules.stubble : 1;
                    if (entry.mesh) {
                        writeEntry(entry);
                    }
                });
            });
        }
        /** Cuts a clump with the tool that can; the hand reaches for it by itself. */
        function cutReed(clump) {
            if (!clump || reedBeds.isCut(clump.id)) {
                return;
            }
            const cuts = Tools.choose(S, CutsReed);
            if (!cuts) {
                toast(Wilds.says(clump.kind, "needsTool"));
                sfx.denied();
                return;
            }
            if (tooTiredFor(2)) {
                return;
            }
            if (S.tools.equipped !== cuts.tool) {
                equipTool(cuts.tool, false);
            }
            beginAction(cuts.settings.move, { x: clump.x, z: clump.z, r: 0.2 }, function () {
                const cut = reedBeds.cut(clump.id, absHours());
                if (!cut) {
                    return;
                }
                const got = cuts.yields(cut);
                showReeds([clump]);
                tire(cuts.settings.stamina);
                const item = Wilds.settings(clump.kind, Gives).item;
                gain(item, got.much);
                if (got.grassTuft) {
                    gain(Wilds.settings(GRASS, Gives).item, got.grassTuft);
                }
                noiseBurst(0.18, 3200, 0.14);
                chipBurst(clump.x, groundH(clump.x, clump.z) + 0.7, clump.z, Wilds.settings(clump.kind, InClumps).chips, 9, 1.2, 1.4);
                const words = cuts.praise(got.much) || reedWords(clump.kind, item, got.much);
                if (words) {
                    toast(words);
                }
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /** How far they go: what the first thing made of them needs. */
        function reedWords(/** @type {string} */ kind, /** @type {string} */ item, /** @type {number} */ got) {
            const thing = BUILDINGS[InselAdventure.Catalogs.buildOrder.find(function (/** @type {string} */ key) {
                return BUILDINGS[key].cost[item];
            })];
            if (!thing) {
                return "";
            }
            const need = thing.cost[item], one = thing.one;
            return Wilds.says(kind, S.inv[item] < need ? "short" : "enough", { got, need, one, have: S.inv[item] });
        }
        /* ================= Cutting tall grass ================= */
        /** Where the next stroke of the tool in hand would cut tall grass, or null. */
        function tallGrassAhead() {
            const cuts = Tools.held(S, CutsGrass);
            if (!cuts || S.swimming || game.climbing.climb) {
                return null;
            }
            const radius = cuts.settings.radius, d = 0.5 + radius, heading = controlHeading();
            const x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
            return tallGrass.stands(x, z, absHours()) ? { x: x, z: z, r: radius } : null;
        }
        function cutTallGrass(spot) {
            const cuts = Tools.held(S, CutsGrass);
            if (!cuts || tooTiredFor(cuts.settings.stamina)) {
                return;
            }
            const tool = cuts.settings;
            beginAction(tool.move, { x: spot.x, z: spot.z, r: 0.3, stay: true }, function () {
                const area = tallGrass.cut(spot.x, spot.z, tool.radius, absHours());
                if (!area) {
                    return;
                }
                tallGrassView.replant(spot.x, spot.z, tool.radius); grass.replant(spot.x, spot.z, tool.radius);
                tire(tool.stamina);
                noiseBurst(0.18, 3200, 0.14);
                chipBurst(spot.x, groundH(spot.x, spot.z) + 0.6, spot.z, Wilds.settings(GRASS, CoversMeadows).chips, 12, 1.4, 1.5);
                const got = Math.max(1, Math.round(area / tool.tuft));
                gain(Wilds.settings(GRASS, Gives).item, got);
                let branch = false;
                if (tool.branch && Math.random() < tool.branch) {
                    gain("branch", 1);
                    branch = true;
                }
                toast(Wilds.says(GRASS, branch ? "gotBranch" : "got", { got }));
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /* ================= Fields and grain ================= */
        /** Wild grain in small patches on open meadows; the same on every start. */
        const farm = new InselAdventure.Farm((function wildGrain() {
            const random = mulberry(20261224), list = /** @type {any[]} */ ([]);
            let patches = 0;
            const cover = {};
            if (!Wilds.able(GrowsWild).length) {
                return list;
            }
            for (let i = 0; i < 6000 && patches < 26; i++) {
                /* The first patches grow within a walk of the beach. */
                const a = random() * 6.283, close = patches < 3, d = close ? 70 + random() * 190 : Math.sqrt(random()) * TERRAIN_SIZE * 0.42;
                const x = (close ? SPAWN.x : 0) + Math.cos(a) * d, z = (close ? SPAWN.z : 0) + Math.sin(a) * d;
                if (!open(x, z) || list.some(function (w) {
                    return Math.hypot(w.x - x, w.z - z) < 60;
                })) {
                    continue;
                }
                patches++;
                const r = 2 + random() * 1.8, kind = kindAt(GrowsWild, x, z);
                for (let k = 0; k < 24; k++) {
                    const b = random() * 6.283, e = Math.sqrt(random()) * r, wx = x + Math.cos(b) * e, wz = z + Math.sin(b) * e;
                    if (open(wx, wz)) {
                        list.push({ x: wx, z: wz, kind: kind });
                    }
                }
            }
            function open(x, z) {
                if (groundH(x, z) < 3 || groundH(x, z) > 60 || groundSlope(x, z) > 0.3 || siteTaken(x, z, 4) || tallGrassAt(x, z) > 0.1) {
                    return false;
                }
                sampleGround(x, z, cover);
                if (cover.meadow < 0.6 || cover.forest > 0.3 || waterDepthAt(x, z) > 0) {
                    return false;
                }
                let free = true;
                collisionGrid.near(x, z, function (c) {
                    if (Math.hypot(c.x - x, c.z - z) < c.r + 0.6) {
                        free = false;
                    }
                });
                return free;
            }
            return list;
        })());
        const farmView = InselAdventure.Farming.create(THREE, {
            farm: farm, models: models, heightAt: groundH, map: groundTex.sand, soil: photoScans && photoScans.surfaces.get(THREE, "soil"),
            wind: function (material) {
                return addWind(material, 0.05, 1.0, true);
            }
        });
        scene.add(farmView.group);
        /** What can be done with the ground or grain ahead; act: what E would do otherwise. */
        function noFieldWork() {
            return S.swimming || game.climbing.climb || S.resting || !S.grounded;
        }
        /** Metres in front of the feet where a field is worked. */
        const AHEAD = 1.35;
        function spotAhead() {
            const heading = controlHeading();
            return farm.spotAt(S.px + Math.sin(heading) * AHEAD, S.pz + Math.cos(heading) * AHEAD);
        }
        /** How large the marker of one patch of a field is. */
        const PATCH = 0.9;
        /** What the tool in the hand would do to the field: reap or till; undefined when it does neither. @returns {any} */
        function fieldTool() {
            const reaps = Tools.held(S, Reaps), tills = Tools.held(S, Tills), heading = controlHeading();
            if (noFieldWork()) {
                return undefined;
            }
            if (reaps) {
                const radius = reaps.settings.radius, d = 0.4 + radius, x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
                const found = farm.ripeNear(x, z, radius, absHours());
                if (found) {
                    return { kind: "reap", found: found, label: phrase("fieldWork.harvest"), prompt: Wilds.says(found.kind, "reapPrompt"), x, z, markerScale: radius };
                }
            }
            const spot = spotAhead();
            if (!tills || spot.cell) {
                return undefined;
            }
            const why = tillBlockReason(spot), label = phrase("fieldWork.till");
            return Object.assign({ label, x: spot.x, z: spot.z, markerScale: PATCH }, why
                ? { kind: "info", prompt: why, info: why }
                : { kind: "till", spot: spot, prompt: phrase("fieldWork.tillSoil") });
        }
        /** What a field in front offers, whatever is in the hand: sowing, or how far it is. act: what else there is. @param {any} act @returns {any} */
        function fieldHere(act) {
            if (noFieldWork() || act && ["choose", "entry", "equip", "craft", "climb", "info", "drink", "fill", "saltDrink"].indexOf(act.kind) < 0) {
                return act;
            }
            const now = absHours(), spot = spotAhead(), info = { kind: "info", x: spot.x, z: spot.z, markerScale: PATCH };
            function tell(/** @type {string} */ label, /** @type {string} */ text) {
                return Object.assign(info, { label, prompt: text, info: text });
            }
            if (spot.cell) {
                const grown = InselAdventure.Farm.growth(spot.cell, now);
                if (grown === null) {
                    const seed = Items.carried(S, Seed);
                    return seed
                        ? { kind: "sow", spot: spot, label: phrase("fieldWork.sow"), prompt: Wilds.says(seed.settings.grows, "sowPrompt", { have: S.inv[seed.item] }), x: spot.x, z: spot.z, markerScale: PATCH }
                        : tell(phrase("fieldWork.field"), phrase("fieldWork.tilledSowNeedGrain"));
                }
                if (grown < 1) {
                    const left = Math.max(1, Math.ceil(InselAdventure.Farm.hoursLeft(spot.cell, now)));
                    return tell(Wilds.says(spot.cell.crop, "name"), left > 24 ? Wilds.says(spot.cell.crop, "growsDays", { decimal: InselAdventure.decimal(Math.round(left / 24 * 2) / 2) }) : Wilds.says(spot.cell.crop, "growsHours", { left }));
                }
            }
            const heading = controlHeading(), found = !Tools.held(S, Reaps) && (!act || act.kind === "info") && farm.ripeNear(S.px + Math.sin(heading), S.pz + Math.cos(heading), 1.2, now);
            if (!found) {
                return act;
            }
            const stowed = Tools.choose(S, Reaps);
            return Object.assign({ x: found.x, z: found.z, markerScale: PATCH }, stowed
                ? { kind: "equip", tool: stowed.tool, label: stowed.says("take"), prompt: stowed.says("reapTake") }
                : { kind: "info", label: Wilds.says(found.kind, "ripe"), prompt: Wilds.says(found.kind, "needsToolHint"), info: Wilds.says(found.kind, "needsTool") });
        }
        function tillBlockReason(spot) {
            if (places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null) {
                return phrase("fieldWork.noSoil");
            }
            if (groundSlope(spot.x, spot.z) > 0.38) {
                return phrase("fieldWork.tooSteepField");
            }
            if (lava.plan.scorched(spot.x, spot.z)) {
                return phrase("fieldWork.nothingGrowsGroundJust");
            }
            if (groundH(spot.x, spot.z) < 2.4 || groundH(spot.x, spot.z) > 100) {
                return phrase("fieldWork.noGrainGrowsLook");
            }
            if (farm.cells.size >= InselAdventure.Farm.MOST) {
                return phrase("fieldWork.cantTendAnyMore");
            }
            return game.pits.digBlockReason(spot, { field: true });
        }
        function tooTiredFor(cost) {
            if (S.stamina >= cost) {
                return false;
            }
            toast(phrase("fieldWork.exhaustedRestSitDown"));
            sfx.denied();
            return true;
        }
        function tillField(spot) {
            const tills = Tools.held(S, Tills);
            if (!tills || tooTiredFor(tills.settings.stamina)) {
                return;
            }
            beginAction("hoe", { x: spot.x, z: spot.z, r: 0, stay: true }, function () {
                if (tillBlockReason(spot) || !farm.till(spot.x, spot.z, absHours())) {
                    return;
                }
                tire(tills.settings.stamina);
                sfx.dig();
                chipBurst(spot.x, groundH(spot.x, spot.z) + 0.2, spot.z, 0x5d4226, 14, 1.8, 2.0);
                if (!S.announced.field) {
                    S.announced.field = true;
                    toast(Items.carried(S, Seed) ? phrase("fieldWork.tilledPressNowSow") : phrase("fieldWork.tilledFindGrainWild"));
                }
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        function sowField(spot) {
            if (!Items.carried(S, Seed)) {
                return;
            }
            beginAction("plant", { x: spot.x, z: spot.z, r: 0.2, stay: true }, function () {
                const seed = Items.carried(S, Seed);
                if (!seed || !farm.sow(farm.spotAt(spot.x, spot.z).cell, absHours(), seed.settings.grows)) {
                    return;
                }
                S.inv[seed.item]--;
                sfx.plant();
                if (!S.announced.sown) {
                    S.announced.sown = true;
                    toast(Wilds.says(seed.settings.grows, "sown", { decimal: InselAdventure.decimal(Wilds.settings(seed.settings.grows, OnFields).hours / 24) }));
                }
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        function reapGrain() {
            const reaps = Tools.held(S, Reaps);
            if (!reaps || tooTiredFor(reaps.settings.stamina)) {
                return;
            }
            const radius = reaps.settings.radius, d = 0.4 + radius, heading = controlHeading();
            const x = S.px + Math.sin(heading) * d, z = S.pz + Math.cos(heading) * d;
            beginAction("mow", { x: x, z: z, r: 0.3, stay: true }, function () {
                const ripe = farm.ripeNear(x, z, radius, absHours()), got = ripe ? farm.harvest(ripe, absHours()) : [];
                if (!ripe || !got.length) {
                    return;
                }
                if (tallGrass.cut(x, z, radius, absHours())) {
                    tallGrassView.replant(x, z, radius); grass.replant(x, z, radius);
                }
                tire(reaps.settings.stamina);
                got.forEach(function (/** @type {any} */ one) {
                    gain(one.item, one.count);
                });
                noiseBurst(0.22, 3000, 0.16);
                chipBurst(x, groundH(x, z) + 0.6, z, Wilds.settings(ripe.kind, OnFields).chips, 16, 1.6, 1.6);
                got.forEach(function (/** @type {any} */ one) {
                    toast(Wilds.says(one.kind, ripe.cells.length ? "got" : "gotWild", { got: one.count }));
                });
                refreshHUD();
                game.saving.saveGame("action");
            });
        }
        /* Tall grass holds back whoever wades through it; looked up a few times a second. */
        let grassHold = 0, grassHoldTimer = 0, grassRustle = 0;
        function wadeThroughGrass(dt, moving, wantSprint) {
            grassHoldTimer -= dt;
            if (grassHoldTimer <= 0) {
                grassHoldTimer = 0.1;
                /* Raised floors are stone and decks; grass grows on neither, so
                   the height field itself says zero there. No extra gate. */
                const above = S.swimming || S.onStone || places.floorAt(S.px, S.pz, S.py) !== null;
                /* Averaged around the body, so a patch edge does not switch the
                   pace in one step while the grass looks the same. */
                let hold = 0;
                [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].forEach(function (o) {
                    hold += tallGrass.resistance(S.px + o[0], S.pz + o[1], absHours());
                });
                grassHold = above ? 0 : hold / 5 * (1 - oldPaths.cover(S.px, S.pz));
                if (grassHold && grassClearings(S.px, S.pz, 0).some(function (c) {
                    return !c.covers || c.covers(S.px, S.pz);
                })) {
                    grassHold = 0;
                }
            }
            if (!grassHold || !moving) {
                return;
            }
            if (S.grounded && (grassRustle -= dt) <= 0) {
                grassRustle = 0.34 + Math.random() * 0.2;
                noiseBurst(0.14 + Math.random() * 0.08, 3000 + Math.random() * 1200, 0.05 * grassHold);
            }
            if (wantSprint && !InselAdventure.TallGrass.canSprint(grassHold) && !S.announced.grass) {
                S.announced.grass = true;
                toast(Wilds.says(GRASS, "noRunning"));
                setTimeout(function () {
                    S.announced.grass = false;
                }, 60000);
            }
        }
        /* Mud, morass and bog: the feet sink in, nobody swims there. */
        const footing = new InselAdventure.Footing(), softHere = {};
        let softTimer = 0, softFirm = true, softStep = 0;
        const SOFT_HINTS = {
            mud: phrase("fieldWork.mudSlowGoing"),
            mire: phrase("fieldWork.mireSinkPastKnees"),
            bog: phrase("fieldWork.bogGroundGivingWay")
        };
        function sinkIn(dt, moving) {
            softTimer -= dt;
            if (softTimer <= 0) {
                softTimer = 0.1;
                softFirm = S.swimming || !!game.climbing.climb || !S.grounded || S.onStone || !!S.restingOn && S.restingOn !== "ground" || S.waterDepth > 0.25 ||
          places.floorAt(S.px, S.pz, S.py) !== null || raisedFloorAt(S.px, S.pz, S.py) !== null || oldPaths.cover(S.px, S.pz) > 0.4;
                softGround.at(S.px, S.pz, softHere);
                if (!softFirm && InselAdventure.SoftGround.kind(softHere)) {
                    softFirm = grassClearings(S.px, S.pz, 0).some(function (c) {
                        return !c.covers || c.covers(S.px, S.pz);
                    });
                }
            }
            footing.step(dt, softFirm ? null : softHere, { moving: moving, low: game.input.stance.low, rain: game.sky.weatherNow.wet });
            const kind = footing.kind;
            if (!kind || !moving || !S.grounded) {
                return;
            }
            if ((softStep -= dt * (0.35 + 0.65 * footing.pace)) <= 0) {
                softStep = 0.36 + Math.random() * 0.06;
                if (kind.id === "gravel") {
                    noiseBurst(0.08 + Math.random() * 0.04, 2300 + Math.random() * 900, 0.07 * game.input.stance.noise);
                } else {
                    noiseBurst(0.16 + Math.random() * 0.08, 340 + Math.random() * 160, 0.16 * game.input.stance.noise); tone(150, 0.12, "sine", 85 + Math.random() * 40, 0.05 * game.input.stance.noise);
                }
            }
            if (SOFT_HINTS[kind.id] && !S.announced[kind.id]) {
                S.announced[kind.id] = true;
                toast(SOFT_HINTS[kind.id]);
            }
        }
        /** Cut grass gets taller step by step. */
        let tallGrassStage = 0;
        function regrowTallGrass() {
            const stage = Math.floor(absHours() / 6);
            if (stage === tallGrassStage) {
                return;
            }
            tallGrassStage = stage;
            tallGrass.cuts.forEach(function (c) {
                tallGrassView.refresh(c.x, c.z, c.r);
            });
            tallGrass.prune(absHours());
        }

        return {
            showReeds, cutReed, tallGrassAhead, cutTallGrass, farm, farmView, fieldTool, fieldHere, tooTiredFor, tillField, sowField, reapGrain,
            get grassHold() {
                return grassHold;
            }, wadeThroughGrass, footing, sinkIn, regrowTallGrass
        };
    }

    InselAdventure.FieldWork = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.FieldWork;
    }
})(typeof window !== "undefined" ? window : globalThis);
