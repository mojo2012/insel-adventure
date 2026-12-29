/**
 * Insel Adventure - an ability of its own file: a fire that burns while somebody works here
 * and stays hot for a while: glow, flames, smoke, light and warmth. How it is drawn is in
 * hearth-model.js, a fire that always burns is the ability Fire.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Abilities) {
        require("../abilities.js");
    }
    const Ability = InselAdventure.Ability, f = InselAdventure.fields;
    const LONGEST = 600;   // seconds of heat a save game may hold

    /**
     * Parts of the model it knows, all may be missing: flames burn at "fire" and smoke rises at
     * "smoke", the light is at "light"; "bellows" pump and "hanging" sways while it is hot.
     */
    class Hearth extends Ability {
        static fields = {
            lasts: f.number(1, LONGEST),   // seconds it stays hot after the work
            warms: f.metres(0, 30),        // so far around a hot one nobody is cold at night; 0: gives no warmth
            light: f.group({ night: f.number(0, 100), day: f.number(0, 100), range: f.metres(1, 60) }),   // how bright, and how far it shines
            seen: f.metres(20, 1000),      // farther away no flames, smoke and light
            glow: f.list({ part: f.text(), hot: f.number(0, 10), cold: f.number(0, 10) }),   // parts of the model that glow
            /* size: metres of a cloud; rise, drift: metres it goes up and aside; dense: how thick it is, 0 to 1. */
            smoke: f.optional(f.group({ color: f.number(0, 0xffffff), size: f.metres(0.05, 3), count: f.number(1, 30), rise: f.metres(0.2, 20), drift: f.metres(0, 5), dense: f.number(0, 1) }))
        };
        static texts = ["stillHot"];
        /** Seconds of heat left. */
        static fresh = 0;
        /** S.playTime at which it is cold again. */
        until = 0;
        /** hearth-model.js. @type {any} */
        look = null;
        get left() {
            return Math.max(0, this.until - this.game.S.playTime);
        }
        get hot() {
            return this.left > 0;
        }
        save() {
            return Math.round(Math.min(this.left, LONGEST) * 10) / 10;
        }
        /** @param {any} saved */
        load(saved) {
            this.heat(Number.isFinite(saved) ? Math.min(saved, LONGEST) : 0);
        }
        /** Work of another player heats it here, too; what the way of the message took does not count. @param {any} saved */
        merge(saved) {
            if (Number.isFinite(saved) && saved > this.left + 5) {
                this.load(saved);
            }
        }
        /** @param {number} seconds */
        heat(seconds) {
            this.until = seconds > 0 ? this.game.S.playTime + seconds : 0;
        }
        shaped() {
            this.look = this.game.stoke(this.entity, this.settings);
            this.update();
        }
        placed() {
            const self = this;
            this.entity.on("worked", function () {
                self.heat(self.settings.lasts);
            });
            this.entity.on("prompting", function (/** @type {{ hints: string[] }} */ heard) {
                if (self.hot) {
                    heard.hints.push(self.says("stillHot"));
                }
            });
        }
        update() {
            const e = this.entity, S = this.game.S, light = this.settings.light;
            const seen = this.hot && Math.hypot(e.x - S.px, e.z - S.pz) <= this.settings.seen;
            this.look.update(S.playTime, this.hot, seen, seen ? (this.game.dark() ? light.night : light.day) : 0);
        }
        /** Does a hot one warm the player? @param {any} world @returns {boolean} */
        static warms(world) {
            return !!world.nearest(Hearth, { x: world.game.S.px, z: world.game.S.pz }, function (/** @type {Hearth} */ hearth) {
                return hearth.hot ? hearth.settings.warms : 0;
            });
        }
    }

    InselAdventure.Abilities.Hearth = Hearth;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Hearth;
    }
})(typeof window !== "undefined" ? window : globalThis);
