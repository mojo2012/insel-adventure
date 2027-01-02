/**
 * Insel Adventure - abilities of their own file: a hollow dug into the ground, and the ground
 * water that gathers in it. They hold depth and water; how it looks is made by the game
 * (pits.hollow and pits.pool in pit-work.js). Numbers of digging are in data/digging.js.
 *
 * Neither knows the other: the water asks with "measure" how deep it lies and listens to
 * "deepened" and "filled"; the hollow listens to "planted". "later" tells that time has passed.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const Ability = InselAdventure.Ability, f = InselAdventure.fields, FAR = 10;   // metres, the most anything of a pit may reach

    /**
     * Dug with the shovel, in stages. It is open, covered with earth once something is planted, or
     * filled in again: then only a brown patch of loose earth is left, for good, until one digs there.
     */
    class Hollow extends Ability {
        static fields = {
            reach: f.metres(0.5, FAR),   // to open its menu
            /* So far other things stay away from the open or planted hollow, besides their own size. */
            building: f.metres(0, FAR), base: f.metres(0, FAR),
            grass: f.metres(0, 5),      // no grass around it, not even on the patch
            deepest: f.whole(1, 9),     // stages
            fill: f.group({ stamina: f.number(0, 50), perStage: f.number(0, 20) }),   // for filling in, and more per stage
            trace: f.number(1, 600),    // seconds until one that vanished is forgotten
            strokes: f.whole(1, 9)      // of the shovel until a new one is open
        };
        static get fresh() {
            return {};
        }
        depth = 1;
        /** Side the soil was thrown to, an angle. @type {number | null} */
        side = null;
        /** A patch of loose earth? */
        filled = false;
        /** No trace is left of it, grass grows again. It stays for a moment, so that other players hear of it. */
        level = false;
        gone = 0;
        /** Something is planted in it. */
        covered = false;
        /** Its model. @type {any} */
        model = null;
        /** While it is being dug: seconds so far, and seconds between the strokes or the share of the depth it had before. @type {{ time: number, every: number, from: number, stroke: number } | null} */
        digging = null;
        made = "";
        get open() {
            return !this.filled && !this.covered;
        }
        save() {
            return { depth: this.depth, side: this.side, filled: this.filled, level: this.level };
        }
        /** @param {any} saved */
        load(saved) {
            if (!saved || typeof saved !== "object") {
                return;
            }
            if (Number.isFinite(saved.depth)) {
                this.depth = Math.floor(Math.min(this.settings.deepest, Math.max(1, saved.depth)));
            }
            if (Number.isFinite(saved.side)) {
                this.side = saved.side;
            }
            this.level = saved.level === true;
            this.filled = this.level || saved.filled === true;
        }
        /** Another player filled it in. @param {any} saved */
        merge(saved) {
            if (saved && saved.level && !this.covered) {
                this.vanish();
            }
        }
        shaped() {
            const self = this;
            this.entity.on("planted", function () {
                self.covered = true; self.look();
            });
            this.entity.on("measure", function (/** @type {any} */ asked) {
                Object.assign(asked, { open: self.open, scale: self.game.pits.depthScale(self), salty: self.depth > 1 && self.game.pits.reachesSea(self) });
            });
        }
        placed() {
            this.look();
        }
        removed() {
            if (this.model) {
                this.game.pits.dropModel(this.model);
            }
            this.model = null;
            this.game.pits.forget(this.entity);
        }
        /** A new hollow opens stroke by stroke, also when whoever digs breaks off. @param {number} every seconds */
        rise(every) {
            this.digging = { time: 0, every: every, from: 0, stroke: 0 }; this.update(0);
        }
        /** @param {number} dt */
        update(dt) {
            const work = this.digging;
            if (this.level) {
                this.gone += dt;
                if (this.gone > this.settings.trace) {
                    this.entity.world.remove(this.entity);
                }
                return;
            }
            if (!work) {
                return;
            }
            work.time += dt;
            const moves = this.model.userData.digging, done = work.every ? moves.at(work.time, work.every) : moves.sink(work.from, work.time);
            if (work.every && work.stroke < this.settings.strokes && work.time >= work.stroke * work.every) {
                work.stroke++; this.game.pits.thrown(this);
            }
            if (done) {
                this.digging = null;
            }
            this.game.pits.updatePitCutouts(true);
        }
        /** How much lower one stands in it, or higher on its heap; dx, dz from its middle. @param {number} dx @param {number} dz */
        heightAt(dx, dz) {
            return this.model && dx * dx + dz * dz < 6 ? this.model.userData.heightAt(dx, dz) : 0;
        }
        deepen() {
            const before = this.game.pits.depthScale(this);
            this.depth = Math.min(this.settings.deepest, this.depth + 1);
            this.look();
            this.digging = { time: 0, every: 0, from: before / this.game.pits.depthScale(this), stroke: 0 };
            this.update(0);
            this.entity.emit("deepened");
        }
        fillIn() {
            if (!this.open) {
                return false;
            }
            this.filled = true;
            this.look();
            this.entity.emit("filled");
            return true;
        }
        /** It is gone without a trace: a trench took it in, or earth was heaped on it. */
        vanish() {
            if (this.level || this.covered) {
                return;
            }
            this.level = this.filled = true;
            this.look();
            this.game.pits.forget(this.entity);
            this.entity.emit("filled");
        }
        /** Can it be filled in? reason: "planted", "shovel" or "stamina" when not. @param {{ shovel: boolean, stamina: number }} who */
        filling(who) {
            const cost = this.settings.fill.stamina + this.settings.fill.perStage * this.depth;
            const reason = !this.open ? "planted" : !who.shovel ? "shovel" : !(who.stamina >= cost) ? "stamina" : null;
            return { enabled: !reason, reason: reason, stamina: cost };
        }
        /** Makes its model anew when it became something else. */
        look() {
            const now = (this.level ? "level" : this.open ? "open" : this.filled ? "patch" : "covered") + this.depth, pits = this.game.pits;
            if (now === this.made) {
                return;
            }
            this.made = now;
            this.digging = null;
            if (this.model) {
                this.entity.group.remove(this.model); pits.dropModel(this.model);
            }
            this.model = null;
            if (!this.level) {
                this.entity.group.add(this.model = pits.hollow(this));
            }
            pits.updatePitCutouts(true);
        }
        /** The patch of loose earth so near to a spot, or null. @param {any} world @param {number} x @param {number} z @param {number} radius */
        static patchNear(world, x, z, radius) {
            return world.with(Hollow).find(function (/** @type {any} */ e) {
                return e.get(Hollow).filled && Math.hypot(e.x - x, e.z - z) < radius;
            }) || null;
        }
    }

    /** Ground water in a hollow: a few sips that slowly come back. Weaker than a well. */
    class Seep extends InselAdventure.Abilities.WaterSource {
    /** */
        static fields = Object.assign({}, InselAdventure.Abilities.WaterSource.fields, {
            holds: f.whole(1, 50),          // sips
            sipHours: f.number(0.1, 100),   // until one has seeped in
            first: f.number(0, 50)          // sips when water is struck
        });
        /** */
        static texts = ["drunk", "nearlyEmpty"];
        /** */
        static get fresh() {
            return null;
        }
        /** Sips at the hour `at`; null: no water. @type {number | null} */
        water = null;
        at = 0;
        /** @type {any} */
        pool = null;
        made = "";
        /** */
        get endless() {
            return false;
        }
        /** */
        sips() {
            if (this.water === null) {
                return null;
            }
            const now = this.game.absHours();
            if (this.at && now > this.at) {
                this.water = Math.min(this.settings.holds, this.water + (now - this.at) / this.settings.sipHours);
            }
            this.at = now;
            return this.water;
        }
        /** @param {number} sips */
        take(sips) {
            const there = this.sips();
            if (there === null) {
                return;
            }
            this.water = there - sips;
            this.look(true);
        }
        /** Water is struck. */
        strike() {
            this.water = this.settings.first; this.at = this.game.absHours(); this.look(true);
        }
        save() {
            const there = this.sips(); return there === null ? null : [there, this.at];
        }
        /** @param {any} saved */
        load(saved) {
            if (!Array.isArray(saved) || !Number.isFinite(saved[0])) {
                return;
            }
            this.water = Math.min(this.settings.holds, Math.max(0, saved[0]));
            this.at = Number.isFinite(saved[1]) ? Math.max(0, saved[1]) : 0;
        }
        shaped() {
            const self = this;
            this.entity.on("later", function () {
                self.look(false);
            });
            this.entity.on("deepened", function () {
                self.look(true);
            });
            this.entity.on("filled", function () {
                self.water = null; self.at = 0; self.look(true);
            });
            this.entity.on("planted", function () {
                self.look(false);
            });
        }
        placed() {
            this.look(true);
        }
        removed() {
            this.clear();
        }
        clear() {
            if (this.pool) {
                this.entity.group.remove(this.pool); this.pool.geometry.dispose(); this.pool.material.dispose();
            }
            this.pool = null;
        }
        /** Shows its water; at the level of the sea salt water stands at the bottom, which is not to be drunk. @param {boolean} anew also when it hardly changed */
        look(anew) {
            const asked = { open: true, scale: 1, salty: false }, there = this.sips();
            this.entity.emit("measure", asked);
            const level = !asked.open ? null : there !== null ? there / this.settings.holds : asked.salty ? 0.2 : null;
            const now = level === null ? "" : (there !== null ? "fresh" : "salt") + Math.round(level * 6);
            if (!anew && now === this.made) {
                return;
            }
            this.made = now;
            this.clear();
            if (level !== null) {
                this.entity.group.add(this.pool = this.game.pits.pool(level, asked.scale));
            }
        }
    }

    Object.assign(InselAdventure.Abilities, { Hollow: Hollow, Seep: Seep });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Hollow: Hollow, Seep: Seep };
    }
})(typeof window !== "undefined" ? window : globalThis);
