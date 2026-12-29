/**
 * Insel Adventure - where a building may stand.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            riverInfo, waterLevelAt, coastDist, groundH, groundSlope, tire, collisionGrid, forestStreamer, boulders, wrecks, rockArches, rockNear,
            bridgeNear, places, S, parts, BUILDINGS, TOOLS, sfx, costText, canAfford, payCost, equipTool, crafting, toast, buildMenu,
            stopPlacing, refreshHUD
        } = game;


        function buildSpot(key) {
            const inside = BUILDINGS[key].floor && floorSpot(key);
            if (inside) {
                return inside;
            }
            const fx = Math.sin(S.face), fz = Math.cos(S.face);
            const dist = BUILDINGS[key].distance;
            return { x: S.px + fx * dist, z: S.pz + fz * dist };
        }
        /** Place for furniture on the floor of a base, in line with its walls; null outside. */
        function floorSpot(key) {
            const deck = parts.deckAt(S.px, S.pz, S.py);
            if (!deck) {
                return null;
            }
            const quarter = Math.PI / 2, floor = BUILDINGS[key].floor, size = floor.size;
            const rot = deck.base.rot + Math.round((S.face + Math.PI - deck.base.rot) / quarter) * quarter, c = Math.cos(rot), sn = Math.sin(rot);
            /** @type {any} */
            let spot = null, walled = null;
            function fits(spot) {
                for (let n = 0; n < 9; n++) {
                    const lx = (n % 3 - 1) * size[0], lz = (Math.floor(n / 3) - 1) * size[1], x = spot.x + lx * c + lz * sn, z = spot.z - lx * sn + lz * c, there = parts.deckAt(x, z, deck.y);
                    if (!there || there.base !== deck.base || !places.boxes.open(x, deck.y + 0.3, z, 0.02) || !places.boxes.open(x, deck.y + 1.2, z, 0.02)) {
                        return false;
                    }
                }
                return !game.pits.anyNear(game.entities.all().filter(function (f) {
                    return f.y != null && Math.abs(f.y - deck.y) < 1;
                }), spot, floor.room);
            }
            for (let d = 2.2; d >= floor.nearest; d -= 0.2) {
                spot = { x: S.px + Math.sin(S.face) * d, z: S.pz + Math.cos(S.face) * d, y: deck.y, rot: rot };
                spot.free = fits(spot);
                const place = floor.freeSide ? withFreeSide(spot, fits, key) : spot.free && spot;
                if (place) {
                    return place;
                }
                if (spot.walled) {
                    walled = walled || spot;
                }
            }
            return walled || spot;
        }
        /** The place for a bed, moved up to the wall beside it if only then one can get out on the other side; else null. */
        function withFreeSide(spot, fits, /** @type {string} */ key) {
            for (let n = 0; n < 9; n++) {
                const move = Math.ceil(n / 2) * 0.12 * (n % 2 ? 1 : -1);
                const at = Object.assign({}, spot, { free: true, x: spot.x + Math.cos(spot.rot) * move, z: spot.z - Math.sin(spot.rot) * move });
                if (!(move ? fits(at) : spot.free)) {
                    continue;
                }
                if (game.resting.canGetOut(at, key)) {
                    return at;
                }
                spot.walled = true; spot.free = false;
            }
            return null;
        }
        function spotValid(spot, key) {
            if (spot.y != null) {
                return spot.free;
            }
            if (parts.near(spot.x, spot.z, BUILDINGS[key].radius + 0.3)) {
                return false;
            }
            if (coastDist(spot.x, spot.z) > 0.995) {
                return false;
            }
            const radius = BUILDINGS[key].radius;
            const h = groundH(spot.x, spot.z);
            if (h < waterLevelAt(spot.x, spot.z) + 0.45) {
                return false;
            }
            const ri = riverInfo(spot.x, spot.z);
            if (ri && !ri.dry && ri.dist < radius + 4) {
                return false;
            }
            /* Footprint: level enough and on land everywhere. */
            let minH = h, maxH = h;
            for (let a = 0; a < 8; a++) {
                const sx = spot.x + Math.cos(a * Math.PI / 4) * radius * 0.85;
                const sz = spot.z + Math.sin(a * Math.PI / 4) * radius * 0.85;
                const sh = groundH(sx, sz);
                if (sh < waterLevelAt(sx, sz) + 0.4) {
                    return false;
                }
                if (sh < minH) {
                    minH = sh;
                }
                if (sh > maxH) {
                    maxH = sh;
                }
            }
            if (maxH - minH > 1.5) {
                return false;
            }
            if (groundSlope(spot.x, spot.z) > 0.72) {
                return false;
            }
            if (forestStreamer.hasTreeWithin(spot.x, spot.z, radius + 1.1)) {
                return false;
            }
            /* Do not build into other buildings, holes, rocks or trees. */
            if (rockNear(spot.x, spot.z, radius + 0.6) || game.crags.near(spot.x, spot.z, radius + 0.6) || rockArches.at(spot.x, spot.z, radius) || bridgeNear(spot.x, spot.z, radius)) {
                return false;
            }
            if (game.entities.with(InselAdventure.Abilities.Placement).some(function (/** @type {any} */ e) {
                return Math.hypot(spot.x - e.x, spot.z - e.z) < radius + e.get(InselAdventure.Abilities.Placement).settings.room;
            })) {
                return false;
            }
            /* A filled-in patch is just loose earth, no obstacle to build on. */
            if (game.entities.with(InselAdventure.Abilities.Hollow).some(function (/** @type {any} */ e) {
                const hollow = e.get(InselAdventure.Abilities.Hollow); return !hollow.filled && Math.hypot(spot.x - e.x, spot.z - e.z) < radius + hollow.settings.building;
            })) {
                return false;
            }
            for (let i = 0; i < boulders.length; i++) {
                if (boulders[i].hitsLeft > 0 &&
            Math.hypot(spot.x - boulders[i].x, spot.z - boulders[i].z) <
              radius + boulders[i].s + 0.6) {
                    return false;
                }
            }
            if (crafting.activeBuild &&
          Math.hypot(spot.x - crafting.activeBuild.x, spot.z - crafting.activeBuild.z) <
            radius + BUILDINGS[crafting.activeBuild.key].radius) {
                return false;
            }
            /* Lying trees do not count: building clears them away. */
            let blocked = wrecks.some(function (w) {
                return Math.hypot(spot.x - w.x, spot.z - w.z) < radius + 4.8;
            });
            collisionGrid.near(spot.x, spot.z, function (c) {
                if (!c.built && !c.soft && !c.fallen &&
            InselAdventure.CollisionGrid.distance(c, spot.x, spot.z) < radius - c.r * 0.3) {
                    blocked = true;
                }
            });
            return !blocked;
        }
        function tryBuild(key) {
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            const b = BUILDINGS[key];
            if (crafting.activeBuild) {
                toast(phrase("buildPlacing.alreadyBuildingLabelLarge", { label: BUILDINGS[crafting.activeBuild.key].label }));
                sfx.denied();
                return;
            }
            const /** @type {string[]} */ missingTools = [];
            (b.tools || []).forEach(function (/** @type {string} */ type) {
                if (!S.tools[type]) {
                    missingTools.push(phrase("buildPlacing.toolCost", { tool: InselAdventure.inside(TOOLS[type].label), cost: costText(TOOLS[type].cost) }));
                }
            });
            if (missingTools.length) {
                toast(phrase("buildPlacing.oneStillNeedList", { one: b.one, list: InselAdventure.listed(missingTools) }));
                sfx.denied();
                buildMenu.refreshBuildPanel();
                return;
            }
            if (!canAfford(b.cost)) {
                toast(phrase("buildPlacing.stillMissingMaterialsLabel", { label: b.label, cost: costText(b.cost) }));
                sfx.denied();
                return;
            }
            const spot = buildSpot(key);
            if (!spotValid(spot, key)) {
                toast(spot.walled ? phrase("buildPlacing.oneLongSideBed") : spot.y != null ? phrase("buildPlacing.notEnoughRoomFloor") : phrase("buildPlacing.wontWorkFindMore"));
                sfx.denied();
                return;
            }
            payCost(b.cost);
            game.felling.clearFelledTrees(spot.x, spot.z, BUILDINGS[key].radius + 0.4);
            forestStreamer.addExclusion(spot.x, spot.z,
                b.clear);
            const rotToPlayer = spot.y != null ? spot.rot : Math.atan2(S.px - spot.x, S.pz - spot.z);
            crafting.startLargeBuild(key, spot, rotToPlayer);
            const hammer = (b.tools || []).find(function (/** @type {string} */ type) {
                return InselAdventure.Tools.skill(type, InselAdventure.ToolAbilities.Builds);
            });
            if (hammer) {
                equipTool(hammer, false);
                game.work.beginAction("build", { x: spot.x, z: spot.z, r: Math.max(0.9, BUILDINGS[key].radius * 0.82) });
                tire(4);
            }
            sfx.build();
            toast(phrase("buildPlacing.constructionStartedLabelBuild", { label: b.label, buildTime: b.buildTime }));
            stopPlacing();
            refreshHUD();
            game.saving.saveGame("action");
        }

        return {
            buildSpot, floorSpot, spotValid, tryBuild
        };
    }

    InselAdventure.BuildPlacing = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.BuildPlacing;
    }
})(typeof window !== "undefined" ? window : globalThis);
