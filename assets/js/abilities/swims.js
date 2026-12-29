/**
 * Insel Adventure - what sea animals do and how they swim.
 *
 * Swims: they cruise around their home, turn away from shallows, keep their distance from a
 * swimmer and, at most, circle him out of curiosity. Nothing here attacks. Undulates, BeatsWings
 * and Paddles move the bones. Of the surroundings (this.game) they need depth(x, z) and
 * player { x, y, z, swimming }.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    if (typeof require === "function" && !InselAdventure.Animals) {
        require("../animal.js");
    }
    if (typeof require === "function" && !InselAdventure.AnimalAbilities.SolidBody) {
        require("./bodies.js");
    }
    const { Nature, SolidBody } = InselAdventure.AnimalAbilities, f = InselAdventure.fields, TAU = Math.PI * 2;

    /** The same angle between -PI and PI. @param {number} a */
    function wrap(a) {
        return InselAdventure.MathUtils.turn(0, a);
    }
    /** @param {number} v @param {number} least @param {number} most */
    function clamp(v, least, most) {
        return Math.min(most, Math.max(least, v));
    }

    class Swims extends Nature {
        static fields = {
            speed: f.number(0.05, 20), fast: f.number(0.05, 40), turn: f.number(0.05, 10),   // metres and radians per second
            min: f.metres(0.3, 100),     // water it needs
            far: f.metres(1, 1000),      // how far it swims from its home
            orbit: f.metres(0, 30),      // circles a swimmer at that distance, 0 for never
            keep: f.metres(0, 30),       // it never comes closer
            level: f.number(0, 1)        // where it swims, 0 at the surface, 1 at the bottom
        };
        /** To which side it circles. */
        side = 1;
        /** @type {{ x: number, z: number }} */
        goal = { x: 0, z: 0 };
        timer = 0;
        level = this.settings.level;
        /** @type {() => number} */
        random = Math.random;
        /** @param {any} birth */
        born(birth) {
            const random = this.random = birth.random, animal = this.entity;
            animal.x = animal.home.x + (random() - 0.5) * 16; animal.z = animal.home.z + (random() - 0.5) * 16; animal.y = -1.5;
            animal.heading = random() * TAU; animal.speed = this.settings.speed; animal.pace = { walk: this.settings.speed, run: this.settings.fast };
            animal.state = "swim"; this.side = random() < 0.5 ? -1 : 1; this.goal = animal.home;
        }
        /** @param {number} dt @param {number} _t */
        act(dt, _t) {
            const r = this.settings, animal = this.entity, water = this.game.depth, p = this.game.player, random = this.random, dx = p.x - animal.x, dz = p.z - animal.z, d = Math.hypot(dx, dz);
            let want = r.speed;
            const depth = water(animal.x, animal.z);
            this.timer -= dt;
            if (this.timer <= 0 || Math.hypot(this.goal.x - animal.x, this.goal.z - animal.z) < 4) {
                const a = random() * TAU, l = 8 + random() * r.far;
                this.goal = { x: animal.home.x + Math.sin(a) * l, z: animal.home.z + Math.cos(a) * l };
                this.timer = 18 + random() * 16; this.level = clamp(r.level + (random() - 0.5) * 0.8, 0.12, 0.9);
            }
            let face = Math.atan2(this.goal.x - animal.x, this.goal.z - animal.z), high = -depth * this.level;
            if (p.swimming && d < 32) {
                if (d < r.keep) {
                    face = Math.atan2(-dx, -dz); want = r.fast;
                } else if (r.orbit) {
                    /* Circles the swimmer, never closer than its distance. */
                    face = Math.atan2(dx, dz) + this.side * clamp(Math.PI / 2 + (r.orbit - d) * 0.16, 0.35, 2.4);
                    high = clamp(p.y - 0.2, -depth + 0.7, -0.75);
                }
            }
            /* Turn away from shallows before the belly touches ground. */
            function ahead(/** @type {number} */ turned, /** @type {number} */ far) {
                return water(animal.x + Math.sin(animal.heading + turned) * far, animal.z + Math.cos(animal.heading + turned) * far);
            }
            const shallow = ahead(0, 5) < r.min;
            if (shallow) {
                face = animal.heading + (ahead(0.9, 6) > ahead(-0.9, 6) ? 1.6 : -1.6);
            }
            const turn = clamp(wrap(face - animal.heading) * 1.5, -r.turn, r.turn) * (shallow ? 2 : 1);
            animal.heading = wrap(animal.heading + turn * dt);
            animal.bank += (turn * 0.5 - animal.bank) * Math.min(1, dt * 2);
            animal.speed += (want - animal.speed) * Math.min(1, dt * 1.2);
            const nx = animal.x + Math.sin(animal.heading) * animal.speed * dt, nz = animal.z + Math.cos(animal.heading) * animal.speed * dt;
            const body = animal.get(SolidBody);
            if (body && !body.room(nx, nz, animal.heading)) {
                /* Somebody swims there: aside. */
                animal.heading = wrap(animal.heading + this.side * r.turn * dt);
            } else if (water(nx, nz) > Math.min(r.min * 0.6, depth)) {
                animal.x = nx; animal.z = nz;
            }
            high = clamp(high, -depth + 0.6, -0.55);
            const rise = clamp((high - animal.y) * 0.5, -0.5, 0.5);
            animal.y = clamp(animal.y + rise * dt, -depth + 0.4, -0.4);
            animal.pitch += (rise / animal.speed * 0.7 - animal.pitch) * Math.min(1, dt * 1.5);
        }
    }

    /** Moves the bones of something that swims, faster when it is faster. */
    class SwimStroke extends Nature {
        static fields = { leans: f.number(0, 2) };   // how much it leans into a turn
        phase = 0;
        /** @param {any} birth */
        born(birth) {
            this.phase = birth.random();
        }
        /** @param {number} dt @param {number} t */
        pose(dt, t) {
            const animal = this.entity, root = animal.model.root;
            this.phase += dt * animal.speed / animal.pace.walk;
            root.position.set(animal.x, animal.y, animal.z);
            root.rotation.set(-animal.pitch, animal.heading, -animal.bank * this.settings.leans, "YXZ");
            this.stroke(animal.model.bones, t);
        }
        /** @param {any} _bones @param {number} _t */
        stroke(_bones, _t) {}
    }
    /** From head to tail fin, side to side. */
    class Undulates extends SwimStroke {
    /** @param {any} bones @param {number} _t @override */
        stroke(bones, _t) {
            for (let i = 0; i < 5; i++) {
                bones[i].rotation.y = (i ? 0.055 + i * 0.045 : 0.05) * Math.sin(this.phase * 4.6 - i * 0.95) + (i ? -this.entity.bank * 0.22 : 0);
            }
        }
    }
    /** With two wide wings, and glides in between. */
    class BeatsWings extends SwimStroke {
    /** @param {any} bones @param {number} t @override */
        stroke(bones, t) {
            const w = this.phase * 1.7, glide = InselAdventure.MathUtils.smooth(-0.3, 0.4, Math.sin(t * 0.21 + this.entity.seed));
            bones[0].position.y = -0.06 * Math.sin(w) * glide;
            bones[1].rotation.z = 0.08 + 0.36 * Math.sin(w) * glide; bones[2].rotation.z = 0.10 + 0.45 * Math.sin(w - 0.9) * glide; bones[3].rotation.z = -bones[1].rotation.z; bones[4].rotation.z = -bones[2].rotation.z;
        }
    }
    /** With four flippers. */
    class Paddles extends SwimStroke {
    /** @param {any} bones @param {number} t @override */
        stroke(bones, t) {
            const animal = this.entity, w = this.phase * 2.1, s = Math.sin(w), c = Math.cos(w);
            bones[1].rotation.set(0.25 * c, 0.24 * c - 0.05, 0.50 * s); bones[2].rotation.set(0.25 * c, -0.24 * c + 0.05, -0.50 * s);
            bones[3].rotation.y = 0.25 * Math.sin(w * 0.5); bones[4].rotation.y = 0.25 * Math.sin(w * 0.5); bones[5].rotation.x = 0.10 * Math.sin(t * 0.8 + animal.seed); bones[5].rotation.y = -animal.bank * 0.5;
            animal.model.body.position.y = 0.03 * s;
        }
    }

    Object.assign(InselAdventure.AnimalAbilities, { Swims: Swims, SwimStroke: SwimStroke, Undulates: Undulates, BeatsWings: BeatsWings, Paddles: Paddles });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.AnimalAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
