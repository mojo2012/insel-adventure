/**
 * Insel Adventure - an ability of its own file: a fruit can be planted here, grows and bears.
 * What can be planted, how long it takes and how much it gives is in data/forestry.js
 * (planted), the names in PitRules.FRUITS; the models are made by planted-models.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const Ability = InselAdventure.Ability, f = InselAdventure.fields;

    /** It says "planted" when something is put in, also when a saved game is loaded. */
    class Growth extends Ability {
        static fields = {
            seedling: f.metres(0, 1),   // so high above the ground the shoot sits
            trunk: f.group({ tree: f.metres(0.1, 3), palm: f.metres(0.1, 3), bush: f.metres(0.1, 3) }),   // what one bumps into, by the way it grows
            solid: f.number(0, 1)       // from this share of its full size on
        };
        static get fresh() {
            return null;
        }
        /** What is planted, or null. @type {string | null} */
        fruit = null;
        /** Hours of the game. */
        plantedAt = 0;
        lastHarvest = 0;
        /** Share of its full size, 0 for a shoot. */
        scale = 0;
        /** Its model. @type {any} */
        model = null;
        /** Its apples, one mesh each. @type {any[]} */
        apples = [];
        /** Makes every one look different. */
        seed = 0;
        /** Seconds it still sways after it was shaken. */
        shake = 0;
        /** @type {any} */
        collider = null;
        made = "";
        /** Days since it was planted; -1 when nothing is. */
        get age() {
            return this.fruit === null ? -1 : Math.max(0, (this.game.absHours() - this.plantedAt) / 24);
        }
        /** Names and times of what is planted, or null. */
        get info() {
            return this.fruit === null ? null : InselAdventure.PitRules.fruitInfo(this.fruit);
        }
        /** null, "shoot" or "plant". */
        get stage() {
            return this.fruit === null ? null : this.age < this.info.sproutDays ? "shoot" : "plant";
        }
        /** Old enough to bear? */
        get mature() {
            return this.fruit !== null && this.age >= this.info.matureDays;
        }
        /** Is there something to harvest? */
        get ripe() {
            if (!this.mature) {
                return false;
            }
            /* Apples hang one by one: ripe while any are left. */
            const hanging = this.game.pits.hanging(this.entity);
            return hanging !== null ? hanging > 0 : this.game.absHours() - this.lastHarvest >= this.info.regrowHours;
        }
        save() {
            return this.fruit === null ? null : [this.fruit, this.plantedAt, this.lastHarvest];
        }
        /** @param {any} saved */
        load(saved) {
            if (!Array.isArray(saved) || !InselAdventure.PitRules.fruitInfo(saved[0]) || !Number.isFinite(saved[1])) {
                return;
            }
            this.fruit = saved[0];
            this.plantedAt = Math.max(0, saved[1]);
            this.lastHarvest = Number.isFinite(saved[2]) ? Math.max(0, saved[2]) : 0;
        }
        shaped() {
            const self = this; this.entity.on("later", function () {
                self.look();
            });
        }
        placed() {
            this.seed = this.entity.world.with(Growth).length;
            if (this.fruit !== null) {
                this.entity.emit("planted");
            }
            this.look();
        }
        removed() {
            if (this.collider) {
                this.game.collisionGrid.remove(this.collider);
            }
            this.collider = null;
        }
        /** @param {string} fruit */
        plant(fruit) {
            this.fruit = fruit; this.plantedAt = this.game.absHours(); this.lastHarvest = 0;
            this.entity.emit("planted");
            this.look();
        }
        harvested() {
            this.lastHarvest = this.game.absHours(); this.look();
        }
        /** Makes its model anew when it has grown or its fruit is ripe or gone. */
        look() {
            const stage = this.stage, group = this.entity.group, pits = this.game.pits;
            if (stage === null) {
                return;
            }
            this.scale = stage === "shoot" ? 0 : 0.15 + 0.85 * Math.pow(Math.min(1, this.age / this.info.matureDays), 1.3);
            /* Apples are there from the start; which of them hang is up to the tree. */
            const bears = stage === "plant" && (pits.hanging(this.entity) !== null ? this.mature : this.ripe);
            const now = [stage, this.fruit, Math.round(this.scale * 12), bears].join("|");
            if (now !== this.made) {
                this.made = now;
                if (this.model) {
                    group.remove(this.model);
                }
                this.model = stage === "shoot" ? pits.shoot() : pits.plant(this, bears);
                if (stage === "shoot") {
                    this.model.position.y = this.settings.seedling;
                }
                group.add(this.model);
                if (this.scale > this.settings.solid && !this.collider) {
                    this.collider = pits.trunk(this.entity, this.settings.trunk[this.info.grows]);
                }
            }
            pits.showFruit(this.entity);
        }
    }

    InselAdventure.Abilities.Growth = Growth;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Growth;
    }
})(typeof window !== "undefined" ? window : globalThis);
