/**
 * Insel Adventure - which finds were taken and which gates are open.
 *
 * What there is to find is in assets/js/relics/, one class each (relic.js). Three sun
 * discs open the inner chamber of the temple. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }
    const { Relics, RelicAbilities: { Tells, OpensGate } } = InselAdventure;

    /* The opened gate of the temple is kept along with the finds. */
    const GATE = "sungate";
    /* So is the fall of rock in the great mine, once it is cleared away. */
    const FALL = "minefall";
    /* And the gate of fire in the volcano, once all three bowls burned. */
    const FIRE = "firegate";

    class RelicLog {
        constructor() {
            /** Ids of what was found, in the order it happened. @type {Record<string, boolean>} */
            this.found = {};
        }
        /** @param {string} id */
        has(id) {
            return !!this.found[id];
        }
        /** Was something found that can do this? @param {any} Skill */
        can(Skill) {
            return Relics.able(Skill).some((/** @type {any} */ relic) => this.has(relic.id));
        }
        /** Marks a find; false when it was found before or does not exist. @param {string} id */
        add(id) {
            const keys = this.keys(GATE);
            if (this.found[id] || !(Relics.get(id) || id === FALL || id === FIRE || id === GATE && keys.found >= keys.all)) {
                return false;
            }
            return (this.found[id] = true);
        }
        /** How many pieces of the story were found. */
        count() {
            return Relics.able(Tells).filter((/** @type {any} */ relic) => this.has(relic.id)).length;
        }
        total() {
            return Relics.able(Tells).length;
        }
        /** What belongs into a gate: how many there are, and how many were found. @param {string} gate */
        keys(gate) {
            const keys = Relics.able(OpensGate).filter(function (/** @type {any} */ relic) {
                return relic.get(OpensGate).settings.gate === gate;
            });
            return { all: keys.length, found: keys.filter((/** @type {any} */ relic) => this.has(relic.id)).length };
        }
        serialize() {
            return Object.keys(this.found);
        }
        restore(list) {
            const self = this;
            this.found = {};
            if (!Array.isArray(list)) {
                return;
            }
            list.forEach(function (id) {
                if (id !== GATE) {
                    self.add(String(id));
                }
            });
            if (list.indexOf(GATE) >= 0) {
                this.add(GATE);
            }
        }
    }
    RelicLog.GATE = GATE;
    RelicLog.FALL = FALL;
    RelicLog.FIRE = FIRE;

    InselAdventure.RelicLog = RelicLog;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { RelicLog: RelicLog };
    }
})(typeof window !== "undefined" ? window : globalThis);
