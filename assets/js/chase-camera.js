/**
 * Insel Adventure - with the gamepad the camera turns along and stays behind the figure.
 *
 * The left stick is meant as seen from the camera. Aslant or to the side the figure walks a curve and
 * the camera comes round with it. Pulled back, the figure turns about: from then on the way counts as it
 * was seen before, so that it walks on straight while the camera swings behind it. Standing still the
 * camera arrives behind the figure. The right stick goes before all of that: as long as it is used, and a
 * while after, the camera is the player's alone; then it turns along again and comes behind the figure.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils;

    class ChaseCamera {
        /** @param {{ curve: number, about: number, sideways: number, hand: number, rate: number, most: number, there: number }} rules data/camera.js */
        constructor(rules) {
            this.rules = rules;
            /** Where the camera looked when the stick was pulled back. @type {number | null} */
            this.before = null;
            this.arriving = false;   // it still has to come behind the figure
            this.hand = 0;           // seconds the camera still belongs to the player
            this.last = 0;           // where the camera looked after the last step
        }
        /** Does the camera still belong to the player? Afterwards it has to come behind the figure. @param {number} dt */
        held(dt) {
            if (this.hand <= 0) {
                return false;
            }
            this.hand -= dt;
            this.arriving = this.hand <= 0;
            return !this.arriving;
        }
        /** A piece of the way over there. @param {number} angle @param {number} dt */
        towards(angle, dt) {
            const most = this.rules.most * dt;
            return MathUtils.clamp(angle * (1 - Math.exp(-dt * this.rules.rate)), -most, most);
        }
        /**
         * The figure walks. from: the direction the stick is meant from; yaw: where the camera looks now.
         * @param {number} dt seconds @param {number} yaw @param {number} right of the stick, -1 to 1 @param {number} ahead
         */
        walk(dt, yaw, right, ahead) {
            const aside = Math.atan2(right, ahead), away = Math.abs(aside), held = this.held(dt);
            if (held && this.before !== null) {
                this.before += MathUtils.turn(this.last, yaw);   // turned by hand, the way turns with it
            }
            if (!held && this.before === null && away > this.rules.about) {
                this.before = yaw;
            } else if (this.before !== null && away < this.rules.sideways) {
                this.before = null;
            }
            const from = this.before === null ? yaw : this.before, left = MathUtils.turn(yaw, from - aside);
            this.arriving = true;
            if (!held) {
                yaw += this.before === null ? left * this.rules.curve * Math.min(1, Math.hypot(right, ahead)) * dt : this.towards(left, dt);
            }
            this.last = yaw;
            return { from, yaw };
        }
        /** The figure stands and looks to behind: where the camera looks now. @param {number} dt @param {number} yaw @param {number} behind */
        stand(dt, yaw, behind) {
            this.before = null;
            if (this.held(dt)) {
                return yaw;
            }
            const left = MathUtils.turn(yaw, behind);
            this.arriving = this.arriving && Math.abs(left) > this.rules.there;
            return this.arriving ? yaw + this.towards(left, dt) : yaw;
        }
        /** The player uses the right stick: the camera is theirs, and for a while after. */
        looked() {
            this.hand = this.rules.hand;
            this.arriving = false;
        }
    }

    InselAdventure.ChaseCamera = ChaseCamera;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = ChaseCamera;
    }
})(typeof window !== "undefined" ? window : globalThis);
