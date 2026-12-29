/**
 * Insel Adventure - how places shape the ground they stand on, and what they keep free (site.js).
 *
 * u points out of the front of a place, v across. Metres; they do not scale with the island.
 * What shapes the ground works in the order in which a class lists its abilities, each on what the one before left.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Site) {
        require("../site.js");
    }
    const { Ability, fields: f } = InselAdventure;

    /** 0 at a, 1 at b, smooth between. @param {number} a @param {number} b @param {number} x @returns {number} */
    function smooth(a, b, x) {
        return InselAdventure.MathUtils.smooth(a, b, x);
    }
    /** @param {number} a @param {number} b @param {number} t @returns {number} */
    function mix(a, b, t) {
        return InselAdventure.MathUtils.lerp(a, b, t);
    }
    /** From where to where something fades: [0 there, 1 there]. */
    const EDGE = f.each(f.metres(-200, 200), 2);

    /* ---------- The ground ---------- */
    /** Works on the ground around a place. */
    class ShapesGround extends Ability {
        /** Further off, to each side of the island's axes, it changes nothing. @returns {number} metres */
        get range() {
            return 110;
        }
        /** The height of the ground at a point that was h high. @param {number} _x @param {number} _z @param {number} h @param {any} _land TerrainPlaces @returns {number} */
        shape(_x, _z, h, _land) {
            return h;
        }
    }
    /** Level around its middle. */
    class LevelGround extends ShapesGround {
        static fields = { flat: f.metres(1, 100), fade: f.metres(1, 110) };   // so far it is level, so far one sees that
        /** @param {number} x @param {number} z @param {number} h @override */
        shape(x, z, h) {
            const place = this.entity;
            return mix(h, place.h, smooth(this.settings.fade, this.settings.flat, Math.hypot(x - place.x, z - place.z)));
        }
    }
    /** A knoll of rock over the mouth of a cave, with a steep face. */
    class RockFace extends ShapesGround {
        static fields = { crown: f.metres(1, 50), deep: f.metres(5, 200), wide: f.metres(2, 80), side: f.metres(1, 60) };   // crown: height over the sill, deep: into the mountain, wide: half its width, side: how it runs out there
        /** @override */
        get range() {
            return Math.max(110, this.settings.deep + 42);
        }
        /** @param {number} x @param {number} z @param {number} h @param {any} land @override */
        shape(x, z, h, land) {
            const place = this.entity, rock = this.settings, at = place.toLocal(x, z), v = Math.abs(at.x);
            const crown = place.h + rock.crown + 2 * land.model.noise.value(x * 0.05 + 7, z * 0.05 + 2);
            return mix(h, Math.max(h, crown), smooth(rock.wide + rock.side, rock.wide, v) * smooth(-0.5, -7.5, at.z) * smooth(-rock.deep - 41, -rock.deep, at.z));
        }
        /** The new face of a late place is too steep for what already stood there. @param {number} x @param {number} z @param {number} margin @returns {boolean} */
        takes(x, z, margin) {
            const at = this.entity.toLocal(x, z);
            return this.entity.late && at.z > -10 - margin && at.z < 2 + margin && Math.abs(at.x) < this.settings.wide + 20;
        }
    }
    /** Wide level ground before the mouth, falling gently away; nothing grows there. */
    class Yard extends ShapesGround {
        static fields = { from: f.metres(-200, 200), to: f.metres(-200, 200), right: f.metres(-200, 0), left: f.metres(0, 200), fall: f.number(0, 0.2) };   // fall: metres down per metre
        /** Metres to it, 0 on it. @param {number} x @param {number} z */
        distance(x, z) {
            const at = this.entity.toLocal(x, z), yard = this.settings;
            return Math.hypot(Math.max(0, yard.from - at.z, at.z - yard.to), Math.max(0, yard.right - at.x, at.x - yard.left));
        }
        /** @param {number} x @param {number} z @param {number} h @param {any} land @override */
        shape(x, z, h, land) {
            const place = this.entity, level = place.h - Math.max(0, place.toLocal(x, z).z - 6) * this.settings.fall;
            return mix(h, level + 0.10 * land.model.noise.value(x * 0.09, z * 0.09), smooth(17, 0, this.distance(x, z)));
        }
        /** @param {number} x @param {number} z @param {number} margin @returns {boolean} */
        takes(x, z, margin) {
            const place = this.entity;
            return Math.abs(x - place.x) < 150 && Math.abs(z - place.z) < 150 && this.distance(x, z) < margin + 0.01;
        }
    }
    /** A level step before the door. */
    class Doorstep extends ShapesGround {
        static fields = { side: EDGE, inner: EDGE, outer: EDGE };   // to both sides, into the mountain, away from it
        /** @param {number} x @param {number} z @param {number} h @override */
        shape(x, z, h) {
            const place = this.entity, step = this.settings, at = place.toLocal(x, z);
            return mix(h, place.h, smooth(step.side[0], step.side[1], Math.abs(at.x)) * smooth(step.inner[0], step.inner[1], at.z) * smooth(step.outer[0], step.outer[1], at.z));
        }
    }
    /** A low, even shore that rises slowly from the sea. */
    class LowShore extends ShapesGround {
        /** @override */
        get range() {
            return 260;
        }
        /** @param {number} x @param {number} z @param {number} h @param {any} land @override */
        shape(x, z, h, land) {
            const frame = this.frame || (this.frame = land.shore(this.entity.entry.direction)), theta = Math.atan2(z, x), noise = land.model.noise;
            const a = land.along(frame, theta), s = land.model.coastRadius(theta) - Math.hypot(x, z);   // along the coast, and metres from the sea
            if (Math.abs(a) >= 125 || s <= -10 || s >= 170) {
                return h;
            }
            return mix(h, 0.3 + 2.0 * smooth(4, 30, s) + Math.max(0, s - 60) * 0.03 + 0.25 * noise.value(x * 0.05, z * 0.05), smooth(120, 62, Math.abs(a)) * smooth(-4, 6, s) * smooth(165, 80, s));
        }
    }

    /* ---------- What stays free ---------- */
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

    Object.assign(InselAdventure.SiteAbilities, { ShapesGround: ShapesGround, LevelGround: LevelGround, RockFace: RockFace, Yard: Yard, Doorstep: Doorstep, LowShore: LowShore,
        KeepsFree: KeepsFree, FreeByForm: FreeByForm, OpenSea: OpenSea });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.SiteAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
