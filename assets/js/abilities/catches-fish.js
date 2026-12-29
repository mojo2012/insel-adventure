/**
 * Insel Adventure - an ability of its own file: lies in shallow water and catches fish by
 * itself, until it is emptied. How much it catches and when it wears out is in
 * FishTrapRules (core.js) with the numbers of data/fishing.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const Ability = InselAdventure.Ability, f = InselAdventure.fields;

    /** @returns {any} */
    function rules() {
        return InselAdventure.FishTrapRules;
    }

    /**
     * Its model needs a buoy, a stake and a rope that reach up to the surface, and the parts
     * catch1, catch2, ... that show what is inside.
     */
    class CatchesFish extends Ability {
        static fields = {
            item: f.text(),              // what it is in the inventory
            reach: f.metres(0.5, 10),    // to empty and repair it
            ahead: f.metres(0.5, 6),     // so far in front of the player it is laid
            apart: f.metres(0, 30),      // from one to the next
            stake: f.metres(0.2, 5),     // length of the stake in the model; the rope there is 1 m
            drawn: f.metres(20, 1000)    // farther away the buoy lies still
        };
        /* Laying it. lay, layHint: for the choice with G; layShort: on the button; layPrompt with E, also with
           fish in sight or in the sea. noneLeft, tooClose, notHere: why it does not go. laid: what happened. */
        static texts = ["lay", "layHint", "layShort", "layPrompt", "layPromptFish", "layPromptSea", "noneLeft", "tooClose", "notHere", "laid", "laidFish", "laidSea",
            /* Emptying it. */
            "label", "empty", "emptyPrompt", "waitingPrompt", "wornPrompt", "worn", "stillEmpty", "emptied", "fish", "crab", "wornNow", "wearing", "goesOn",
            /* Repairing it and taking it along. */
            "repair", "repairFine", "repairHint", "stillGood", "repairNeeds", "repaired", "pack", "packHint", "packWornHint", "packed", "packedCatch", "packedWorn", "packedWornCatch"];
        static fresh = /** @type {any[]} */ ([]);
        /** What FishTrapRules knows about it: catch, wear and times. @type {any} */
        state = null;
        surface = 0;
        shown = -1;
        timer = 0;
        save() {
            this.advance(); return rules().serialize(this.state);
        }
        /** @param {any} saved */
        load(saved) {
            this.state = rules().normalize(saved);
        }
        shaped() {
            /* Stake and rope reach up to the buoy, the mark one finds it by. */
            const e = this.entity, y = this.game.groundH(e.x, e.z);
            this.surface = Math.max(0.9, this.game.waterLevelAt(e.x, e.z) - y);
            e.part("stake").scale.y = (this.surface + 0.85) / this.settings.stake;
            e.part("rope").scale.y = this.surface;
            this.show();
        }
        /** What is inside can be seen. */
        show() {
            const total = this.total;
            if (this.shown === total) {
                return;
            }
            this.shown = total;
            for (let i = 1; i <= rules().MAX_CATCH; i++) {
                this.entity.part("catch" + i).visible = i <= total;
            }
        }
        get total() {
            return rules().totalCatch(this.state);
        }
        get broken() {
            return rules().isBroken(this.state);
        }
        /** Lets the time since the last look pass. */
        advance() {
            rules().advance(this.state, this.game.absHours());
            this.show();
        }
        /** @param {number} dt */
        update(dt) {
            const e = this.entity, S = this.game.S, dx = e.x - S.px, dz = e.z - S.pz, buoy = e.part("buoy");
            this.timer -= dt;
            if (this.timer <= 0) {
                this.timer = 0.5; this.advance();
            }
            if (dx * dx + dz * dz > this.settings.drawn * this.settings.drawn) {
                return;
            }
            /* The buoy rides the little waves over it. */
            buoy.position.y = this.surface + 0.04 + Math.sin(S.playTime * 1.9 + e.x * 0.7 + e.z) * 0.045;
            buoy.rotation.z = Math.sin(S.playTime * 1.4 + e.z) * 0.14;
            buoy.rotation.x = Math.cos(S.playTime * 1.6 + e.x) * 0.11;
        }
        /** What the game says while the player stands at it. */
        prompt() {
            return this.broken ? this.says("wornPrompt") : this.total > 0 ? this.says("emptyPrompt", { count: this.total }) : this.says("waitingPrompt");
        }
        /** Emptying it is collecting (F); here it is repaired or taken along. */
        actions() {
            const self = this, whole = this.state.durability >= rules().MAX_DURABILITY, game = this.game;
            return [
                { icon: game.ICONS.reed, title: this.says("repair"), desc: whole ? this.says("repairFine") : this.says("repairHint", { durability: this.state.durability }),
                    enabled: !whole && game.canAfford(rules().REPAIR_COST), run: function () {
                        self.repair();
                    } },
                { icon: game.ICONS.hand, title: this.says("pack"), desc: this.broken ? this.says("packWornHint") : this.says("packHint"), enabled: true, run: function () {
                    self.pack();
                } }
            ];
        }
        /** Takes the catch out, for the inventory and the count of things from the sea. */
        takeOut() {
            const S = this.game.S, out = rules().collect(this.state, this.game.absHours()), total = out.fish + out.crab;
            this.show();
            S.inv.fish = (S.inv.fish || 0) + out.fish;
            S.inv.crab = (S.inv.crab || 0) + out.crab;
            S.totals.sea = (S.totals.sea || 0) + total;
            S.totals.food += total;
            return { fish: out.fish, crab: out.crab, total: total };
        }
        empty() {
            const self = this, game = this.game, out = this.takeOut();
            if (!out.total) {
                game.toast(this.says(this.broken ? "worn" : "stillEmpty"));
                game.sfx.denied();
                return;
            }
            game.sfx.splash();
            setTimeout(function () {
                game.sfx.pickup();
            }, 160);
            const caught = ["fish", "crab"].filter(function (type) {
                return /** @type {any} */ (out)[type];
            }).map(function (type) {
                game.bumpChip(type); return self.says(type, out);
            });
            game.toast(InselAdventure.sentences(this.says("emptied", { list: caught.join(", ") }),
                this.broken ? this.says("wornNow") : this.state.durability <= 2 ? this.says("wearing", { durability: this.state.durability }) : this.says("goesOn")));
            this.done();
        }
        repair() {
            const game = this.game;
            if (this.state.durability >= rules().MAX_DURABILITY) {
                game.toast(this.says("stillGood")); return;
            }
            if (!game.canAfford(rules().REPAIR_COST)) {
                game.toast(this.says("repairNeeds"));
                game.sfx.denied();
                return;
            }
            game.payCost(rules().REPAIR_COST);
            rules().repair(this.state);
            game.sfx.build();
            game.toast(this.says("repaired"));
            this.done();
        }
        /** Takes it along with its catch; of a worn one only branches are left. */
        pack() {
            const game = this.game, e = this.entity, inv = game.S.inv, item = this.settings.item;
            if (!e.world.holds(e)) {
                return;
            }
            const out = this.takeOut(), broken = this.broken;
            e.world.remove(e);
            game.sfx.splash();
            if (broken) {
                inv.branch = (inv.branch || 0) + 2;
            } else {
                inv[item] = (inv[item] || 0) + 1;
            }
            game.toast(InselAdventure.sentences(this.says(broken ? "packedWorn" : "packed"), out.total && this.says(broken ? "packedWornCatch" : "packedCatch")));
            this.done();
        }
        done() {
            this.game.refreshHUD();
            this.game.saveGame("action");
        }

        /** The nearest one in reach of the player, with all it has caught by now, or null. @param {any} world */
        static near(world) {
            const e = world.nearest(CatchesFish, { x: world.game.S.px, z: world.game.S.pz }, function (/** @type {CatchesFish} */ one) {
                return one.settings.reach;
            });
            if (e) {
                e.get(CatchesFish).advance();
            }
            return e;
        }
        /** The kind of thing that is this item in the inventory, or null. @param {string} item @returns {string | null} */
        static thingOf(item) {
            const Kind = InselAdventure.Entities.all().find(function (/** @type {any} */ kind) {
                return (InselAdventure.Entities.settings(kind.id, CatchesFish) || {}).item === item;
            });
            return Kind ? Kind.id : null;
        }
        /**
         * Where the player would lay one they carry, when it goes there, or null. words: its texts,
         * prompt: what the game says; more see spot().
         * @param {any} world @returns {any}
         */
        static offer(world) {
            const inv = world.game.S.inv, Kind = InselAdventure.Entities.all().find(function (/** @type {any} */ kind) {
                return inv[(InselAdventure.Entities.settings(kind.id, CatchesFish) || {}).item] > 0;
            });
            const spot = Kind && CatchesFish.spot(world, Kind.id);
            if (!spot || !spot.valid) {
                return null;
            }
            const words = InselAdventure.Catalogs.things[Kind.id];
            return Object.assign(spot, { id: Kind.id, words: words, prompt: spot.quality > 1.2 ? words.layPromptFish : spot.habitat === "sea" ? words.layPromptSea : words.layPrompt });
        }
        /** The spot in front of the player: depth, sea or fresh water and the fish seen there. @param {any} world @param {string} id */
        static spot(world, id) {
            const game = world.game, S = game.S, settings = InselAdventure.Entities.settings(id, CatchesFish), heading = game.controlHeading();
            const x = S.px + Math.sin(heading) * settings.ahead, z = S.pz + Math.cos(heading) * settings.ahead, depth = game.waterDepthAt(x, z), right = rules().canPlace(depth);
            return { x: x, z: z, rot: S.face, right: right, habitat: game.waterLevelAt(x, z) > 0.05 ? "fresh" : "sea", quality: right ? game.fishSeen(x, z) : 0,
                valid: right && !world.with(CatchesFish).some(function (/** @type {any} */ e) {
                    return Math.hypot(e.x - x, e.z - z) < settings.apart;
                }) };
        }
        /** Lays one from the inventory out. @param {any} world @param {string | null} id */
        static lay(world, id) {
            const game = world.game, S = game.S;
            if (!id || S.mode !== "playing" || S.sleeping) {
                return;
            }
            const words = InselAdventure.Catalogs.things[id], item = InselAdventure.Entities.settings(id, CatchesFish).item, spot = CatchesFish.spot(world, id);
            if (!(S.inv[item] > 0) || !spot.valid) {
                game.toast(!(S.inv[item] > 0) ? words.noneLeft : spot.right ? words.tooClose : words.notHere);
                game.sfx.denied();
                return;
            }
            S.inv[item] -= 1;
            world.place(id, { x: spot.x, z: spot.z, rot: spot.rot, saved: [rules().serialize(rules().lay(spot, game.absHours()))] });
            game.recordDiscovery("milestone", "fishTrap", InselAdventure.phrase("logbook.milestones.fishTrap"));
            game.sfx.splash();
            game.toast(spot.quality > 1.2 ? words.laidFish : spot.habitat === "sea" ? words.laidSea : words.laid);
            game.refreshHUD();
            game.saveGame("action");
        }
    }

    InselAdventure.Abilities.CatchesFish = CatchesFish;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = CatchesFish;
    }
})(typeof window !== "undefined" ? window : globalThis);
