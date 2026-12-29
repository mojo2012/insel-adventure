/**
 * Insel Adventure - which finds were taken and which gates are open.
 *
 * What there is to find is in assets/js/relics/, one class each (relic.js), the gates
 * and the fall of rock in assets/js/fixtures/ (fixture.js). No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Catalogs) {
        require("./catalogs.js");
    }
    const { Relics, RelicAbilities: { Tells, OpensGate }, Fixtures, FixtureAbilities: { Opened, TakesKeys } } = InselAdventure;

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
        /** Marks a find, or something of a place that is open now (fixture.js); false when it was there before, does not exist or lacks its keys. @param {string} id */
        add(id) {
            const keys = this.keys(id);
            if (this.found[id] || !(Relics.get(id) || Fixtures.ability(id, Opened)) || Fixtures.ability(id, TakesKeys) && keys.found < keys.all) {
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
            this.found = {};
            if (!Array.isArray(list)) {
                return;
            }
            /* What needs keys comes after them. */
            const late = list.filter(function (id) {
                return Fixtures.ability(String(id), TakesKeys);
            });
            list.filter(function (id) {
                return late.indexOf(id) < 0;
            }).concat(late).forEach((id) => {
                this.add(String(id));
            });
        }
    }

    InselAdventure.RelicLog = RelicLog;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { RelicLog: RelicLog };
    }
})(typeof window !== "undefined" ? window : globalThis);
