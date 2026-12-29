/** Insel Adventure - an ability of its own file: it has a life, and blows take from it. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const f = InselAdventure.fields;

    class Health extends InselAdventure.Ability {
        static fields = { life: f.number(1, 100000) };
        /** What is left of it. @type {number} */
        left = this.settings.life;
        /** A blow; true when it was the last one. @param {number} damage @returns {boolean} */
        hurt(damage) {
            this.left -= damage;
            return this.left <= 0;
        }
    }

    InselAdventure.Abilities.Health = Health;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Health;
    }
})(typeof window !== "undefined" ? window : globalThis);
