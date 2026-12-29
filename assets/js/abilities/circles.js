/** Insel Adventure - an ability of its own file: birds that fly a wide round over the trees, a loose group together. */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Animals) {
        require("../animal.js");
    }
    const { Nature, range, between } = InselAdventure.AnimalAbilities, f = InselAdventure.fields;

    class Circles extends Nature {
        static fields = {
            radius: range(f.metres(2, 500)), above: range(f.metres(1, 300)),   // of the round and over the ground
            speed: f.number(0.5, 60)   // metres per second
        };
        /** Where on the round it is, radians. */
        angle = 0;
        /** Its place in the group. @type {any} */
        offset = [0, 0, 0];
        /** @param {any} herd */
        founds(herd) {
            herd.round = { angle: herd.random() * 6.28, radius: between(this.settings.radius, herd.random()), above: between(this.settings.above, herd.random()), shape: herd.random() * 6 };
            return true;
        }
        /** @param {any} birth */
        born(birth) {
            const random = birth.random;
            this.angle = this.entity.herd.round.angle; this.entity.state = "fly";
            this.offset = [(random() - 0.5) * 5, (random() - 0.5) * 2.5, (random() - 0.5) * 5];
            this.entity.x = NaN;
        }
        /** @param {number} dt @param {number} _t */
        act(dt, _t) {
            const { clamp, lerp: mix, turn } = InselAdventure.MathUtils, animal = this.entity, home = animal.herd.home, round = animal.herd.round;
            this.angle += dt * this.settings.speed / round.radius;
            const a = this.angle, r = round.radius + 7 * Math.sin(a * 2.3 + round.shape), x = home.x + Math.cos(a) * r + this.offset[0], z = home.z + Math.sin(a) * r * 0.75 + this.offset[2], first = isNaN(animal.x);
            const high = Math.max(this.game.ground(x, z), 0) + round.above + 2.5 * Math.sin(a * 3 + animal.seed) + this.offset[1];
            animal.y = first ? high : animal.y + clamp((high - animal.y) * 0.5, -3, 3) * dt;
            const heading = first ? Math.PI / 2 : Math.atan2(x - animal.x, z - animal.z), turned = first ? 0 : turn(animal.heading, heading);
            animal.x = x; animal.z = z; animal.heading = heading; animal.speed = this.settings.speed;
            animal.bank = mix(animal.bank, clamp(-turned / Math.max(dt, 0.001) * 0.7, -0.7, 0.7), Math.min(1, dt * 3));
            animal.pitch = -clamp((high - animal.y) * 0.1, -0.3, 0.3);
            animal.model.root.position.set(animal.x, animal.y, animal.z); animal.model.root.rotation.set(animal.pitch, animal.heading, animal.bank, "YXZ");
        }
        /** @param {number} _dt @param {number} t */
        pose(_dt, t) {
            const { lerp: mix, smooth } = InselAdventure.MathUtils, b = this.entity.model.bones, s = this.entity.seed;
            const glide = smooth(0.55, 0.85, Math.sin(t * 0.55 + s)), w = t * 21 + s * 3, up = mix(Math.sin(w) * 0.75 + 0.12, 0.16, glide), tip = mix(Math.sin(w - 0.8) * 0.55, 0.05, glide);
            b[1].rotation.z = up; b[2].rotation.z = tip; b[3].rotation.z = -up; b[4].rotation.z = -tip;
            b[0].position.y = -Math.sin(w) * 0.02 * (1 - glide);
        }
    }

    InselAdventure.AnimalAbilities.Circles = Circles;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = Circles;
    }
})(typeof window !== "undefined" ? window : globalThis);
