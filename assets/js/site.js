/**
 * Insel Adventure - the places of the island, and what they can do: caves, villages, wrecks, ruins.
 *
 * One class per kind of place in assets/js/sites/, like any other thing (entity.js):
 *
 *   class Village extends InselAdventure.Site {
 *     static id = "village";       // in the names of places (village, village1) and scene files: never to be changed
 *     static abilities = [new Stands({ seen: [420, 1300], fromSea: true }), new OnMap({ sign: "village", tip: "village", reach: 60 })];
 *   }
 *   InselAdventure.Sites.add(Village);
 *
 * Where such places lie and how many there are is a matter of the island: places in data/world.js.
 * What stands there is in assets/scenes/<id>.glb. What it says on the map is under ui.sights in lang/.
 * How a place shapes the ground and what it keeps free is in abilities/site-ground.js, what moves there in fixture.js.
 *
 * The frame of a place: x to its left, z out of its front, y up from its ground.
 * No DOM and no Three.js in here.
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
     * What data/world.js says about one place, see there; the rest of an entry only helps to find its spot.
     * @typedef {{ kind: string, room?: string, form?: string, spots?: number[][], late?: boolean, onMap?: boolean, sign?: string | null, tip?: string, direction?: number }} Entry
     */

    class Site extends Entity {
        /** @param {string} id @param {{ x: number, z: number, out: number, h: number }} spot out: where it faces, h: height of its ground @param {Entry} entry */
        constructor(id, spot, entry) {
            super(null, { x: spot.x, z: spot.z, rot: spot.out });
            /** Its name: the kind, and from the second one on a number. */
            this.id = id;
            this.h = spot.h;
            /** Its front points to (ux, uz). */
            this.ux = Math.sin(spot.out);
            this.uz = Math.cos(spot.out);
            this.entry = entry;
        }
        /** Did it come to the island after games had been saved on it? See terrain-places.js. */
        get late() {
            return !!this.entry.late;
        }
        /** The file in assets/scenes with what stands there. @returns {string} */
        get scene() {
            const forms = this.get(ManyForms); return forms ? forms.scene : this.id;
        }
        /** From its frame to the island. @param {number} x @param {number} z */
        toWorld(x, z) {
            return { x: this.x + x * this.uz + z * this.ux, z: this.z - x * this.ux + z * this.uz };
        }
        /** @param {number} x @param {number} z */
        toLocal(x, z) {
            const dx = x - this.x, dz = z - this.z;
            return { x: dx * this.uz - dz * this.ux, z: dx * this.ux + dz * this.uz };
        }
    }

    /* ---------- What is there ---------- */
    /** Stands under the open sky. */
    class Stands extends Ability {
        static fields = {
            seen: f.each(f.metres(10, 5000), 2),      // from how far it is drawn: low quality, better
            fromSea: f.optional(f.flag(), false)      // do heights in its file count from the sea, or from its ground?
        };
        /** Height its file counts from. @returns {number} */
        get base() {
            return this.settings.fromSea ? 0 : this.entity.h;
        }
    }
    /** Goes into the mountain: a cave, a mine, a hall. */
    class Hollow extends Ability {
        static fields = { plan: f.optional(f.text()) };   // in data/caves.js; left out: every place of the kind says its own (room)
        /** @returns {string} */
        get plan() {
            return this.entity.entry.room || this.settings.plan;
        }
    }
    /** Is there in a few forms, each a file scenes/<kind>-<form>.glb that many places share. */
    class ManyForms extends Ability {
        static fields = { forms: { what: "{ name: { clear: metres, points: true or left out } }", take: function (/** @type {any} */ value, /** @type {string} */ where) {
            const one = f.group({
                clear: f.metres(0, 50),                       // around it stays free
                points: f.optional(f.flag(), false)           // does it face the nearest temple?
            });
            return Object.freeze(Object.fromEntries(Object.keys(value || {}).map(function (name) {
                return [name, one.take(value[name], where + "." + name)];
            })));
        } } };
        get scene() {
            return this.entity.kind + "-" + this.entity.entry.form;
        }
        get form() {
            return this.settings.forms[this.entity.entry.form];
        }
    }
    /** Has rails (rails in data/caves.js) with a lorry that still runs, see mine-cart.js. */
    class Railway extends Ability {
        static fields = {
            lorry: f.text(),                                              // what rolls there, in fixtures/
            starts: f.metres(-300, 300),                                  // where it stands at first: z in the frame of the place
            from: f.metres(0, 300), end: f.metres(0, 300),                // the ends of the track, on which it does not roll
            shut: f.optional(f.group({ by: f.text(), at: f.metres(-300, 300) }))   // what bars the track until it is open, in fixtures/, and the z where the lorry stops until then
        };
    }
    /** Lakes of lava in a hall; the lakes are in data/caves.js. */
    class LavaHall extends Ability {
        static fields = { wide: f.metres(1, 100), from: f.metres(-300, 0), to: f.metres(-300, 0), low: f.metres(-50, 50), high: f.metres(-50, 50) };   // the hall in the frame of the place: half its width, z, y
        /** Is this point of its frame in the hall? @param {number} x @param {number} y @param {number} z */
        holds(x, y, z) {
            const hall = this.settings;
            return z <= hall.from && z >= hall.to && Math.abs(x) <= hall.wide && y >= hall.low && y <= hall.high;
        }
    }
    /** Hangs in a tree and moves with the wind, see balloon.js. */
    class HangsInTree extends Ability {
        static fields = { glade: f.each(f.metres(-100, 100), 3) };        // below it no tall grass: [x, z, radius] in its frame
        /** The glade on the island. */
        get glade() {
            const own = this.settings.glade, at = this.entity.toWorld(own[0], own[1]);
            return { x: at.x, z: at.z, r: own[2] };
        }
    }

    /* ---------- What it is in the sea ---------- */
    /** Lies so high in the water that no fish swims there. */
    class FillsWater extends Ability {
        static fields = { reach: f.metres(0, 100) };
        /** @param {number} x @param {number} z @returns {boolean} */
        fills(x, z) {
            return Math.hypot(x - this.entity.x, z - this.entity.z) < this.settings.reach;
        }
    }
    /** The sea breaks on it. */
    class BreaksWaves extends Ability {
        static fields = { long: f.metres(1, 200), wide: f.metres(1, 100) };
    }

    /* ---------- What leads there ---------- */
    /** Closed in by walls: old paths come only through its gate. */
    class Walled extends Ability {
        static fields = { half: f.metres(1, 100), back: f.metres(0, 100), front: f.metres(0, 100) };   // half its width, and how far behind and before its middle
        /** Is this within the walls? @param {number} x @param {number} z */
        holds(x, z) {
            const at = this.entity.toLocal(x, z), wall = this.settings;
            return at.z > -wall.back && at.z < wall.front && Math.abs(at.x) < wall.half;
        }
    }
    /** Old paved paths begin at its gate, see old-paths.js. */
    class OldRoads extends Ability {
        static fields = { roads: f.list({
            id: f.text(), ahead: f.metres(0, 100),                // where it begins, before the place
            to: f.oneOf(["trail", "circle", "valley"]),           // the trail nearby, the stone circle, or down from the ridge
            length: f.each(f.metres(0, 1000), 2),                 // metres on the full island, and those that are always there
            half: f.metres(0.3, 5), whole: f.number(0, 1)         // half its width; how much of it is left at its beginning
        }) };
    }

    /* ---------- What the player knows about it ---------- */
    /** Goes on the map once it is found; its words are under ui.sights in lang/. */
    class OnMap extends Ability {
        static fields = {
            sign: f.optional(f.text()), tip: f.optional(f.text()),    // sign: in paper-map.js; tip: in ui.sights.tips; a place may have its own (data/world.js)
            reach: f.metres(1, 500),                                  // this near one has found it
            at: f.optional(f.each(f.metres(-200, 200), 2), [0, 0]),   // the mark in its frame: [x, z]
            level: f.optional(f.flag(), false),                       // only for those who are at the same height, so in there and not above
            seen: f.optional(f.group({ from: f.metres(1, 5000), top: f.metres(0, 100) }))   // seeing it is enough: from how far, and up to which height of it one looks
        };
        /** What data/world.js and the kind say about its mark. @param {Entry} entry @param {any} settings @returns {{ sign: string | null, tip: string }} */
        static look(entry, settings) {
            return { sign: entry.sign === undefined ? settings.sign || null : entry.sign, tip: entry.tip || settings.tip };
        }
        /** The place as the game keeps those that can be discovered. @param {string} name */
        mark(name) {
            const own = this.settings, place = this.entity, at = place.toWorld(own.at[0], own.at[1]);
            const /** @type {any} */ mark = { id: place.id, name: name, x: at.x, z: at.z, y: own.level ? place.h : null, r: own.reach, found: false, late: place.late };
            if (own.seen) {
                mark.seen = own.seen;
            }
            return mark;
        }
    }

    /* ---------- All kinds ---------- */
    const kinds = InselAdventure.kindsOf(Site, "Sites", { id: About.id });
    const Sites = Object.assign(kinds, {
        /**
         * The places of data/world.js with their names: cave, cave1, cave2. Fails when there is no such kind or form.
         * @param {Entry[]} entries @returns {{ id: string, entry: Entry, Kind: any }[]}
         */
        named: function (entries) {
            const /** @type {Record<string, number>} */ many = {};
            return entries.map(function (entry) {
                const Kind = kinds.get(entry.kind), count = many[entry.kind] || 0, forms = kinds.settings(entry.kind, ManyForms), id = entry.kind + (count || "");
                if (!Kind) {
                    throw new Error("places in data/world.js: there is no kind of place \"" + entry.kind + "\". There are: " + kinds.all().map(function (/** @type {any} */ one) {
                        return one.id;
                    }).join(", ") + ".");
                }
                if (forms && !forms.forms[entry.form || ""]) {
                    throw new Error("places in data/world.js: \"" + id + "\" needs a form, one of " + Object.keys(forms.forms).join(", ") + ".");
                }
                many[entry.kind] = count + 1;
                return { id: id, entry: entry, Kind: Kind };
            });
        },
        /** Sign and explanation of those that go on the map: { cave: { sign, tip } }. @param {Entry[]} entries */
        looks: function (entries) {
            const /** @type {Record<string, { sign: string | null, tip: string }>} */ looks = {};
            Sites.named(entries).forEach(function (/** @type {{ id: string, entry: Entry }} */ one) {
                const settings = kinds.settings(one.entry.kind, OnMap);
                if (settings && one.entry.onMap !== false) {
                    looks[one.id] = OnMap.look(one.entry, settings);
                }
            });
            return looks;
        }
    });

    InselAdventure.Site = Site;
    InselAdventure.Sites = Sites;
    InselAdventure.SiteAbilities = { Stands: Stands, Hollow: Hollow, ManyForms: ManyForms, Railway: Railway, LavaHall: LavaHall,
        HangsInTree: HangsInTree, FillsWater: FillsWater, BreaksWaves: BreaksWaves, Walled: Walled, OldRoads: OldRoads, OnMap: OnMap };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Site: Site, Sites: Sites, SiteAbilities: InselAdventure.SiteAbilities };
    }
})(typeof window !== "undefined" ? window : globalThis);
