/**
 * Insel Adventure - what the places of the island keep free around them (site.js). Metres.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Site) {
        require("../site.js");
    }
    const { Ability, fields: f } = InselAdventure;

    /** Nothing stands on the steep rock around its mouth. */
    class BareFace extends Ability {
        static fields = { wide: f.metres(2, 100) };   // to each side
        /** @param {number} x @param {number} z @param {number} margin @returns {boolean} */
        takes(x, z, margin) {
            /* As toLocal(), without an object: asked many thousand times while the game loads. */
            const place = this.entity, dx = x - place.x, dz = z - place.z, ahead = dx * place.ux + dz * place.uz;
            return ahead > -10 - margin && ahead < 2 + margin && Math.abs(dx * place.uz - dz * place.ux) < this.settings.wide;
        }
    }
    /** Wide open ground before the mouth, on which nothing grows. */
    class Yard extends Ability {
        static fields = { from: f.metres(-200, 200), to: f.metres(-200, 200), right: f.metres(-200, 0), left: f.metres(0, 200) };
        /** Metres to it, 0 on it. @param {number} x @param {number} z */
        distance(x, z) {
            const at = this.entity.toLocal(x, z), yard = this.settings;
            return Math.hypot(Math.max(0, yard.from - at.z, at.z - yard.to), Math.max(0, yard.right - at.x, at.x - yard.left));
        }
        /** @param {number} x @param {number} z @param {number} margin @returns {boolean} */
        takes(x, z, margin) {
            const place = this.entity;
            return Math.abs(x - place.x) < 150 && Math.abs(z - place.z) < 150 && this.distance(x, z) < margin + 0.01;
        }
    }
    /** Nothing grows or lies about around its middle; a place with `spots` in data/world.js keeps only those free. */
    class KeepsFree extends Ability {
        static fields = { metres: f.metres(1, 200), ahead: f.optional(f.metres(-50, 50), 0) };   // ahead: how far before the place the middle is
        /** So far no old path crosses it, either. @returns {number} metres */
        get clear() {
            return this.settings.metres;
        }
        /** @param {number} x @param {number} z @param {number} margin @returns {boolean} */
        takes(x, z, margin) {
            const place = this.entity, ahead = this.settings.ahead;
            return Math.hypot(x - place.x - place.ux * ahead, z - place.z - place.uz * ahead) < this.settings.metres + margin;
        }
    }
    /** So much room as its form needs, and a view of its front. */
    class FreeByForm extends KeepsFree {
        /** @type {any} @override */
        static fields = {};
        /** @override */
        get clear() {
            return this.entity.get(InselAdventure.SiteAbilities.ManyForms).form.clear;
        }
        /** @param {number} x @param {number} z @param {number} margin @returns {boolean} @override */
        takes(x, z, margin) {
            const place = this.entity;
            return Math.hypot(x - place.x - place.ux * 5, z - place.z - place.uz * 5) < 3.6 + margin ||
                Math.hypot(x - place.x, z - place.z) < this.clear + margin;
        }
    }
    /** Keeps the water before it free of rocks. */
    class OpenSea extends Ability {
        static fields = { metres: f.metres(1, 200), ahead: f.optional(f.metres(-100, 100), 0) };
        /** Is a rock of this radius far enough away? @param {number} x @param {number} z @param {number} r @returns {boolean} */
        allows(x, z, r) {
            const place = this.entity, ahead = this.settings.ahead;
            return Math.hypot(x - place.x - place.ux * ahead, z - place.z - place.uz * ahead) > this.settings.metres + r;
        }
    }

    Object.assign(InselAdventure.SiteAbilities, { BareFace: BareFace, Yard: Yard, KeepsFree: KeepsFree, FreeByForm: FreeByForm, OpenSea: OpenSea });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.SiteAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
