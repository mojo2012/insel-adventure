/**
 * Insel Adventure - what every thing of the game is made of.
 *
 * Entity is a thing in the world (a bed), Ability something it can do (be slept in).
 * A thing is a class that says what it is called, which model it has and what it can do;
 * the numbers go to its abilities:
 *
 *   class Bed extends InselAdventure.Entity {
 *     static id = "bed";
 *     static model = "bed";
 *     static abilities = [new Solid({ shape: "capsule" }), new SleepingPlace({ reach: 3.4, ... })];
 *   }
 *   InselAdventure.Entities.add(Bed);
 *
 * Rules: 1. Abilities do not know each other. What one does it says with emit(), and who cares
 * listens with on(). 2. Shallow families, Entity -> Bed or one level between; what two things
 * have in common is an ability. 3. The class is there once and holds what is the same for all
 * of a kind; a thing in the world holds only where it stands and what happened to it.
 *
 * Every ability says which fields it takes, of what kind and in what range. Entities.add()
 * checks each thing against that and names thing, field and value when something is wrong.
 * No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* ---------- Fields ---------- */
    /**
     * @typedef {{ what: string, take: (value: any, where: string) => any, optional?: boolean, otherwise?: any }} Field
     * what: how the error calls it; take: gives back the checked value or fails.
     * @typedef {Record<string, Field>} FieldList
     */
    /** @param {string} where @param {string} what @param {any} value @returns {never} */
    function wrong(where, what, value) {
        throw new Error(where + " has to be " + what + ", but is " + (value === undefined ? "missing" : JSON.stringify(value)) + ".");
    }
    /** @param {string} what @param {(value: any) => boolean} fits @returns {Field} */
    function field(what, fits) {
        return { what: what, take: function (value, where) {
            return fits(value) ? value : wrong(where, what, value);
        } };
    }
    /**
     * The values with what was left out filled in. Names every field that is missing, wrong or unknown.
     * @param {FieldList} list @param {any} values @param {string} where
     */
    function checked(list, values, where) {
        const /** @type {Record<string, any>} */ out = {};
        if (!values || typeof values !== "object" || Array.isArray(values)) {
            wrong(where, "a group of fields", values);
        }
        Object.keys(values).forEach(function (name) {
            if (!Object.prototype.hasOwnProperty.call(list, name)) {
                throw new Error(where + " has no field \"" + name + "\". There " + (Object.keys(list).length ? "are: " + Object.keys(list).join(", ") : "are none") + ".");
            }
        });
        Object.keys(list).forEach(function (name) {
            const one = /** @type {Field} */ (list[name]);
            if (values[name] === undefined && one.optional) {
                if (one.otherwise !== undefined) {
                    out[name] = one.otherwise;
                } return;
            }
            out[name] = one.take(values[name], where + "." + name);
        });
        return Object.freeze(out);
    }
    /** Kinds of fields for `static fields` of an ability. */
    const fields = Object.freeze({
    /** @param {number} least @param {number} most */
        number: function (least, most) {
            return field("a number from " + least + " to " + most, function (v) {
                return Number.isFinite(v) && v >= least && v <= most;
            });
        },
        /** @param {number} least @param {number} most */
        metres: function (least, most) {
            return field(least + " to " + most + " metres", function (v) {
                return Number.isFinite(v) && v >= least && v <= most;
            });
        },
        /** Without a fraction. @param {number} least @param {number} most */
        whole: function (least, most) {
            return field("a whole number from " + least + " to " + most, function (v) {
                return Number.isInteger(v) && v >= least && v <= most;
            });
        },
        text: function () {
            return field("a text", function (v) {
                return typeof v === "string" && v !== "";
            });
        },
        flag: function () {
            return field("true or false", function (v) {
                return typeof v === "boolean";
            });
        },
        /** @param {string[]} names */
        oneOf: function (names) {
            return field("one of " + names.join(", "), function (v) {
                return names.indexOf(v) >= 0;
            });
        },
        /** Half width and half depth. @param {number} most @returns {Field} */
        size: function (most) {
            return field("[half width, half depth] in metres", function (v) {
                return Array.isArray(v) && v.length === 2 && v.every(function (n) {
                    return n > 0 && n <= most;
                });
            });
        },
        /** So many of each item; tests/catalogs.test.js follows the names. */
        items: function () {
            return field("items with whole numbers", function (v) {
                return !!v && typeof v === "object" && Object.keys(v).every(function (key) {
                    return Number.isInteger(v[key]) && v[key] >= 0;
                });
            });
        },
        /** One or more names. */
        names: function () {
            return field("a list of names", function (v) {
                return Array.isArray(v) && v.length > 0 && v.every(function (name) {
                    return typeof name === "string" && name !== "";
                });
            });
        },
        /** One or more groups with the same fields. @param {FieldList} list @returns {Field} */
        list: function (list) {
            return { what: "a list of groups of fields", take: function (value, where) {
                if (!Array.isArray(value) || !value.length) {
                    wrong(where, "a list of groups of fields", value);
                }
                return Object.freeze(value.map(function (/** @type {any} */ one, /** @type {number} */ i) {
                    return checked(list, one, where + "[" + i + "]");
                }));
            } };
        },
        /** Exactly so many values of one kind. @param {Field} one @param {number} count @returns {Field} */
        each: function (one, count) {
            return { what: count + " times " + one.what, take: function (value, where) {
                if (!Array.isArray(value) || value.length !== count) {
                    wrong(where, "a list of " + count + " values", value);
                }
                return Object.freeze(value.map(function (/** @type {any} */ v, /** @type {number} */ i) {
                    return one.take(v, where + "[" + i + "]");
                }));
            } };
        },
        /** @param {FieldList} list @returns {Field} */
        group: function (list) {
            return { what: "a group of fields", take: function (value, where) {
                return checked(list, value, where);
            } };
        },
        /** May be left out; then it is `otherwise`. @param {Field} one @param {any} [otherwise] @returns {Field} */
        optional: function (one, otherwise) {
            return Object.assign({}, one, { optional: true, otherwise: otherwise });
        }
    });

    /* ---------- Abilities ---------- */
    /** Something a thing can do. By itself it does nothing; an ability of the game overrides what it needs. */
    class Ability {
    /** @param {any} [settings] its numbers, see `static fields` */
        constructor(settings) {
            /** Its checked numbers, the same object for all of a kind. @type {any} */
            this.settings = settings || {};
            /** The thing in the world it belongs to. @type {any} */
            this.entity = null;
        }
        /** What the thing says about it in the language files, under buildings.<id>. @returns {string[]} */
        static get texts() {
            return [];
        }
        /**
         * An ability with a state of its own to be saved says here what a new one saves, {} or 0;
         * it then has save() and load(). The others leave it undefined. @returns {any}
         */
        static get fresh() {
            return undefined;
        }
        /** The parts of the running game, from the EntityWorld. */
        get game() {
            return this.entity.world.game;
        }
        /** Its texts for the player, from Catalogs; with its numbers when it can be built. */
        get words() {
            return InselAdventure.Catalogs.things[this.entity.kind];
        }
        /** One of its `static texts` with everything in braces filled in. @param {string} key @param {Record<string, any>} [values] @returns {string} */
        says(key, values) {
            return InselAdventure.fillText(this.words[key], values || {});
        }

        /** Its state for the save game: plain data. @returns {any} */
        save() {}
        /** Takes a saved state, before anything else; undefined for a new thing. It may be damaged. @param {any} _saved */
        load(_saved) {}
        /** In multiplayer: the state of the same thing with another player. It may be damaged. @param {any} _saved */
        merge(_saved) {}
        /**
         * How it stands on the ground when that is not simply its height there: { y: height of the
         * model, foot: how far its foot reaches down }. Asked before there is a model. @returns {{ y: number, foot: number } | undefined}
         */
        stands() {
            return undefined;
        }
        /** The model is there, but not in the world yet; also for the preview of a building. */
        shaped() {}
        /** The thing stands in the world now. */
        placed() {}
        /** The thing goes away, also when the game starts over. */
        removed() {}
        /** For every picture while it stands there. @param {number} _dt seconds */
        update(_dt) {}
        /**
         * What the player can choose here with G: [{ icon, title, desc, enabled, run }].
         * @param {"floor"} [_from] asked by the menu of the floor it stands on @returns {any[]}
         */
        actions(_from) {
            return [];
        }
    }
    /** What the ability can be told: { name: field }. @type {FieldList} */
    Ability.fields = {};

    /* ---------- Things ---------- */
    /** What a class of things says about itself, besides its abilities. */
    const ABOUT = {
        id: field("a short name of letters and digits", function (v) {
            return /^[a-z][A-Za-z0-9]*$/.test(v);
        }),
        model: field("the name of a file in assets/models, without .glb", function (v) {
            return /^[a-z][\w-]*(\/[\w-]+)*$/i.test(v);
        }),
        saveAs: field("a name in the save game", function (v) {
            return /^[a-z][A-Za-z0-9]*$/.test(v);
        }),
        shared: fields.flag(),
        loose: fields.flag(),
        foot: fields.group({ reach: fields.metres(0, 5), deeper: fields.metres(0, 3) })
    };

    /** A thing in the world: where it stands, its model and what it can do. */
    class Entity {
    /** @param {any} world EntityWorld @param {{ x: number, z: number, rot?: number, y?: number, saved?: any[] }} at y only on the floor of a base; saved: states of its abilities, see Entities.savers */
        constructor(world, at) {
            const self = this, Kind = /** @type {typeof Entity} */ (this.constructor);
            this.world = world;
            this.x = at.x; this.z = at.z; this.rot = at.rot || 0;
            /** Height of the floor it stands on, or undefined on the ground. */
            this.y = at.y;
            /** Its model. @type {any} */
            this.group = null;
            /** Shape of the model to bump into, or null. @type {any} */
            this.body = null;
            /** One part of its model by name. @type {(name: string) => any} */
            this.part = function () {
                return null;
            };
            /** @type {Record<string, ((detail?: any) => void)[]>} */
            this.listeners = {};
            this.abilities = Kind.abilities.map(function (ability) {
                const own = new (/** @type {typeof Ability} */ (ability.constructor))(ability.settings);
                own.entity = self;
                return own;
            });
            this.savers().forEach(function (ability, i) {
                ability.load((at.saved || [])[i]);
            });
        }
        /** Its abilities with something to save, in the order of the save game. */
        savers() {
            return this.abilities.filter(saves);
        }
        /** Takes the states the same thing has with another player. @param {any[]} saved */
        merge(saved) {
            this.savers().forEach(function (ability, i) {
                ability.merge(saved[i]);
            });
        }
        /** Name of the kind, "bed". */
        get kind() {
            return /** @type {typeof Entity} */ (this.constructor).id;
        }
        /** Its ability of this class, or null. @param {typeof Ability} Kind @returns {any} */
        get(Kind) {
            return this.abilities.find(function (ability) {
                return ability instanceof Kind;
            }) || null;
        }
        /** @param {typeof Ability} Kind */
        has(Kind) {
            return !!this.get(Kind);
        }
        /** Calls `heard` whenever this happens to the thing. @param {string} event @param {(detail?: any) => void} heard */
        on(event, heard) {
            (this.listeners[event] = this.listeners[event] || []).push(heard);
        }
        /** Says that something happened. @param {string} event @param {any} [detail] */
        emit(event, detail) {
            (this.listeners[event] || []).slice().forEach(function (heard) {
                heard(detail);
            });
        }
        /** How it stands when one of its abilities knows better than `foot`, else undefined. */
        stands() {
            return this.abilities.map(function (ability) {
                return ability.stands();
            }).find(Boolean);
        }
        /** Its line in the save game: [x, z, rot, ...states of its abilities, (floor)]. @returns {any[]} */
        entry() {
            const /** @type {any[]} */ entry = [round(this.x, 100), round(this.z, 100), round(this.rot, 1000)];
            this.savers().forEach(function (ability) {
                entry.push(ability.save());
            });
            if (this.y != null) {
                entry.push(round(this.y, 100));
            }
            return entry;
        }
        /** Where a line of the save game puts such a thing, and its states; null for a damaged one. @param {any} entry @returns {{ x: number, z: number, rot?: number, y?: number, saved: any[] } | null} */
        static read(entry) {
            if (!Array.isArray(entry) || !isFinite(entry[0]) || !isFinite(entry[1])) {
                return null;
            }
            const turned = Number.isFinite(entry[2]) ? Math.min(20, Math.max(-20, entry[2])) : 0, floor = 3 + Entities.savers(this).length;
            return { x: entry[0], z: entry[1], rot: turned, y: Number.isFinite(entry[floor]) ? entry[floor] : undefined, saved: entry.slice(3, floor) };
        }
        /** Brings what older saves say about its kind into today's form, in the data itself. @param {any} _data the save game */
        static upgrade(_data) {}
        /** What all its abilities offer the player. @param {"floor"} [from] asked by the menu of the floor it stands on @returns {any[]} */
        actions(from) {
            return this.abilities.reduce(function (/** @type {any[]} */ list, ability) {
                return list.concat(ability.actions(from));
            }, []);
        }
    }
    /** Its name, everywhere: in the save game, the language files (buildings.<id>) and for icons. */
    Entity.id = "";
    /** File in assets/models, without .glb. */
    Entity.model = "";
    /** Does the file hold only parts, from which the abilities put it together? */
    Entity.loose = false;
    /** List in the save game; its id when left out. */
    Entity.saveAs = "";
    /** In multiplayer: is it there for all, or does everyone have their own? */
    Entity.shared = true;
    /** On a slope: how far around it the ground counts, and how much deeper than that its foot goes. */
    Entity.foot = { reach: 0, deeper: 0 };
    /** @type {Ability[]} */
    Entity.abilities = [];

    /** Does it have a state for the save game? @param {Ability} ability */
    function saves(ability) {
        return /** @type {typeof Ability} */ (ability.constructor).fresh !== undefined;
    }

    /* ---------- All kinds ---------- */
    /**
     * The list of all kinds of one family, each checked when it is added.
     * @param {any} Family the class they extend @param {string} name how errors call the list
     * @param {FieldList & { id: Field }} about what a kind says about itself, besides its abilities
     * @param {string} [savedAs] the field of `about` the save game knows a kind by; no two are the same
     */
    function kindsOf(Family, name, about, savedAs) {
        const /** @type {Map<string, typeof Entity>} */ kinds = new Map();
        const list = {
            /** Checks a class of things and takes it into the game. @param {any} Kind */
            add: function (Kind) {
                if (typeof Kind !== "function" || !(Kind.prototype instanceof Family)) {
                    throw new Error(name + ".add wants a class that extends " + Family.name + ".");
                }
                const who = "Thing \"" + (Kind.id || Kind.name) + "\"", seen = /** @type {any[]} */ ([]);
                about.id.take(Kind.id, who + ": id");
                if (kinds.has(Kind.id)) {
                    throw new Error(who + " is there twice.");
                }
                Object.getOwnPropertyNames(Kind).forEach(function (own) {
                    if (["length", "name", "prototype", "abilities"].indexOf(own) < 0 && !(own in about) && typeof Kind[own] !== "function") {
                        throw new Error(who + " has no field \"" + own + "\". There are: " + Object.keys(about).concat("abilities").join(", ") + ".");
                    }
                });
                if ("saveAs" in about) {
                    Kind.saveAs = Kind.saveAs || Kind.id;
                }
                Object.keys(about).forEach(function (own) {
                    Kind[own] = /** @type {Field} */ (about[own]).take(Kind[own], who + ": " + own);
                });
                if (savedAs) {
                    kinds.forEach(function (/** @type {any} */ other) {
                        if (other[savedAs] === Kind[savedAs]) {
                            throw new Error(who + " is saved as " + JSON.stringify(Kind[savedAs]) + ", like \"" + other.id + "\".");
                        }
                    });
                }
                if (!Array.isArray(Kind.abilities)) {
                    wrong(who + ": abilities", "a list", Kind.abilities);
                }
                Kind.abilities.forEach(function (/** @type {Ability} */ ability) {
                    if (!(ability instanceof Ability)) {
                        wrong(who + ": abilities", "a list of abilities, new Solid({ ... })", ability);
                    }
                    const Skill = /** @type {typeof Ability} */ (ability.constructor);
                    if (seen.indexOf(Skill) >= 0) {
                        throw new Error(who + " has the ability " + Skill.name + " twice.");
                    }
                    seen.push(Skill);
                    if (saves(ability) !== (Skill.prototype.save !== Ability.prototype.save)) {
                        throw new Error("Ability " + Skill.name + " needs both, save() and static fresh, or none.");
                    }
                    ability.settings = checked(Skill.fields, ability.settings, who + ": " + Skill.name);
                });
                Object.freeze(Kind.abilities);
                kinds.set(Kind.id, Kind);
                return Kind;
            },
            /** @param {string} id @returns {any} */
            get: function (id) {
                return kinds.get(id) || null;
            },
            /** Every class of things, in the order they were added. @returns {any[]} */
            all: function () {
                return Array.from(kinds.values());
            },
            /** The ability as the class has it, without a thing it belongs to, or null. @param {string | null | undefined} id @param {typeof Ability} Skill @returns {any} */
            ability: function (id, Skill) {
                const Kind = id && kinds.get(id);
                return Kind && Kind.abilities.find(function (a) {
                    return a instanceof Skill;
                }) || null;
            },
            /** What a kind of thing is told about an ability, or null when it has none. @param {string | null | undefined} id @param {typeof Ability} Skill @returns {any} */
            settings: function (id, Skill) {
                const ability = list.ability(id, Skill); return ability ? ability.settings : null;
            },
            /** The abilities of a kind with something to save. Their states follow place and turn: [x, z, rot, state, ..., (floor)]. @param {any} Kind @returns {Ability[]} */
            savers: function (Kind) {
                return Kind.abilities.filter(saves);
            },
            /** Texts under buildings.<id> the abilities of a kind ask for. @param {any} Kind @returns {string[]} */
            texts: function (Kind) {
                return Kind.abilities.reduce(function (/** @type {string[]} */ all, /** @type {Ability} */ a) {
                    return all.concat(/** @type {typeof Ability} */ (a.constructor).texts);
                }, []);
            }
        };
        return list;
    }
    /** The kinds of things that stand in the world by themselves. */
    const Entities = kindsOf(Entity, "Entities", ABOUT, "saveAs");

    /* ---------- What stands in the world ---------- */
    /** @param {number} value @param {number} factor */
    function round(value, factor) {
        return Math.round(value * factor) / factor;
    }

    /** Every thing that stands in the world, whatever its kind. */
    class EntityWorld {
    /**
     * @param {any} game what abilities need of the running game; for the things themselves
     *   shape(entity): gives it its model, show(entity), hide(entity)
     */
        constructor(game) {
            this.game = game;
            /** @type {Entity[]} */
            this.list = [];
            /** Answers of with(), until something is placed or taken away. @type {Map<typeof Ability, Entity[]>} */
            this.able = new Map();
        }
        /** A thing with its model that does not stand in the world, for a preview. @param {string} id @param {any} at @returns {Entity} */
        make(id, at) {
            const Kind = Entities.get(id);
            if (!Kind) {
                throw new Error("There is no thing \"" + id + "\".");
            }
            const made = new Kind(this, at);
            this.game.shape(made);
            made.abilities.forEach(function (/** @type {Ability} */ ability) {
                ability.shaped();
            });
            return made;
        }
        /** Puts a new thing into the world. @param {string} id @param {any} at */
        place(id, at) {
            const made = this.make(id, at);
            this.game.show(made);
            this.list.push(made);
            this.able.clear();
            made.abilities.forEach(function (ability) {
                ability.placed();
            });
            return made;
        }
        /** Takes a thing away; false when it is gone already. @param {any} entity */
        remove(entity) {
            const at = this.list.indexOf(entity);
            if (at < 0) {
                return false;
            }
            this.list.splice(at, 1);
            this.able.clear();
            entity.abilities.forEach(function (/** @type {Ability} */ ability) {
                ability.removed();
            });
            this.game.hide(entity);
            return true;
        }
        /** @param {number} dt seconds */
        update(dt) {
            this.list.forEach(function (e) {
                e.abilities.forEach(function (ability) {
                    ability.update(dt);
                });
            });
        }
        reset() {
            this.list.slice().forEach(this.remove, this);
        }
        /** Does it still stand there? @param {any} entity */
        holds(entity) {
            return this.list.indexOf(entity) >= 0;
        }
        /** Everything there is; a list of its own that may be changed. */
        all() {
            return this.list.slice();
        }
        /** All of a kind. @param {string} id */
        of(id) {
            return this.list.filter(function (e) {
                return e.kind === id;
            });
        }
        /**
         * The nearest thing that can do this and is closer than the ability reaches, or null.
         * @param {typeof Ability} Skill @param {{ x: number, z: number }} from @param {(ability: any) => number} reach metres
         */
        nearest(Skill, from, reach) {
            let /** @type {any} */ best = null, bestD = Infinity;
            this.with(Skill).forEach(function (/** @type {any} */ e) {
                const d = Math.hypot(e.x - from.x, e.z - from.z);
                if (d < bestD && d < reach(e.get(Skill))) {
                    bestD = d; best = e;
                }
            });
            return best;
        }
        /** All that can do this; the list belongs to the world and is not to be changed. @param {typeof Ability} Skill */
        with(Skill) {
            let found = this.able.get(Skill);
            if (!found) {
                this.able.set(Skill, found = this.list.filter(function (e) {
                    return e.has(Skill);
                }));
            }
            return found;
        }

        /** The lists for the save game: { beds: [[x, z, rot] or [x, z, rot, floor]] }, with the states of the abilities after rot. */
        save() {
            const /** @type {Record<string, any[][]>} */ out = {};
            Entities.all().forEach(function (Kind) {
                out[Kind.saveAs] = [];
            });
            this.list.forEach(function (e) {
                /** @type {any[][]} */ (out[/** @type {typeof Entity} */ (e.constructor).saveAs]).push(e.entry());
            });
            return out;
        }
        /** Brings the things of an older save game into today's form. @param {any} data */
        static upgrade(data) {
            Entities.all().forEach(function (Kind) {
                Kind.upgrade(data);
            });
        }
        /** Where an entry of the save game puts its thing, and its states; null for a damaged one. @param {typeof Entity} Kind @param {any} entry */
        static read(Kind, entry) {
            return Kind.read(entry);
        }
    }

    InselAdventure.fields = fields;
    InselAdventure.About = ABOUT;
    InselAdventure.kindsOf = kindsOf;
    InselAdventure.Ability = Ability;
    InselAdventure.Entity = Entity;
    InselAdventure.Entities = Entities;
    InselAdventure.EntityWorld = EntityWorld;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { fields: fields, kindsOf: kindsOf, checked: checked, Ability: Ability, Entity: Entity, Entities: Entities, EntityWorld: EntityWorld };
    }
})(typeof window !== "undefined" ? window : globalThis);
