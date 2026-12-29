/**
 * Insel Adventure - the tasks in the logbook, what fulfils them, and how the game is won.
 *
 * One class per task in assets/js/goals/, checked like any other thing (entity.js):
 *
 *   class OwnTorch extends InselAdventure.Goal {
 *     static id = "torch";
 *     static abilities = [new Carries({ items: ["torch"] }), new TorchBurns()];
 *   }
 *   InselAdventure.Goals.add(OwnTorch);
 *
 * Its abilities say how it is done; with several, one of them is enough. Nothing of a goal is saved, it is
 * always read from what the player has and did. The logbook shows them in the order they were
 * added. What a goal says is under goals.<id> in lang/.
 *
 * The goal with WinsAtDawn is the aim of the game: with its goals done, the next morning is the end screen, once.
 *
 * A Milestone is what the logbook notes once, with the day: when something happens (Happens, told by
 * logbook.happened("treeShaken")), when an animal or a swarm names it as its own, or, for older saves, when a
 * proof as above shows that it was reached long ago. What it says is under milestones.<id> in lang/.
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
     * What goals look at: S, the state of the player; entities: what stands in the world; log: what was found
     * (RelicLog); sights: what can be discovered; hasRoof(): is there a house of pieces; fields(): how many plots are dug.
     * @typedef {{ S: any, entities: any, log: any, sights: { found: boolean }[], hasRoof: () => boolean, fields: () => number }} Doings
     */

    /** Something reached or to be reached, read from what the player did. */
    class Aim extends Entity {
        /** @param {Doings} doings */
        constructor(doings) {
            super({ game: doings }, { x: 0, z: 0 });
        }
        /** @returns {any[]} */
        get proofs() {
            return this.abilities.filter(function (/** @type {any} */ ability) {
                return ability instanceof Proof;
            });
        }
        get done() {
            return this.proofs.some(function (/** @type {any} */ proof) {
                return proof.met;
            });
        }
        /** Its texts in lang/. @returns {any} */
        get words() {
            return {};
        }
        /** @returns {string} */
        get text() {
            return this.words.text;
        }
    }
    /** A task in the logbook. */
    class Goal extends Aim {
        /** How far it is, "2/3"; empty when there is nothing to count. @returns {string} */
        get progress() {
            return this.proofs.map(function (/** @type {any} */ proof) {
                return proof.progress;
            }).filter(Boolean).join(" · ");
        }
        /** @override */
        get words() {
            return InselAdventure.Catalogs.goals[this.kind];
        }
    }
    /** Noted in the logbook once. */
    class Milestone extends Aim {
        /** @override */
        get words() {
            return InselAdventure.Catalogs.milestones[this.kind];
        }
    }

    class Trait extends Ability {
        /** Its texts, under goals.<id> or milestones.<id>. */
        get words() {
            return this.entity.words;
        }
    }

    /* ---------- What fulfils a goal ---------- */
    class Proof extends Trait {
        static texts = ["text"];
        /** @returns {boolean} */
        get met() {
            return false;
        }
        /** @returns {string} */
        get progress() {
            return "";
        }
    }
    /** So much was gathered since the start, all of it; what counts as what is said by Counts in items/. */
    class Gathered extends Proof {
        static fields = { amounts: f.items() };      // food, wood, stone, sea, forage
        static counted = ["food", "wood", "stone", "sea", "forage"];
        /** @param {string} what @returns {number} */
        has(what) {
            return Math.min(this.game.S.totals[what] || 0, this.settings.amounts[what]);
        }
        /** @override */
        get met() {
            return Object.keys(this.settings.amounts).every((what) => this.has(what) >= this.settings.amounts[what]);
        }
        /** @override */
        get progress() {
            return Object.keys(this.settings.amounts).map((what) => this.has(what) + "/" + this.settings.amounts[what]).join(" · ");
        }
    }
    /** Has so many of these items with them, all kinds together. */
    class Carries extends Proof {
        static fields = { items: f.names(), many: f.optional(f.whole(1, 1000), 1) };
        /** @override */
        get met() {
            const inv = this.game.S.inv;
            return this.settings.items.reduce(function (/** @type {number} */ sum, /** @type {string} */ item) {
                return sum + (inv[item] || 0);
            }, 0) >= this.settings.many;
        }
    }
    /** Has something rare with them: items with Rare. */
    class CarriesRare extends Proof {
        /** @override */
        get met() {
            return !!InselAdventure.Items.carried(this.game.S, InselAdventure.ItemAbilities.Rare);
        }
    }
    /** Has the vessel for drinking. */
    class OwnsVessel extends Proof {
        /** @override */
        get met() {
            return !!this.game.S.vessel.owned;
        }
    }
    /** Holds a light. */
    class TorchBurns extends Proof {
        /** @override */
        get met() {
            return this.game.S.torch > 0;
        }
    }
    /** Something of the player stands in the world that can do this: an ability of abilities.js. */
    class Stands extends Proof {
        static fields = {
            can: f.text(),
            being: f.optional(f.text()),                  // and this of the ability has to be so: "endless" water, a "fruit" in the hole
            counted: f.optional(f.flag(), false)          // is 0/1 written behind the task?
        };
        /** @override */
        get met() {
            const Skill = InselAdventure.Abilities[this.settings.can], being = this.settings.being;
            return this.game.entities.with(Skill).some(function (/** @type {any} */ thing) {
                return !being || !!thing.get(Skill)[being];
            });
        }
        /** @override */
        get progress() {
            return this.settings.counted ? (this.met ? 1 : 0) + "/1" : "";
        }
    }
    /** Has built a house of pieces, with a roof. */
    class RoofBuilt extends Proof {
        /** @override */
        get met() {
            return this.game.hasRoof();
        }
    }
    /** Has dug up a field. */
    class FieldDug extends Proof {
        /** @override */
        get met() {
            return this.game.fields() > 0;
        }
    }
    /** Has made this once, whatever became of it. */
    class HasMade extends Proof {
        static fields = { recipe: f.text() };
        /** @override */
        get met() {
            return this.game.S.discoveries.some((/** @type {any} */ d) => d.kind === "recipe" && d.key === this.settings.recipe);
        }
    }
    /** Has cooked any dish of the fireside once. */
    class HasCooked extends Proof {
        /** @override */
        get met() {
            return this.game.S.discoveries.some(function (/** @type {any} */ d) {
                return d.kind === "recipe" && InselAdventure.CookRules.isCooked(d.key);
            });
        }
    }
    /** So many days have passed. */
    class DaysPassed extends Proof {
        static fields = { days: f.whole(1, 10000) };
        /** @override */
        get met() {
            return this.game.S.day > this.settings.days;
        }
    }
    /** Counts up to all there is; each child says of what. */
    class FindsAll extends Proof {
        /** @returns {{ found: number, all: number }} */
        get tally() {
            return { found: 0, all: 0 };
        }
        /** @override */
        get met() {
            return this.tally.found >= this.tally.all;
        }
        /** @override */
        get progress() {
            return this.tally.found + "/" + this.tally.all;
        }
    }
    /** Has seen everything that goes on the map. */
    class SeesAll extends FindsAll {
        /** @override */
        get tally() {
            const sights = this.game.sights;
            return { found: sights.filter(function (/** @type {{ found: boolean }} */ sight) {
                return sight.found;
            }).length, all: sights.length };
        }
    }
    /** Has found every piece of the story: finds with Tells. */
    class KnowsStory extends FindsAll {
        /** @override */
        get tally() {
            return { found: this.game.log.count(), all: this.game.log.total() };
        }
    }

    /* ---------- Milestones ---------- */
    /** Is noted when this happens. */
    class Happens extends Trait {
        static fields = { event: f.oneOf(["nightSurvived", "trapSet", "treeShaken", "crownPicked", "hunted", "giantFelled"]) };
    }

    /* ---------- The aim ---------- */
    /** The game is won on a morning on which these goals are done. */
    class WinsAtDawn extends Trait {
        static fields = { needs: f.names() };
        static texts = ["kicker", "title", "story", "missing"];
        /** What the player hears when one is not done yet, the first of them; null when the game is won. @returns {string | null} */
        get missing() {
            const goals = this.entity.goals, open = this.settings.needs.find(function (/** @type {string} */ id) {
                return !goals.find((/** @type {Goal} */ goal) => goal.kind === id).done;
            });
            return open ? this.words.missing[open] : null;
        }
    }

    /* ---------- All of them ---------- */
    const kinds = InselAdventure.kindsOf(Goal, "Goals", { id: About.id });
    const Milestones = Object.assign(InselAdventure.kindsOf(Milestone, "Milestones", { id: About.id }), {
        /** @param {Doings} doings @returns {any[]} */
        start: function (doings) {
            return Milestones.all().map(function (/** @type {any} */ Kind) {
                return new Kind(doings);
            });
        }
    });
    const Goals = Object.assign(kinds, {
        /** The goals of a running game, in the order of the logbook; aim: how it is won, or null. @param {Doings} doings @returns {{ list: any[], aim: any }} */
        start: function (doings) {
            const list = kinds.all().map(function (/** @type {any} */ Kind) {
                return new Kind(doings);
            });
            list.forEach(function (/** @type {any} */ goal) {
                goal.goals = list;
            });
            return { list: list, aim: list.map(function (/** @type {any} */ goal) {
                return goal.get(WinsAtDawn);
            }).find(Boolean) || null };
        },
        /** Fails when a goal or milestone asks for something that does not exist. @param {(item: string) => boolean} isItem @param {(recipe: string) => boolean} isRecipe @param {any} texts under goals in lang/ */
        check: function (isItem, isRecipe, texts) {
            let /** @type {string | null} */ aim = null;
            kinds.all().concat(Milestones.all()).forEach(function (/** @type {any} */ Kind) {
                const isGoal = Kind.prototype instanceof Goal, family = isGoal ? kinds : Milestones;
                const of = (/** @type {any} */ Skill) => family.settings(Kind.id, Skill), who = (isGoal ? "Goal \"" : "Milestone \"") + Kind.id + "\": ";
                const gathered = of(Gathered), carries = of(Carries), stands = of(Stands), made = of(HasMade), wins = of(WinsAtDawn);
                /** @param {boolean} fits @param {string} what */
                function need(fits, what) {
                    if (!fits) {
                        throw new Error(who + what);
                    }
                }
                need(!isGoal || Kind.abilities.some((/** @type {any} */ a) => a instanceof Proof), "it needs an ability that says how it is done, one of Gathered, Carries, Stands ...");
                Object.keys(gathered ? gathered.amounts : {}).forEach((what) => need(Gathered.counted.includes(what), "Gathered.amounts: \"" + what + "\" is not counted, only " + Gathered.counted.join(", ") + "."));
                (carries ? carries.items : []).forEach((/** @type {string} */ item) => need(isItem(item), "Carries.items: there is no item \"" + item + "\"."));
                if (stands) {
                    need(!!InselAdventure.Abilities[stands.can], "Stands.can: there is no ability \"" + stands.can + "\".");
                }
                if (made) {
                    need(isRecipe(made.recipe), "HasMade.recipe: there is no recipe \"" + made.recipe + "\".");
                }
                if (wins) {
                    need(isGoal, "only a goal can have WinsAtDawn.");
                    need(!aim, "there is only one aim of the game, and \"" + aim + "\" has WinsAtDawn already.");
                    aim = Kind.id;
                    wins.needs.forEach(function (/** @type {string} */ id) {
                        need(!!kinds.get(id), "WinsAtDawn.needs: there is no goal \"" + id + "\".");
                        need(!!texts[Kind.id].missing[id], "the text \"" + id + "\" is missing under goals." + Kind.id + ".missing in the language file.");
                    });
                }
            });
        }
    });

    InselAdventure.Goal = Goal;
    InselAdventure.Goals = Goals;
    InselAdventure.Milestone = Milestone;
    InselAdventure.Milestones = Milestones;
    InselAdventure.GoalAbilities = { Gathered: Gathered, Carries: Carries, CarriesRare: CarriesRare, OwnsVessel: OwnsVessel, TorchBurns: TorchBurns, Stands: Stands,
        RoofBuilt: RoofBuilt, FieldDug: FieldDug, HasMade: HasMade, HasCooked: HasCooked, DaysPassed: DaysPassed, SeesAll: SeesAll, KnowsStory: KnowsStory, Happens: Happens, WinsAtDawn: WinsAtDawn };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Goal: Goal, Goals: Goals, Milestone: Milestone, Milestones: Milestones, GoalAbilities: InselAdventure.GoalAbilities };
    }
})(typeof window !== "undefined" ? window : globalThis);
