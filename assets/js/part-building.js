/**
 * Insel Adventure - building piece by piece with the hammer, and choosing the place of a building.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;

    function create(game) {
        const {
            tire, forestStreamer, S, parts, BUILDINGS, tone, noiseBurst, sfx, ICONS, costText, canAfford, payCost, equipTool, crafting,
            toast, buildMenu, refreshHUD
        } = game;
        const $ = function (id) {
            return document.getElementById(id);
        };

        /* ================= Building piece by piece =================
           The pieces are classes in pieces/, snapping lives in building-grid.js, preview and meshes in
           building-mode.js. Here: the choice of pieces, paying, hammering, the menu
           of a finished piece. */
        const Tools = InselAdventure.Tools, { Builds } = InselAdventure.ToolAbilities;
        const PARTS_OF = InselAdventure.BuildingGrid;
        let partTier = 0;
        const PIECES = InselAdventure.Catalogs.pieces, { PartPlan, Deck } = InselAdventure.PieceAbilities;
        /** Simple line drawing of a piece. @param {string} kind */
        function partIcon(kind) {
            return '<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path d="' + PIECES[kind].icon + '" fill="rgba(201,160,106,.35)" stroke="#e3c08a" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>';
        }
        function partName(p) {
            return PIECES[p.kind].label + " (" + PARTS_OF.TIERS[p.tier].short + ")";
        }
        /** Choice of the material above the list of pieces. */
        function fillPartTiers() {
            $("buildTiers").replaceChildren.apply($("buildTiers"), PARTS_OF.TIERS.map(function (tier, i) {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "tierBtn" + (i === partTier ? " active" : "");
                b.textContent = tier.label;
                b.setAttribute("aria-pressed", i === partTier ? "true" : "false");
                b.addEventListener("click", function () {
                    partTier = i; buildMenu.refreshBuildPanel(true);
                });
                return b;
            }));
        }
        function choosePart(type) {
            if (!type || S.mode !== "playing" || S.sleeping) {
                return;
            }
            if (S.swimming || game.climbing.climb || S.skid) {
                toast(phrase("partBuilding.needFirmFootingBuild")); sfx.denied(); return;
            }
            equipTool(Tools.needed(S, Builds).tool, false);
            game.work.toggleBuild(false);
            parts.choose(type, partTier);
            document.body.classList.add("placing");
        }
        function stopPlacing() {
            if (parts.chosen) {
                parts.stop();
            }
            siting = null;
            document.body.classList.remove("placing", "siting");
        }
        /* Furniture, fires and ovens: the book closes and a see-through picture shows
           where the thing would stand, until E sets it down or Esc gives up. */
        let siting = null;
        function chooseSite(key) {
            if (S.mode !== "playing" || S.sleeping) {
                return;
            }
            if (S.swimming || game.climbing.climb || S.skid) {
                toast(phrase("partBuilding.needFirmFootingBuild")); sfx.denied(); return;
            }
            game.work.toggleBuild(false);
            stopPlacing();
            siting = key;
            document.body.classList.add("placing", "siting");
        }
        function sitingAction() {
            const b = BUILDINGS[siting], fits = game.placing.spotValid(game.placing.buildSpot(siting), siting), paid = canAfford(b.cost);
            const why = !fits ? phrase("partBuilding.doesntFitMoveLittle") : paid ? "" : phrase("partBuilding.dontHaveEnoughMaterial");
            return { kind: "site", label: phrase("partBuilding.build"), x: S.px, z: S.pz, markerScale: 1,
                prompt: InselAdventure.hints("<b>" + b.label + "</b> · " + buildMenu.costHtml(b.cost), why ? '<span class="k">' + why + "</span>" : window.matchMedia("(pointer: fine)").matches && phrase("partBuilding.buildSomethingElseStop")) };
        }
        /** A key of the belt: takes the tool in the hand; what is there already may have more to offer. */
        function takeTool(type) {
            const tool = Tools.tool(type), skills = tool ? tool.abilities : [];
            if (S.tools.equipped === type && skills.some(function (/** @type {any} */ skill) {
                return skill.again(game);
            })) {
                return;
            }
            equipTool(type, true);
            skills.forEach(function (/** @type {any} */ skill) {
                skill.taken(game);
            });
        }
        /** What G and X change about the tool in the hand, or null. */
        function toolModes() {
            const tool = S.tools[S.tools.equipped] && Tools.tool(S.tools.equipped);
            return tool ? tool.abilities.map((/** @type {any} */ skill) => skill.modes(game)).find(Boolean) || null : null;
        }
        const sightLine = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, reach: 6.5 };
        /** Preview and aimed piece follow the line of sight. */
        function lookAtParts(dt) {
            const flat = Math.cos(S.pitch), idle = S.mode === "playing" && !S.sleeping && !game.climbing.climb && !S.resting && !S.swimming && !document.body.classList.contains("dialogOpen");
            sightLine.x = S.px; sightLine.y = S.py + 1.55; sightLine.z = S.pz;
            sightLine.dx = -Math.sin(S.yaw) * flat; sightLine.dy = -Math.sin(S.pitch); sightLine.dz = -Math.cos(S.yaw) * flat;
            if (!idle && !parts.job) {
                parts.hide(); return;
            }
            parts.update(dt, sightLine, S.yaw + Math.PI, !!Tools.held(S, Builds));
        }
        /** Prompt and button while a piece is being placed. */
        function placingAction() {
            const chosen = parts.chosen, piece = PIECES[chosen.kind], cost = piece.cost[chosen.tier], target = parts.target;
            const why = parts.job ? phrase("partBuilding.building") : !target ? (parts.bases.length ? phrase("partBuilding.lookFreeSpotBuilding") : PARTS_OF.REASONS.noBase) : target.reason || (canAfford(cost) ? "" : phrase("partBuilding.dontHaveEnoughMaterial"));
            const keysToo = window.matchMedia("(pointer: fine)").matches ? phrase("partBuilding.placingKeys") : "";
            return { kind: "place", label: phrase("partBuilding.build"), x: S.px, z: S.pz, markerScale: 1,
                prompt: InselAdventure.hints("<b>" + piece.label + "</b>", buildMenu.costHtml(cost), why ? '<span class="' + (parts.job ? "" : "lack") + '">' + why + "</span>" : keysToo) };
        }
        /** Hammer strokes for a while, then done(). */
        function workOnPart(base, piece, seconds, done) {
            const at = piece.centre(), far = Math.hypot(at.x - S.px, at.z - S.pz) > 0.3;
            equipTool(Tools.needed(S, Builds).tool, false);
            game.work.beginAction("build", { x: far ? at.x : S.px + Math.sin(S.face), z: far ? at.z : S.pz + Math.cos(S.face), r: 0.4, stay: true });
            parts.begin(base, piece, seconds, done);
        }
        function placePart() {
            const chosen = parts.chosen, target = parts.target;
            if (!chosen || parts.job) {
                return;
            }
            const cost = PIECES[chosen.kind].cost[chosen.tier];
            const why = !target ? phrase("partBuilding.partDoesntFitAnywhere") : target.reason ||
        (canAfford(cost) ? "" : phrase("partBuilding.missingMaterialCosts", { part: PIECES[chosen.kind].label, cost: costText(cost) }));
            if (why) {
                toast(why); sfx.denied(); return;
            }
            workOnPart(target.base, target.piece, PIECES[chosen.kind].time, function (job) {
                /* Paid when it stands, so nothing is lost by leaving in between. */
                const reason = parts.check(job.base, job.piece) || (canAfford(cost) ? "" : phrase("partBuilding.dontHaveEnoughMaterial"));
                if (reason) {
                    toast(reason); sfx.denied(); return;
                }
                payCost(cost);
                tire(1);
                if (job.piece.footprint()) {
                    const at = job.piece.centre();
                    game.felling.clearFelledTrees(at.x, at.z, 2.0);
                    forestStreamer.addExclusion(at.x, at.z, 2.9);
                }
                parts.add(job.base, job.piece);
                finishPart();
            });
        }
        function finishPart() {
            sfx.build();
            refreshHUD();
            game.saving.saveGame("action");
        }
        function toggleDoor(door) {
            parts.toggleDoor(door.base, door.piece);
            const open = door.piece.get(InselAdventure.PieceAbilities.Swings).open;
            noiseBurst(0.12, open ? 700 : 420, 0.14); tone(open ? 190 : 150, 0.10, "triangle", 110, 0.07);
            game.saving.saveGame("action");
        }
        /** Furniture standing on a foundation or floor. */
        function furnitureOn(base, piece) {
            return game.entities.all().filter(function (f) {
                const c = base.cellAt(f.x, f.z), dx = Math.abs(c.i - piece.i), dz = Math.abs(c.k - piece.k);
                return f.y != null && Math.abs(f.y - base.y - piece.l * PARTS_OF.STOREY) < 0.3 && dx <= 1 && dz <= 1 && (dx + dz === 0 || furnitureReaches(base, piece, f));
            });
        }
        function furnitureReaches(base, piece, f) {
            const l = base.toLocal(f.x, f.z), half = PARTS_OF.CELL / 2 + (BUILDINGS[f.kind].floor.reach || 0.9);
            return Math.abs(l.x - piece.i * PARTS_OF.CELL) < half && Math.abs(l.z - piece.k * PARTS_OF.CELL) < half;
        }
        /** Upgrade or demolish a finished piece. */
        function openPartMenu(hit) {
            const base = hit.base, piece = hit.piece, info = PIECES[piece.kind], at = piece.centre();
            if (parts.job) {
                return;
            }
            const things = piece.has(Deck) ? furnitureOn(base, piece) : [];
            const held = {}, plan = piece.get(PartPlan), resting = base.dependents(piece), next = plan.upgrade(piece.tier), back = plan.refund(piece.tier);
            resting.forEach(function (p) {
                const name = PIECES[p.kind].label; held[name] = (held[name] || 0) + 1;
            });
            const load = Object.keys(held).map(function (name) {
                return held[name] + "× " + name;
            }).join(", ");
            game.menus.openChoiceMenu(at, function (wrap) {
                $("pitTitle").textContent = info.label;
                $("pitSub").textContent = phrase("partBuilding.materialLabelDesc", { label: PARTS_OF.TIERS[piece.tier].label, desc: info.desc });
                if (next) {
                    wrap.appendChild(game.menus.menuChoiceButton({ icon: ICONS.hammer, title: phrase("partBuilding.upgradeLabel", { label: PARTS_OF.TIERS[piece.tier + 1].label }),
                        desc: canAfford(next) ? phrase("partBuilding.costsCost", { cost: costText(next) }) : phrase("partBuilding.notEnoughMaterialCosts", { cost: costText(next) }), enabled: canAfford(next),
                        run: function () {
                            workOnPart(base, piece, info.time, function () {
                                if (!base.holds(piece) || !canAfford(next)) {
                                    return;
                                }
                                payCost(next);
                                parts.upgrade(base, piece);
                                toast(phrase("partBuilding.partFinished", { part: partName(piece) }));
                                finishPart();
                            });
                        } }));
                }
                wrap.appendChild(game.menus.menuChoiceButton({ icon: ICONS.axe, title: phrase("partBuilding.tearDown"),
                    desc: load ? phrase("partBuilding.notYetHoldingUp", { load }) : things.length ? phrase("partBuilding.notYetClearAway") : phrase("partBuilding.getCostBack", { cost: costText(back) }),
                    enabled: !load && !things.length,
                    run: function () {
                        workOnPart(base, piece, 0.9, function () {
                            if (!base.holds(piece) || base.dependents(piece).length) {
                                return;
                            }
                            parts.remove(base, piece);
                            crafting.refundCost(back);
                            toast(phrase("partBuilding.labelTornDownCost", { label: info.label, cost: costText(back) }));
                            finishPart();
                        });
                    } }));
                things.forEach(function (f) {
                    f.actions("floor").forEach(function (/** @type {any} */ choice) {
                        wrap.appendChild(game.menus.menuChoiceButton(choice));
                    });
                });
                wrap.appendChild(game.menus.menuChoiceButton({ icon: partIcon("wall"), title: phrase("partBuilding.keepBuilding"), desc: phrase("partBuilding.choosePart"), enabled: true, run: function () {
                    buildMenu.openBuildTab("parts");
                } }));
                wrap.appendChild(game.menus.menuChoiceButton({ icon: "", title: phrase("partBuilding.cancel"), desc: phrase("partBuilding.leaveEverything"), enabled: true, leaves: true, run: function () {} }));
            });
        }

        return {
            get partTier() {
                return partTier;
            }, partIcon, partName, fillPartTiers, choosePart, stopPlacing, get siting() {
                return siting;
            }, chooseSite,
            sitingAction, takeTool, toolModes, lookAtParts, placingAction, placePart, toggleDoor, openPartMenu
        };
    }

    InselAdventure.PartBuilding = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.PartBuilding;
    }
})(typeof window !== "undefined" ? window : globalThis);
