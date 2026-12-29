/**
 * Insel Adventure - swimming or wading, and drinking from water and vessel.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            clamp, terrain, LAKES, riverInfo, waterLevelAt, groundH, trenches, riverCourses, logBridges, places, S, sfx, syncSwimTool, crafting, canAfford, toast,
            refreshHUD, beginAction, toggleBuild, saving
        } = game;


        /* ================= Swimming and wading =================
           The state depends only on the actual water depth at the player's
           feet, never on mere proximity to a river: below chest depth
           (about 1.3 m for this character) the player wades upright, and
           only chest-deep water switches to swimming. A small hysteresis
           band keeps the state from flickering at the threshold. */
        const { begins: SWIM_ENTER_DEPTH, ends: SWIM_EXIT_DEPTH, wading: WADE_DEPTH } = InselAdventure.GameData.movement.swim.depth;
        function updateSwimState(depth) {
            const wasSwimming = !!S.swimming;
            S.swimming = S.swimming ? depth > SWIM_EXIT_DEPTH
                : depth > SWIM_ENTER_DEPTH;
            S.wading = !S.swimming && depth > WADE_DEPTH;
            S.waterDepth = depth;
            /* Deep water stows the tool, wading out re-equips it. Diving only
               happens while swimming, so this one transition covers both. */
            if (S.swimming !== wasSwimming) {
                syncSwimTool();
            }
        }

        /* ================= Drinking and vessel =================
           Fresh water: river, lake and well. Seawater does not quench thirst,
           but the hint about that is attempt-only (InselAdventure.DrinkRules): approaching,
           wading, swimming or diving in the sea never shows it. It appears
           once per explicit drink attempt - selecting the neutral context
           "Trinken" action (E / action button) or trying to drink/fill via
           the vessel action (R, inventory, build panel) with an empty vessel. */
        const { WaterSource } = InselAdventure.Abilities;
        function freshWaterNear() {
            let i, d;
            const pool = places.poolNear(S.px, S.pz, S.py);
            if (pool) {
                return { kind: "water", place: "caveLake", x: S.px, z: S.pz };
            }
            if (places.caveAt(S.px, S.pz, S.py) || logBridges.some(function (b) {
                return b.floorAt(S.px, S.pz, S.py) !== null;
            })) {
                return null;
            }
            const source = WaterSource.near(game.entities);
            if (source) {
                return { kind: "source", place: source.get(WaterSource).endless ? "well" : "seep", source: source, x: source.x, z: source.z };
            }
            const gH = groundH(S.px, S.pz);
            const wl = waterLevelAt(S.px, S.pz);
            if (wl > 0.3 && wl - gH > 0.18) {
                return { kind: "water", place: "water", x: S.px, z: S.pz };
            }
            if (trenches.wetNear(S.px, S.pz, 1.8) || riverCourses.inStream(S.px, S.pz, 1.5)) {
                return { kind: "water", place: "trench", x: S.px, z: S.pz };
            }
            const ri = riverInfo(S.px, S.pz);
            if (ri && !ri.dry && ri.bed > 0.35 && ri.dist < 15 && gH < ri.bed + 2.7 && (!riverCourses.changed || terrain.riverSurface.flowsNear(S.px, S.pz, 6))) {
                return { kind: "river", place: "river", x: S.px, z: S.pz };
            }
            for (i = 0; i < LAKES.length; i++) {
                const lk = LAKES[i];
                d = Math.hypot(lk.x - S.px, lk.z - S.pz);
                if (d < lk.r * 0.97 + 8 && gH < lk.level + 2.6) {
                    return { kind: "lake", place: "lake", x: S.px, z: S.pz };
                }
            }
            return null;
        }
        function saltWaterHere() {
            const gH = groundH(S.px, S.pz);
            /* Only when really in the sea (wading, swimming or diving), not
               just walking along the beach. Fresh water nearby (river mouth)
               is not excluded here; DrinkRules gives it precedence. */
            return waterLevelAt(S.px, S.pz) - gH > 0.15;
        }
        /* Measured drinking context for InselAdventure.DrinkRules. Pass the fresh-water
           source nearestInteract() already found to avoid measuring twice. */
        function drinkContext(fresh) {
            return {
                fresh: fresh === undefined ? !!freshWaterNear() : !!fresh,
                salt: saltWaterHere(),
                swimming: !!S.swimming,
                diving: !!S.diving,
                resting: !!S.resting,
                vesselOwned: !!S.vessel.owned,
                vesselWater: S.vessel.water,
                thirst: S.thirst
            };
        }
        /* The seawater hint, shown once per explicit drink/fill attempt. */
        function saltWaterHint() {
            toast(phrase("drinking.cantDrinkSaltWater"));
            sfx.denied();
        }
        function drinkDirect(/** @type {any} */ src) {
            if (S.thirst > 96) {
                toast(phrase("drinking.notThirsty")); return;
            }
            const well = src && src.source ? src.source.get(WaterSource) : null;
            if (well && well.sips() < 1) {
                toast(well.says("nearlyEmpty"));
                sfx.denied();
                return;
            }
            beginAction("scoop", well
                ? { x: src.x, z: src.z, r: 1.0, height: 0.75 } : null, function () {
                if (well) {
                    if (!(well.sips() >= 1)) {
                        return;
                    }
                    well.take(1);
                }
                S.thirst = clamp(S.thirst + 58, 0, 100);
                sfx.drink();
                toast(well ? well.says("drunk") : phrase("drinking.drinkCoolFreshWater"));
                refreshHUD();
                saving.saveGame("action");
            });
        }
        function fillVessel(/** @type {any} */ src) {
            if (!S.vessel.owned) {
                toast(phrase("drinking.dontHaveDrinkingVessel"));
                sfx.denied();
                return;
            }
            if (S.vessel.water >= 3) {
                toast(phrase("drinking.drinkingVesselAlreadyFull")); return;
            }
            const well = src && src.source ? src.source.get(WaterSource) : null;
            if (well && well.sips() < 1) {
                toast(well.says("nearlyEmpty"));
                sfx.denied();
                return;
            }
            beginAction("fill", null, function () {
                if (well) {
                    /* Only as many whole sips as there are. */
                    const sips = Math.min(3 - S.vessel.water, Math.floor(well.sips()));
                    if (!(sips >= 1)) {
                        return;
                    }
                    well.take(sips);
                    S.vessel.water += sips;
                } else {
                    S.vessel.water = 3;
                }
                sfx.splash();
                toast(phrase("drinking.drinkingVesselFilledWater", { water: S.vessel.water }));
                refreshHUD();
                saving.saveGame("action");
            });
        }
        function drinkFromVessel() {
            if (!S.vessel.owned) {
                toast(phrase("drinking.dontHaveDrinkingVessel"));
                sfx.denied();
                return;
            }
            if (S.vessel.water <= 0) {
                toast(phrase("drinking.drinkingVesselEmptyFill"));
                sfx.denied();
                return;
            }
            if (S.thirst > 96) {
                toast(phrase("drinking.notThirsty")); return;
            }
            S.vessel.water--;
            S.thirst = clamp(S.thirst + 44, 0, 100);
            beginAction("drink");
            sfx.drink();
            toast(phrase("drinking.sipDrinkingVesselWater", { water: S.vessel.water }));
            refreshHUD();
            saving.saveGame("action");
        }
        function vesselAction() {
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            const outcome = InselAdventure.DrinkRules.vesselOutcome(drinkContext());
            if (outcome === "standUp") {
                game.resting.standUp(); return;
            }
            if (outcome === "craftVessel") {
                if (canAfford(InselAdventure.Catalogs.vessel.cost)) {
                    crafting.craftVessel();
                } else {
                    toggleBuild(true);
                    toast(phrase("drinking.drinkingVesselNeed1"));
                }
                return;
            }
            if (outcome === "fill") {
                fillVessel(freshWaterNear());
            } else if (outcome === "saltWater") {
                saltWaterHint();
            } else {
                drinkFromVessel();
            }
        }

        return {
            SWIM_ENTER_DEPTH, updateSwimState, freshWaterNear, drinkContext, saltWaterHint, drinkDirect, fillVessel, vesselAction
        };
    }

    InselAdventure.Drinking = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.Drinking;
    }
})(typeof window !== "undefined" ? window : globalThis);
