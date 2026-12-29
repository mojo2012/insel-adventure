/**
 * Insel Adventure - the animals and what they can do.
 *
 * An animal is a thing like any other (entity.js), one class per kind in assets/js/animals/:
 *
 *   class Boar extends InselAdventure.Animal {
 *     static id = "boar";
 *     static model = "animals/boar";
 *     static abilities = [
 *       new Herd({ count: [1, 4] }),                     // how many together
 *       new LivesOnLand({ places: [{ chance: 0.26, height: [3, 75], forest: 0.3 }] }),
 *       new Roams({ walk: 0.9, run: 6.4, ... }),         // what it does all day
 *       new Walks({ walk: 0.85, run: 2.2, ... }),        // how its legs move
 *       new Health({ life: 120 }), new Meat({ pieces: 3 })
 *     ];
 *   }
 *   InselAdventure.Animals.add(Boar);
 *
 * That is all: wildlife.js brings the herds to where they can live and lets them act. Its name
 * and what the game says about it are under animals.<id> in lang/.
 *
 * Abilities do not know each other. One decides (Roams, Swims, Circles) and writes to the animal
 * what it does: x, y, z, heading, speed, state. Others read that and move the bones (Walks,
 * Undulates), call or beat the hooves. Small animals that come in swarms (fish, butterflies)
 * are plain entries of a list, see abilities/swarms.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Ability) {
        require("./entity.js");
    }
    if (typeof require === "function" && !(InselAdventure.Abilities && InselAdventure.Abilities.Health)) {
        require("./abilities/health.js");
    }
    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.animals)) {
        require("./data/animals.js");
    }
    const { Ability, Entity, About, fields: f } = InselAdventure;

    /**
     * @typedef {{ key: string, kind: string, home: { x: number, z: number }, anchor: { x: number, z: number }, list: any[], random: () => number,
     *   game: any, suits: (x: number, z: number) => boolean, [more: string]: any }} HerdGroup
     * One herd on the island. key: its name in the save game; home: where it was put; anchor: around
     * what its animals stay, the same or moving slowly; suits: could it live there, too?
     * @typedef {{ i: number, n: number, random: () => number }} Birth its number in the herd, of how many
     */

    /** From to, both possible. @param {any} one @returns {any} */
    function range(one) {
        return f.each(one, 2);
    }
    /** @param {number} value @param {number[]} ends */
    function inside(value, ends) {
        return value > /** @type {number} */ (ends[0]) && value < /** @type {number} */ (ends[1]);
    }
    /** @param {number[]} ends @param {number} roll 0..1 */
    function between(ends, roll) {
        return /** @type {number} */ (ends[0]) + roll * (/** @type {number} */ (ends[1]) - /** @type {number} */ (ends[0]));
    }
    /** A whole number of a range. @param {number[]} ends @param {number} roll 0..1 */
    function countOf(ends, roll) {
        return /** @type {number} */ (ends[0]) + Math.floor(roll * (/** @type {number} */ (ends[1]) - /** @type {number} */ (ends[0]) + 1));
    }

    /** One animal of a herd. */
    class Animal extends Entity {
    /** @param {any} world { game } what the island offers, see wildlife.js @param {{ x: number, z: number, herd?: HerdGroup }} at */
        constructor(world, at) {
            super(world, at);
            /** Its herd. @type {any} */
            this.herd = at.herd || null;
            /** What it does: "graze", "rest", "walk", "alert", "flee", "drink" and others. */
            this.state = "graze";
            /** Where it goes, radians, and how fast. @type {number} */
            this.heading = 0;
            this.speed = 0;
            /** Speeds that are slow and fast for it. */
            this.pace = { walk: 1, run: 1 };
            /** How its body is turned, a little behind the heading, and tilted. @type {number} */
            this.facing = 0;
            this.pitch = 0;
            this.bank = 0;
            /** Metres to the player. */
            this.away = Infinity;
            this.dead = false;
            /** No place was free for it. */
            this.homeless = false;
            /** What makes it a little different from the others. */
            this.seed = 0;
            this.size = 1;
            this.male = false;
            /** Name of its coat, or null for the only one. @type {string | null} */
            this.coat = null;
            /** Its body and bones, from AnimalModels. @type {any} */
            this.model = null;
        }
        /** Around what it stays. */
        get home() {
            return this.herd.anchor;
        }
        /** Somebody at this place frightens it. @param {{ x: number, z: number }} from */
        frighten(from) {
            this.emit("frightened", from);
        }
    }
    /** So high is its middle, for whoever aims at it; metres for one of size 1. */
    Animal.middle = 0.75;
    /** Metres from which it is drawn. */
    Animal.seen = 140;

    /* ---------- What animals can do ---------- */
    /** Anything an animal can do. */
    class Nature extends Ability {
    /** Its texts for the player, under animals.<id>. */
        get words() {
            return InselAdventure.Catalogs.animals[this.entity.kind];
        }
        /** A herd of its kind comes to the island; asked of the class. False when it cannot live there. @param {HerdGroup} _herd @returns {boolean} */
        founds(_herd) {
            return true;
        }
        /** The animal comes into the world, without a body yet. @param {Birth} _birth */
        born(_birth) {}
        /** Once for its whole herd, before they act. @param {HerdGroup} _herd @param {number} _dt */
        together(_herd, _dt) {}
        /** For every picture. @param {number} _dt seconds @param {number} _t */
        act(_dt, _t) {}
        /** Moves its bones; only when somebody can see it, less often far away. @param {number} _dt seconds since the last time @param {number} _t */
        pose(_dt, _t) {}
    }

    /** How many live together, and how large each one is. */
    class Herd extends Nature {
        static fields = {
            count: range(f.whole(1, 40)),
            male: f.optional(f.number(0, 1), 1),     // chance that the first is a male; the others are none
            sizes: f.optional(range(f.number(0.2, 3)), [0.92, 1.08]),
            bigger: f.optional(f.group({ male: f.number(0.2, 3), female: f.number(0.2, 3) })),   // times the size
            young: f.optional(f.number(0.2, 1), 0.68)   // times the size, from the fourth on
        };
        /** @param {() => number} random */
        many(random) {
            return countOf(this.settings.count, random());
        }
        /** @param {Birth} birth @override */
        born(birth) {
            const set = this.settings, animal = this.entity;
            animal.male = birth.i === 0 && (set.male === 1 || birth.random() < set.male);
            animal.size = this.sizeOf(birth, animal.male);
        }
        /** @param {Birth} birth @param {boolean} male @returns {number} */
        sizeOf(birth, male) {
            const set = this.settings;
            return (set.bigger ? male ? set.bigger.male : set.bigger.female : 1) * between(set.sizes, birth.random()) * (birth.i > 2 ? set.young : 1);
        }
    }
    /** A family: a leader, its mares and, in a larger one, a foal. */
    class Family extends Herd {
    /** @override */
        static fields = Object.assign({}, Herd.fields, { leader: f.number(0.2, 3), foal: f.number(0.2, 1) });
        /** @param {Birth} birth @param {boolean} _male @override */
        sizeOf(birth, _male) {
            return birth.i === 0 ? this.settings.leader : birth.i === birth.n - 1 && birth.n > 3 ? this.settings.foal : between(this.settings.sizes, birth.random());
        }
    }
    /** Comes in several colours, _COLOR_<name> in its file. */
    class Coats extends Nature {
        static fields = { coats: f.list({ name: f.text(), share: f.number(0, 1) }) };
        /** @param {Birth} birth @override */
        born(birth) {
            let roll = birth.random();
            this.entity.coat = (this.settings.coats.find(function (/** @type {any} */ coat) {
                roll -= coat.share; return roll < 0;
            }) || this.settings.coats[0]).name;
        }
    }

    /* ----- Where it lives ----- */
    /** The kinds of one such ability share the squares of data/animals.js; one herd at most lives in each. */
    class LivesOnLand extends Nature {
    /* Metres above the sea; shore: at most so far from it; forest: at least so dense, 0 to 1. The chances of all that fit add up. */
        static fields = {
            places: f.list({ chance: f.number(0, 1), height: range(f.number(-5, 2000)), shore: f.optional(f.metres(1, 5000)), forest: f.optional(f.number(0, 1)) })
        };
        /** Its chances at this spot, one after the other. @param {any} spot @returns {number[]} */
        chances(spot) {
            return this.settings.places.filter(function (/** @type {any} */ p) {
                return inside(spot.height, p.height) && !(p.shore && spot.shore >= p.shore) && !(p.forest && !(spot.forest > p.forest));
            })
                .map(function (/** @type {any} */ p) {
                    return p.chance;
                });
        }
        /** Which kind lives at a spot, or null; roll 0..1 decides among those that fit. @param {any} spot @param {number} roll @returns {string | null} */
        static at(spot, roll) {
            const rule = InselAdventure.GameData.animals.onLand;
            if (spot.height < rule.height || spot.slope > rule.slope || spot.water) {
                return null;
            }
            const found = Animals.able(LivesOnLand).find(function (/** @type {any} */ one) {
                return one.ability.chances(spot).some(function (/** @type {number} */ chance) {
                    roll -= chance; return roll < 0;
                });
            });
            return found ? found.kind : null;
        }
    }
    class LivesInSea extends Nature {
    /* Of the kinds for which it is deep enough, the first whose upTo is above a roll of 0 to 1. */
        static fields = { upTo: f.number(0, 1), depth: f.optional(f.metres(0, 200), 0) };
        /** @param {number} depth metres @param {number} roll 0..1 @returns {string | null} */
        static at(depth, roll) {
            const found = Animals.able(LivesInSea).find(function (/** @type {any} */ one) {
                return roll < one.ability.settings.upTo && depth > one.ability.settings.depth;
            });
            return found ? found.kind : null;
        }
    }
    /** Has places of its own, besides those of the others. */
    class HasOwnPlace extends Nature {
        static fields = {
            mark: f.text(),            // first letter of its herds in the save game, for no other kind
            seed: f.whole(1, 1000),    // makes its herds different from others of the same square
            first: f.optional(f.flag()),   // comes before the others, even when there are enough animals
            chance: f.number(0, 1)
        };
        /**
         * Its place in a square, or null.
         * @param {{ x: number, z: number, spot: any, random: () => number, any: () => { x: number, z: number }, near: (x: number, z: number) => boolean, look: (x: number, z: number) => any }} _square
         *   x, z, spot: a place in it and how it is there; any: another one; near: is it near the player; look: how is it there
         * @returns {{ x: number, z: number } | null}
         */
        place(_square) {
            return null;
        }
        /** Could it live at such a spot? @param {any} _spot @returns {boolean} */
        suits(_spot) {
            return true;
        }
    }
    /** Over the trees. */
    class LivesOverWoods extends HasOwnPlace {
    /** @override */
        static fields = Object.assign({}, HasOwnPlace.fields, { height: range(f.number(-5, 2000)), forest: f.number(0, 1) });
        /** @param {any} spot @override */
        suits(spot) {
            return spot.forest > this.settings.forest && inside(spot.height, this.settings.height);
        }
        /** @param {any} square @override */
        place(square) {
            return this.suits(square.spot) && square.random() < this.settings.chance && square.near(square.x, square.z) ? { x: square.x, z: square.z } : null;
        }
    }
    /** On open meadows by a river. */
    class LivesOnMeadows extends HasOwnPlace {
    /** @override */
        static fields = Object.assign({}, HasOwnPlace.fields, {
            near: f.metres(1, 1000),   // so far from a river it is worth looking for a meadow
            height: range(f.number(-5, 2000)), slope: f.number(0, 3), forest: f.number(0, 1), shore: f.metres(0, 5000),
            river: range(f.metres(0, 1000)), moist: f.number(-1, 1)
        });
        /** Open grass, gentle, away from the beach, a river within walking distance. @param {any} spot @override */
        suits(spot) {
            const m = this.settings;
            return !spot.water && inside(spot.height, m.height) && spot.slope < m.slope && spot.forest < m.forest && spot.shore > m.shore &&
        spot.river != null && inside(spot.river, m.river) && (spot.moisture == null || spot.moisture > m.moist);
        }
        /** Several tries: the meadow is rarely where the point of the square falls. @param {any} square @override */
        place(square) {
            if (square.spot.river == null || square.spot.river >= this.settings.near || square.random() >= this.settings.chance) {
                return null;
            }
            for (let i = 0; i < 8; i++) {
                const at = i ? square.any() : { x: square.x, z: square.z };
                if (square.near(at.x, at.z) && this.suits(i ? square.look(at.x, at.z) : square.spot)) {
                    return at;
                }
            }
            return null;
        }
    }

    /* ----- What one hears and notices ----- */
    /** A sound out of notes. at: seconds after the first; hz: pitch, to: where it glides; loud: 0 to 1. */
    const NOTES = f.list({ at: f.optional(f.number(0, 5), 0), shape: f.oneOf(["noise", "sine", "triangle", "sawtooth"]), hz: f.number(20, 12000), to: f.optional(f.number(20, 12000)), seconds: f.number(0.01, 3), loud: f.number(0, 1) });
    /** Calls now and then, and when it takes fright or falls. */
    class Voice extends Nature {
        static fields = { call: f.optional(NOTES), alarm: f.optional(NOTES) };
        /** Seconds until the next call. @type {number} */
        wait = 0;
        /** @param {Birth} _birth @override */
        born(_birth) {
            this.wait = this.entity.seed;
        }
        /** @param {number} dt @param {number} t @override */
        pose(dt, t) {
            if (!this.settings.call || (this.wait -= dt) >= 0) {
                return;
            }
            this.wait = 9 + (this.entity.seed * 7.7 + t) % 22;
            this.game.play(this.settings.call, this.entity.away);
        }
        /** @param {number} distance metres */
        cry(distance) {
            if (this.settings.alarm) {
                this.game.play(this.settings.alarm, distance);
            }
        }
    }
    /** Its steps are heard: from afar when it runs, only close by when it walks. */
    class Hooves extends Nature {
        static fields = { running: f.metres(1, 200), walking: f.metres(1, 200), step: NOTES };
        /** @param {Birth} _birth @override */
        born(_birth) {
            const self = this;
            this.entity.on("step", function () {
                const animal = self.entity;
                if (animal.speed > 1 && animal.away < (animal.state === "flee" ? self.settings.running : self.settings.walking)) {
                    self.game.play(self.settings.step, animal.away);
                }
            });
        }
    }
    /** Worth a line in the logbook when the player first sees it. */
    class Noted extends Nature {
        static fields = { milestone: f.text(), within: f.metres(1, 300) };
        static texts = ["seen"];
        /** @param {number} _dt @param {number} _t @override */
        pose(_dt, _t) {
            if (this.entity.away < this.settings.within) {
                this.game.noted(this);
            }
        }
    }

    /* ----- When it is hit ----- */
    /** Gives meat; small ones are picked up at once. */
    class Meat extends Nature {
        static fields = { pieces: f.whole(1, 50) };   // of one of size 1; at least one
        /** @returns {number} */
        get amount() {
            return Math.max(1, Math.round(this.settings.pieces * this.entity.size));
        }
    }
    /** Stays lying where it falls, to be butchered. */
    class LeavesCarcass extends Nature {
        static fields = {
            turned: f.number(0, 1.6),   // radians: 1.45 on its side; flat ones stay as they are
            wide: f.metres(-0.5, 2)     // so high its middle lies then
        };
        static texts = ["wounded"];
        /** 0 standing, 1 on the ground. */
        fallen = 0;
        /** @param {number} dt */
        lie(dt) {
            const animal = this.entity, low = this.fallen = Math.min(1, this.fallen + dt / 0.7), f = low * low * (3 - 2 * low), model = animal.model;
            model.root.position.set(animal.x, this.game.ground(animal.x, animal.z) + this.settings.wide * (this.settings.wide > 0 ? animal.size : 1) * f, animal.z);
            model.root.rotation.set(animal.pitch * (1 - f), animal.facing, this.settings.turned * f, "YXZ");
            if (low < 1) {
                for (let i = 2; i < 6; i++) {
                    model.bones[i].rotation.x += (0.15 - model.bones[i].rotation.x) * f;
                }
            }
        }
    }
    /** Is no game: a hit only sends the herd away. */
    class ShiesAway extends Nature {
        static fields = { reach: f.metres(1, 200) };   // all within so many metres run
        static texts = ["shies"];
    }

    /* ---------- All animals ---------- */
    const kinds = InselAdventure.kindsOf(Animal, "Animals", { id: About.id, model: About.model, middle: f.metres(0, 10), seen: f.metres(10, 2000) });
    const /** @type {Map<string, Animal>} */ specimens = new Map();
    const Animals = Object.assign(kinds, {
    /** What a kind can do, with its words, or null: for those that come in swarms. @param {string} id @param {typeof Ability} Skill @returns {any} */
        trait: function (id, Skill) {
            let made = specimens.get(id);
            if (!made) {
                specimens.set(id, made = new (kinds.get(id))({ game: null }, { x: 0, z: 0 }));
            }
            return /** @type {Animal} */ (made).get(Skill);
        },
        /** Every kind that can do this, in the order they were added. @param {typeof Ability} Skill @returns {{ kind: string, ability: any }[]} */
        able: function (Skill) {
            return kinds.all().map(function (/** @type {any} */ Kind) {
                return { kind: Kind.id, ability: kinds.ability(Kind.id, Skill) };
            })
                .filter(function (/** @type {any} */ one) {
                    return one.ability;
                });
        }
    });

    InselAdventure.Animal = Animal;
    InselAdventure.Animals = Animals;
    InselAdventure.AnimalAbilities = {
        Nature: Nature, Herd: Herd, Family: Family, Coats: Coats, LivesOnLand: LivesOnLand, LivesInSea: LivesInSea, HasOwnPlace: HasOwnPlace, LivesOverWoods: LivesOverWoods,
        LivesOnMeadows: LivesOnMeadows, Voice: Voice, Hooves: Hooves, Noted: Noted, Health: InselAdventure.Abilities.Health, Meat: Meat, LeavesCarcass: LeavesCarcass, ShiesAway: ShiesAway,
        /* For abilities in files of their own. */
        range: range, between: between, countOf: countOf
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Animal: Animal, Animals: Animals, AnimalAbilities: InselAdventure.AnimalAbilities };
    }
})(typeof window !== "undefined" ? window : globalThis);
