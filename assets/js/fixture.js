/**
 * Insel Adventure - what moves in the old places, and what it can do: gates, a fall of rock, a lorry.
 *
 * One class per thing in assets/js/fixtures/, like any other thing (entity.js); each is there once:
 *
 *   class SunGate extends InselAdventure.Fixture {
 *     static id = "sungate";       // in save games and in the scene file: never to be changed
 *     static abilities = [new TakesKeys({ reach: 2.6, up: 1.5, rumble: [3.2, 180, 0.35] }), new Sinks({ deep: 2.44, seconds: 4, free: 0.7 })];
 *   }
 *   InselAdventure.Fixtures.add(SunGate);
 *
 * What bars the way until something has happened is marked in the scene file of its place (userData.until,
 * assets/scenes) with the id. It needs one ability that says how it is opened (Opened) and one that
 * says what it does then (GivesWay). That it is open is kept with the finds (relics.js). What it says is under fixtures.<id> in lang/.
 *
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
     * Where it is: x, z and y of its foot on the island, rot like its place. log: what was found and opened (RelicLog).
     * bowls: the bowls of fire of its place in the order in which they have to be lit.
     * @typedef {{ x: number, y: number, z: number, rot: number, log?: any, bowls?: { id: string, x: number, y: number, z: number }[] }} Spot
     */
    /**
     * The one who does something with it, and how the game shows it.
     * @typedef {{ S: any, sfx: any, toast: (text: string) => void, noiseBurst: (seconds: number, hertz: number, loud: number) => void, saveGame: (why: string) => void }} Visitor
     */
    /**
     * Something in reach, as the places hand it to the player; thing: the ability that knows what happens.
     * @typedef {{ thing: any, relic: { id: string, title: string, stays: true }, x: number, y: number, z: number, bowl?: string }} Offer
     */

    class Fixture extends Entity {
        /** @param {Spot} spot */
        constructor(spot) {
            super(null, spot);
            this.y = spot.y;
            this.log = spot.log;
            this.bowls = spot.bowls || [];
            this.abilities.forEach(function (/** @type {any} */ ability) {
                ability.placed();
            });
        }
        /** @returns {string} */
        get id() {
            return this.kind;
        }
        /** The spot so many metres before its front. @param {number} metres */
        ahead(metres) {
            return { x: this.x + Math.sin(this.rot) * metres, z: this.z + Math.cos(this.rot) * metres };
        }
    }
    /** File in assets/models, without .glb; false when the scene file shows it. @type {string | false} */
    Fixture.model = false;

    class Trait extends Ability {
        /** Its texts, under fixtures.<id>. */
        get words() {
            return InselAdventure.Catalogs.fixtures[this.entity.kind];
        }
    }

    /* ---------- How it is opened ---------- */
    /** Bars the way until the player has done something; each child says what. */
    class Opened extends Trait {
        static fields = {
            reach: f.metres(0.5, 20), up: f.metres(0.5, 10),        // this near, and at most this much higher or lower, one is at it
            ahead: f.optional(f.metres(-10, 10), 0)                 // counted from so far before it
        };
        static texts = ["name"];
        /** Is the way free? @returns {boolean} */
        get open() {
            return this.entity.log.has(this.entity.id);
        }
        /** @param {number} x @param {number} y @param {number} z */
        reached(x, y, z) {
            const from = this.entity.ahead(this.settings.ahead);
            return Math.hypot(from.x - x, from.z - z) < this.settings.reach && Math.abs(this.entity.y - y) < this.settings.up;
        }
        /** What somebody standing there can do, or null. @param {number} x @param {number} y @param {number} z @returns {Offer | null} */
        near(x, y, z) {
            if (this.open || !this.reached(x, y, z)) {
                return null;
            }
            const from = this.entity.ahead(this.settings.ahead);
            return { thing: this, relic: { id: this.entity.id, title: this.says("name"), stays: true }, x: from.x, y: this.entity.y + 1, z: from.z };
        }
        /** What the button for it says, short and as a whole sentence. @param {Offer} offer @returns {{ label: string, prompt: string }} */
        asks(offer) {
            return { label: InselAdventure.phrase("prompt.view"), prompt: InselAdventure.phrase("prompt.lookTitle", { title: offer.relic.title }) };
        }
        /** The player did what is offered. @param {Offer} _offer @param {Visitor} _visitor */
        used(_offer, _visitor) {}
        /** The game starts anew: what was only begun is undone. */
        reset() {}
    }
    /** Opens when everything that belongs into it was found: the finds with OpensGate and its id. */
    class TakesKeys extends Opened {
        /** @type {any} @override */
        static fields = Object.assign({}, Opened.fields, { rumble: f.each(f.number(0, 10000), 3) });   // the noise of opening: seconds, hertz, loudness
        /** @type {any} @override */
        static texts = ["name", "missing", "opens"];
        /** @param {Offer} offer @override */
        asks(offer) {
            return { label: InselAdventure.phrase("prompt.open"), prompt: InselAdventure.phrase("prompt.openTitle", { title: offer.relic.title }) };
        }
        /** @param {Offer} _offer @param {Visitor} visitor @override */
        used(_offer, visitor) {
            const { found, all } = this.entity.log.keys(this.entity.id);
            if (!this.entity.log.add(this.entity.id)) {
                visitor.sfx.denied();
                visitor.toast(this.says("missing", { found, all }));
                return;
            }
            visitor.sfx.fanfare();
            visitor.noiseBurst.apply(null, this.settings.rumble);
            visitor.toast(this.says("opens"));
            visitor.saveGame("action");
        }
    }
    /** Is cleared away blow by blow with a tool that Mines. */
    class ClearedWithPick extends Opened {
        /** @type {any} @override */
        static fields = Object.assign({}, Opened.fields, { blows: f.whole(1, 100) });
        /** @type {any} @override */
        static texts = ["name", "takePick", "noPick", "progress", "opens"];
        done = 0;
        get left() {
            return this.settings.blows - this.done;
        }
        /** One blow; true when the way is free. */
        blow() {
            this.done++;
            return this.left <= 0 && this.entity.log.add(this.entity.id);
        }
        /** @param {Offer} _offer @param {Visitor} visitor @override */
        used(_offer, visitor) {
            visitor.sfx.denied();
            visitor.toast(this.says(InselAdventure.Tools.choose(visitor.S, InselAdventure.ToolAbilities.Mines) ? "takePick" : "noPick"));
        }
        /** @override */
        reset() {
            this.done = 0;
        }
    }
    /**
     * Opens when the bowls of fire of its place burn. They have to be lit in the order of data/caves.js; at a
     * wrong one all go out. Until it is open they burn only as long as the game runs.
     */
    class OpenedByFires extends Opened {
        /** @type {any} @override */
        static fields = Object.assign({}, Opened.fields, { rumble: f.each(f.number(0, 10000), 3), bowl: f.metres(0.5, 10) });   // bowl: how near one lights a bowl
        /** @type {any} @override */
        static texts = ["name", "bowls", "shut", "noFire", "lit", "wrong", "wrongKnown", "opens"];
        /** Ids of the bowls that burn already. @type {string[]} */
        burning = [];
        placed() {
            const names = this.words.bowls, id = this.entity.id;
            this.entity.bowls.forEach(function (/** @type {{ id: string }} */ bowl) {
                if (!names[bowl.id]) {
                    throw new Error("Thing \"" + id + "\": the text \"" + bowl.id + "\" is missing under fixtures." + id + ".bowls in the language file.");
                }
            });
        }
        /** @param {string} bowl */
        burns(bowl) {
            return this.open || this.burning.indexOf(bowl) >= 0;
        }
        /** Holds fire to a bowl: "lit", "open" with the last one, "wrong" when it was not its turn, "same" when it burns already. @param {string} bowl */
        light(bowl) {
            const bowls = this.entity.bowls, next = bowls[this.burning.length];
            if (this.burns(bowl)) {
                return "same";
            }
            this.entity.emit("lit", bowl);
            if (!next || next.id !== bowl) {
                this.burning = [];
                return "wrong";
            }
            this.burning = this.burning.concat(bowl);
            return this.burning.length === bowls.length && this.entity.log.add(this.entity.id) ? "open" : "lit";
        }
        /** The nearest bowl that does not burn, else the gate. @param {number} x @param {number} y @param {number} z @override */
        near(x, y, z) {
            let /** @type {Offer | null} */ best = null, bestD = this.settings.bowl;
            this.entity.bowls.forEach((/** @type {{ id: string, x: number, y: number, z: number }} */ bowl) => {
                const d = Math.hypot(bowl.x - x, bowl.z - z);
                if (d < bestD && Math.abs(bowl.y - y - 1) < 2 && !this.burns(bowl.id)) {
                    best = { thing: this, relic: { id: "fire-" + bowl.id, title: this.words.bowls[bowl.id], stays: true }, x: bowl.x, y: bowl.y, z: bowl.z, bowl: bowl.id };
                    bestD = d;
                }
            });
            return best || super.near(x, y, z);
        }
        /** @param {Offer} offer @override */
        asks(offer) {
            return offer.bowl ? { label: InselAdventure.phrase("prompt.light"), prompt: InselAdventure.phrase("prompt.lightTitle", { title: offer.relic.title }) } : super.asks(offer);
        }
        /** @param {Offer} offer @param {Visitor} visitor @override */
        used(offer, visitor) {
            if (!offer.bowl || !(visitor.S.torch > 0)) {
                visitor.sfx.denied();
                visitor.toast(this.says(offer.bowl ? "noFire" : "shut"));
                return;
            }
            const result = this.light(offer.bowl);
            visitor.noiseBurst(0.7, 900, 0.22);
            if (result === "wrong") {
                visitor.sfx.denied();
                visitor.toast(this.says(this.entity.log.can(InselAdventure.RelicAbilities.KnowsFires) ? "wrongKnown" : "wrong"));
            } else if (result === "open") {
                visitor.sfx.fanfare();
                visitor.noiseBurst.apply(null, this.settings.rumble);
                visitor.toast(this.says("opens"));
                visitor.saveGame("action");
            } else {
                visitor.sfx.pickup();
                visitor.toast(this.says("lit"));
            }
        }
        /** @override */
        reset() {
            this.burning = [];
        }
    }

    /* ---------- What it does then ---------- */
    /** How it frees the way. */
    class GivesWay extends Trait {
        /** 0 shut, 1 open. */
        wide = 0;
        /** Moves on towards open, or is shut again at once. @param {boolean} open @param {number} _dt seconds; 0: nothing moves */
        step(open, _dt) {
            this.wide = open ? 1 : 0;
        }
        /** Does one still bump into it? */
        get bars() {
            return this.wide < 1;
        }
        /** Is it still to be seen? */
        get seen() {
            return true;
        }
        /** How far it has moved up, in metres. */
        get lift() {
            return 0;
        }
    }
    /** Sinks into the ground. */
    class Sinks extends GivesWay {
        static fields = { deep: f.metres(0.1, 20), seconds: f.number(0.1, 60), free: f.number(0, 1) };   // free: the share of the way after which one can pass
        /** @param {boolean} open @param {number} dt @override */
        step(open, dt) {
            if (this.wide !== (open ? 1 : 0)) {
                this.wide = Math.max(0, Math.min(1, this.wide + (open ? dt / this.settings.seconds : -1)));
            }
        }
        /** @override */
        get bars() {
            return this.wide <= this.settings.free;
        }
        /** @override */
        get lift() {
            return -this.settings.deep * this.wide;
        }
    }
    /** Is simply gone. */
    class Vanishes extends GivesWay {
        /** @override */
        get seen() {
            return this.bars;
        }
    }

    /* ---------- What rolls ---------- */
    /** Rolls on the rails of its place (Railway in site.js), see mine-cart.js. */
    class RollsOnRails extends Trait {
        static fields = {
            wheels: f.metres(0, 2),                                         // height of its model above the rails
            half: f.size(5), high: f.metres(0.1, 5),                        // the box one bumps into
            push: f.number(0, 50), drag: f.number(0, 5), air: f.number(0, 5),   // metres per second squared: by whoever sits in it, rolling resistance, more of it per metre per second
            fastest: f.number(0.1, 50), bounce: f.number(0, 1)              // metres per second; the share of it that is left after a bump
        };
        /**
         * One step of rolling. cart: { s, v }; push -1..1 along growing s; slope: rise per metre along s;
         * from, to: the free piece of the track. Returns the speed of a bump against its end, or 0.
         * @param {{ s: number, v: number }} cart @param {number} dt @param {number} push @param {number} slope @param {number} from @param {number} to
         */
        roll(cart, dt, push, slope, from, to) {
            const own = this.settings, drag = own.drag + Math.abs(cart.v) * own.air, pull = push * own.push - 9.8 * slope * 0.6;
            let v = cart.v + pull * dt;
            /* Rolling resistance slows down, but never pushes back. */
            const slowed = drag * dt * (push ? 0.6 : 1);
            v = Math.abs(v) <= slowed && !push ? 0 : v - Math.sign(v) * Math.min(Math.abs(v), slowed);
            cart.v = Math.max(-own.fastest, Math.min(own.fastest, v));
            cart.s += cart.v * dt;
            if (cart.s >= from && cart.s <= to) {
                return 0;
            }
            const hit = Math.abs(cart.v);
            cart.s = Math.max(from, Math.min(to, cart.s));
            cart.v = hit > 1 ? -cart.v * own.bounce : 0;
            return hit;
        }
    }
    /** Somebody can sit in it. */
    class Ridden extends Trait {
        static fields = { reach: f.metres(0.5, 10), seat: f.metres(0, 5), back: f.metres(-5, 5) };   // how near one gets in; height of the seat, and how far behind the middle
        static texts = ["enter", "sitting"];
    }

    /* ---------- All of them ---------- */
    const Fixtures = InselAdventure.kindsOf(Fixture, "Fixtures", {
        id: About.id,
        model: { what: "a file or false", take: function (/** @type {any} */ value, /** @type {string} */ where) {
            return value === false ? value : About.model.take(value, where);
        } }
    });

    InselAdventure.Fixture = Fixture;
    InselAdventure.Fixtures = Fixtures;
    InselAdventure.FixtureAbilities = { Opened: Opened, TakesKeys: TakesKeys, ClearedWithPick: ClearedWithPick, OpenedByFires: OpenedByFires,
        GivesWay: GivesWay, Sinks: Sinks, Vanishes: Vanishes, RollsOnRails: RollsOnRails, Ridden: Ridden };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { Fixture: Fixture, Fixtures: Fixtures, FixtureAbilities: InselAdventure.FixtureAbilities };
    }
})(typeof window !== "undefined" ? window : globalThis);
