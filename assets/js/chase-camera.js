/**
 * Insel Adventure - with the gamepad the camera turns along with the figure.
 *
 * The left stick is meant as seen from the camera, always. Aslant or to the side the figure walks a curve
 * and the camera comes round with it; straight ahead and straight back it does not turn: pulled back, the
 * figure runs towards the camera, which draws back before it. Who stands still for a while gets the camera
 * behind the figure, gently. The right stick goes before all of that: as long as it is used, and a while
 * after, the camera is the player's alone.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils;

    class ChaseCamera {
        /** @param {{ curve: number, hand: number, rest: number, rate: number, most: number, there: number }} rules data/camera.js */
        constructor(rules) {
            this.rules = rules;
            this.hand = 0;           // seconds the camera still belongs to the player
            this.rest = 0;           // seconds the figure still has to stand
            this.due = false;        // the camera still has to come behind the figure
            this.arriving = false;   // and is on its way there
        }
        /** The figure walks: where the camera looks now. @param {number} dt seconds @param {number} yaw @param {number} right of the stick, -1 to 1 */
        walk(dt, yaw, right) {
            this.hand = Math.max(0, this.hand - dt);
            this.rest = this.rules.rest; this.due = true; this.arriving = false;
            /* Only what points aside turns it, so that nothing tips over between ahead and back. */
            return this.hand > 0 ? yaw : yaw - MathUtils.clamp(right, -1, 1) * this.rules.curve * dt;
        }
        /** The figure stands and looks to behind: where the camera looks now. @param {number} dt @param {number} yaw @param {number} behind */
        stand(dt, yaw, behind) {
            this.hand = Math.max(0, this.hand - dt); this.rest = Math.max(0, this.rest - dt);
            const left = MathUtils.turn(yaw, behind), most = this.rules.most * dt;
            this.due = this.due && Math.abs(left) > this.rules.there;
            this.arriving = this.due && this.hand <= 0 && this.rest <= 0;
            return this.arriving ? yaw + MathUtils.clamp(left * (1 - Math.exp(-dt * this.rules.rate)), -most, most) : yaw;
        }
        /** The player uses the right stick: the camera is theirs, and for a while after. */
        looked() {
            this.hand = this.rules.hand; this.due = true; this.arriving = false;
        }
    }

    InselAdventure.ChaseCamera = ChaseCamera;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = ChaseCamera;
    }
})(typeof window !== "undefined" ? window : globalThis);
