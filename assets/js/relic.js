/**
 * Insel Adventure - what there is to find in the old places, and what it can do.
 *
 * One class per find in assets/js/relics/, like any other thing (entity.js); each is there once:
 *
 *   class ClayFigure extends InselAdventure.Relic {
 *     static id = "figure";              // in save games and in the scene file: never to be changed
 *     static place = "cliffCave1";       // where it is, see places in data/world.js
 *     static model = "finds/figure";     // left out: it is drawn with the place, like a mural
 *     static abilities = [new Tells()];
 *   }
 *   InselAdventure.Relics.add(ClayFigure);
 *
 * Where it lies there is marked in the scene file of the place (userData.find, assets/scenes).
 * What several places share a file for has no mark but `at`: [x, z] or [x, height, z] in the frame of
 * the place. Its title and story are under relics.<id> in lang/.
 *
 * Whoever needs warmth does not ask for the heart of the mountain, but for what was found
 * that can do it: places.log.can(Warms).
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Ability) {
        require("./entity.js");
    }
    const { Ability, Entity, About, fields: f } = InselAdventure;

    /**
     * The one who takes it: their bag and tools, and how the game shows it.
     * @typedef {{ S: any, sfx: any, toast: (text: string) => void, bumpChip: (item: string) => void,
     *   equipTool: (tool: string, announce: boolean) => void, showFind: (relic: any) => void }} Finder
     */

    class Relic extends Entity {
        constructor() {
            super(null, { x: 0, z: 0 });
        }
        /** @returns {string} */
        get id() {
            return this.kind;
        }
        /** @returns {string} */
        get title() {
            return InselAdventure.Catalogs.relics[this.kind].title;
        }
        /** Its story, if it tells one. @returns {string | undefined} */
        get text() {
            return InselAdventure.Catalogs.relics[this.kind].text;
        }
        /** Is it only looked at, and remains where it is? */
        get stays() {
            return this.has(Stays);
        }
        /** It was taken, opened or looked at. @param {Finder} finder */
        taken(finder) {
            this.abilities.forEach(function (/** @type {any} */ ability) {
                ability.taken(finder);
            });
        }
    }
    /** Id of the place where it is. */
    Relic.place = "";
    /** File in assets/models, without .glb; false when the place shows it. @type {string | false} */
    Relic.model = false;
    /** Where it is when no scene file says so. @type {number[] | null} */
    Relic.at = null;

    /* ---------- What finds can do ---------- */
    class Trait extends Ability {
        /** Its texts, under relics.<id>. */
        get words() {
            return InselAdventure.Catalogs.relics[this.entity.kind];
        }
        /** @param {Finder} _finder */
        taken(_finder) {}
    }
    /** Tells a piece of the story: counts among the finds and can be read again in the logbook. */
    class Tells extends Trait {
        static texts = ["title", "text"];
        /** @param {Finder} finder @override */
        taken(finder) {
            finder.sfx.fanfare();
            finder.showFind(this.entity);
        }
    }
    /** Is read or looked at and remains where it is; all others are taken along. */
    class Stays extends Trait {}
    /** Supplies somebody left behind: opened once, all of it goes into the bag. */
    class Holds extends Trait {
        static fields = { items: f.items() };
        static texts = ["title"];
        /** @param {Finder} finder @override */
        taken(finder) {
            const /** @type {Record<string, number>} */ items = this.settings.items, inv = finder.S.inv;
            const got = Object.keys(items).map(function (item) {
                inv[item] = (inv[item] || 0) + items[item];
                finder.bumpChip(item);
                return items[item] + " " + InselAdventure.Catalogs.items[item].label;
            });
            finder.sfx.pickup();
            finder.toast(InselAdventure.phrase("findsAndTorch.titleFoundList", { title: this.says("title"), list: got.join(", ") }));
        }
    }
    /** Is a tool, and goes to the belt. */
    class IsTool extends Trait {
        static fields = { tool: f.text() };
        /** @param {Finder} finder @override */
        taken(finder) {
            finder.S.tools[this.settings.tool] = true;
            finder.equipTool(this.settings.tool, false);
        }
    }
    /** Belongs into a gate, which opens when all that belong there were found. */
    class OpensGate extends Trait {
        static fields = { gate: f.text() };   // its name in the scene file (userData.until) and in save games
    }
    /** From now on it warms whoever carries it, like a fire. */
    class Warms extends Trait {}
    /** Takes the place of all torches: burns brighter and never out. */
    class Shines extends Trait {}
    /** Shows in which order the bowls of the fire temple have to be lit. */
    class KnowsFires extends Trait {}

    /* ---------- All of them ---------- */
    const kinds = InselAdventure.kindsOf(Relic, "Relics", {
        id: { what: "a short name of letters, digits and hyphens", take: function (/** @type {any} */ value, /** @type {string} */ where) {
            return About.id.take(typeof value === "string" ? value.replace(/(?!^)-(?=\w)/g, "") : value, where) && value;
        } },
        place: f.text(),
        model: { what: "a file or false", take: function (/** @type {any} */ value, /** @type {string} */ where) {
            return value === false ? value : About.model.take(value, where);
        } },
        at: { what: "[x, z] or [x, height, z]", take: function (/** @type {any} */ value, /** @type {string} */ where) {
            return value === null ? value : f.each(f.metres(-200, 200), value && value.length === 2 ? 2 : 3).take(value, where);
        } }
    });
    const /** @type {Map<string, Relic>} */ made = new Map();
    const Relics = Object.assign(kinds, {
        /** The find itself. @param {string} id @returns {any} */
        one: function (id) {
            const Kind = /** @type {any} */ (kinds.get(id));
            if (Kind && !made.has(id)) {
                made.set(id, new Kind());
            }
            return made.get(id) || null;
        },
        /** All that can do this, in the order they were added; without a Skill every one. @param {typeof Ability} [Skill] @returns {any[]} */
        able: function (Skill) {
            return kinds.all().map(function (/** @type {any} */ Kind) {
                return Relics.one(Kind.id);
            })
                .filter(function (/** @type {Relic} */ relic) {
                    return !Skill || relic.has(Skill);
                });
        }
    });

    InselAdventure.Relic = Relic;
    InselAdventure.Relics = Relics;
    InselAdventure.RelicAbilities = { Tells: Tells, Stays: Stays, Holds: Holds, IsTool: IsTool, OpensGate: OpensGate, Warms: Warms, Shines: Shines, KnowsFires: KnowsFires };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Relic: Relic, Relics: Relics, RelicAbilities: InselAdventure.RelicAbilities };
    }
})(typeof window !== "undefined" ? window : globalThis);
