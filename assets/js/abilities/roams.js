/**
 * Insel Adventure - what land animals do all day.
 *
 * Roams: they graze, wander around their home, look up when somebody comes near and run when it
 * gets too close. Nothing here attacks. A Habit is something they do besides, like Drinks; an
 * animal can have several, one at a time.
 *
 * Of the surroundings (this.game) they need player { x, z, speed, noise, wind } and
 * passable(x, z, animal, needs), which says whether it may step there.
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
    /** How it finds its way around what stands in it: data/animals.js. */
    const AROUND = InselAdventure.GameData.animals.around, SNEAKING = InselAdventure.GameData.animals.sneaking;

    /** The same angle between -PI and PI. @param {number} a */
    function wrap(a) {
        return InselAdventure.MathUtils.turn(0, a);
    }
    /** @param {number} v @param {number} least @param {number} most */
    function clamp(v, least, most) {
        return Math.min(most, Math.max(least, v));
    }

    class Roams extends Nature {
        static fields = {
            walk: f.number(0.05, 20), run: f.number(0.1, 40),   // metres per second
            notice: f.metres(0.5, 200),   // it looks up
            flee: f.metres(0.1, 200),     // it runs
            fleeTime: f.optional(f.number(0.5, 60), 2.6),   // seconds, at least
            roam: f.metres(1, 500),       // so far it goes from its home
            turn: f.number(0.1, 20),      // radians per second
            radius: f.metres(0.05, 5),    // the room it needs
            slope: f.number(0, 3),        // steepest ground, metres of rise per metre
            spread: f.optional(f.number(1, 10), 1)   // large ones stand so many times further apart when they come
        };
        /** Seconds until it does something else. */
        timer = 0;
        /** @type {{ x: number, z: number } | null} */
        goal = null;
        /** Steps in a row for which there was no room. */
        stuck = 0;
        /** Where it runs to, radians. */
        flight = 0;
        /** The way around something: where to, radians, and for how many seconds more. */
        detour = { face: 0, left: 0 };
        /** So many seconds more it goes backwards, out of a corner. */
        back = 0;
        /** Its body, if it has one. @type {any} */
        body = null;
        /** What it does besides grazing right now. @type {Habit | null} */
        habit = null;
        /** @type {() => number} */
        random = Math.random;
        /** @type {Habit[]} */
        habits = [];
        /** @param {any} birth */
        born(birth) {
            this.body = this.entity.get(SolidBody);
            const animal = this.entity, random = this.random = birth.random, home = animal.home, spread = 8 * Math.max(1, this.settings.spread), a = random() * TAU, d = random() * 5 + 0.8, self = this;
            animal.x = home.x + Math.cos(a) * d; animal.z = home.z + Math.sin(a) * d;
            animal.heading = random() * TAU; animal.pace = { walk: this.settings.walk, run: this.settings.run };
            this.timer = 2 + random() * 9;
            this.habits = animal.abilities.filter(function (/** @type {any} */ one) {
                return one instanceof Habit;
            });
            animal.on("frightened", function (/** @type {any} */ from) {
                self.startle(from);
            });
            for (let i = 0; i < AROUND.births && !this.settles(); i++) {
                animal.x = animal.herd.home.x + (random() - 0.5) * spread; animal.z = animal.herd.home.z + (random() - 0.5) * spread;
            }
            animal.homeless = !this.settles();
            animal.facing = animal.heading;
        }
        /** @param {number} x @param {number} z @returns {boolean} */
        free(x, z) {
            return this.game.passable(x, z, this.entity, this.settings);
        }
        /** Has it room to come into the world where it is? */
        settles() {
            const animal = this.entity;
            animal.y = this.game.ground(animal.x, animal.z);
            return this.free(animal.x, animal.z) && (!this.body || this.body.room(animal.x, animal.z, animal.heading, true));
        }
        /** May it go to x, z with its whole body, looking to heading? @param {number} x @param {number} z @param {number} heading @returns {boolean} */
        fits(x, z, heading) {
            return this.free(x, z) && (!this.body || this.body.room(x, z, heading));
        }
        /** @param {{ x: number, z: number }} from */
        startle(from) {
            const animal = this.entity;
            if (animal.state === "flee") {
                return;
            }
            animal.state = "flee"; this.timer = this.settings.fleeTime + this.random() * 2.2; this.goal = null; this.habit = null;
            this.flight = Math.atan2(animal.x - from.x, animal.z - from.z) + (this.random() - 0.5) * 0.7;
        }
        /** @param {number} dt @param {number} _t */
        act(dt, _t) {
            const r = this.settings, animal = this.entity, p = this.game.player, dx = p.x - animal.x, dz = p.z - animal.z, d = Math.hypot(dx, dz), self = this;
            /* Runners are heard from afar, someone standing still is hardly noticed. Keeping low
               is quieter (noise, from the stance), and the wind carries the scent: blowing from
               the player to the animal it is noticed sooner, the other way later. */
            const wind = p.wind || { x: 0, z: 0, strength: 0 };
            const scent = d > 0 ? ((animal.x - p.x) * wind.x + (animal.z - p.z) * wind.z) / d : 0;
            const loud = (p.speed > 5 ? 1.3 : p.speed < 0.3 ? 0.6 : 1) * (p.noise == null ? 1 : p.noise) *
                (1 + SNEAKING.scent * wind.strength * scent);
            let want = 0, face = animal.heading, turning = false;
            const calm = d >= r.notice * loud;
            this.timer -= dt;
            if (d < r.flee * loud && animal.state !== "flee") {
                this.startle(p); animal.emit("alarm");
            }
            if (!this.habit && animal.state !== "flee" && animal.state !== "alert") {
                this.habit = this.habits.find(function (one) {
                    return one.wanted(dt, calm) && one.starts(self);
                }) || null;
            }
            if (animal.state === "flee") {
                want = r.run; face = this.flight;
                if (this.timer <= 0) {
                    if (d > r.flee * 1.5) {
                        animal.state = "alert"; this.timer = 1.5 + this.random() * 2;
                    } else {
                        this.timer = 1; this.flight = Math.atan2(-dx, -dz);
                    }
                }
            } else if (!calm) {
                this.habit = null;
                if (animal.state !== "alert") {
                    animal.state = "alert"; this.timer = 2 + this.random() * 3;
                }
                face = Math.atan2(dx, dz);
                /* After a good look it calmly keeps its distance. */
                if (this.timer < 0) {
                    want = r.walk; face += Math.PI + 0.6 * Math.sin(this.timer);
                }
            } else if (this.habit) {
                const now = this.habit.does(this);
                want = now.speed; face = now.face;
            } else if (animal.state === "alert") {
                if (this.timer <= 0) {
                    this.graze();
                }
            } else if (this.goal) {
                const gx = this.goal.x - animal.x, gz = this.goal.z - animal.z;
                want = r.walk; face = Math.atan2(gx, gz);
                if (Math.hypot(gx, gz) < 0.8 || this.timer <= 0) {
                    this.graze();
                }
            } else if (this.timer <= 0) {
                this.wander();
            }

            if (this.detour.left > 0) {
                this.detour.left -= dt; face = this.detour.face;
                /* First it turns, then it goes. */
                if (Math.abs(wrap(face - animal.heading)) > AROUND.turned) {
                    want = 0; turning = true;
                }
            }
            const turn = wrap(face - animal.heading), most = r.turn * (animal.state === "flee" ? 2 : 1) * dt;
            if (want > 0 || turning || (animal.state === "alert" || this.habit) && Math.abs(turn) > 0.08) {
                const next = wrap(animal.heading + clamp(turn, -most, most));
                if (!this.body || this.body.room(animal.x, animal.z, next)) {
                    animal.heading = next;
                } else if (this.detour.left > 0) {
                    this.detour.left = 0; this.back = this.back || AROUND.back;
                }
            }
            animal.speed += clamp(want * (Math.abs(turn) > 1.2 ? 0.35 : 1) - animal.speed, -9 * dt, 7 * dt);
            if (this.back > 0) {
                this.back -= dt; animal.speed = 0; this.backwards(dt);
            } else if (animal.speed > 0.01) {
                this.step(dt);
            }
        }
        /** @param {number} dt */
        step(dt) {
            const animal = this.entity, x = animal.x + Math.sin(animal.heading) * animal.speed * dt, z = animal.z + Math.cos(animal.heading) * animal.speed * dt;
            if (!animal.hindered && this.fits(x, z, animal.heading)) {
                animal.x = x; animal.z = z; this.stuck = 0; return;
            }
            this.stuck++; animal.speed = 0;
            if (this.detour.left > 0 && Math.abs(wrap(this.detour.face - animal.heading)) > AROUND.turned) {
                return;
            }
            /* The nearest free way beside it, further and further to the side. */
            const first = this.stuck % 2 ? 1 : -1, ahead = AROUND.ahead + this.settings.radius;
            for (let i = 1; i <= AROUND.ways; i++) {
                for (const side of [first, -first]) {
                    const off = side * i * Math.PI / AROUND.ways, face = wrap(animal.heading + off);
                    if (this.fits(animal.x + Math.sin(face) * ahead, animal.z + Math.cos(face) * ahead, face)) {
                        this.detour = { face: face, left: Math.abs(off) / this.settings.turn + AROUND.goes };
                        if (animal.state === "flee") {
                            this.flight = face;
                        }
                        return;
                    }
                }
            }
            this.back = AROUND.back;
            if (animal.state !== "flee" && !this.habit) {
                this.graze(AROUND.back);
            }
        }
        /** Out of a corner, tail first. @param {number} dt */
        backwards(dt) {
            const animal = this.entity, way = -this.settings.walk * AROUND.slower, x = animal.x + Math.sin(animal.heading) * way * dt, z = animal.z + Math.cos(animal.heading) * way * dt;
            if (this.fits(x, z, animal.heading)) {
                animal.x = x; animal.z = z; animal.speed = way;
            } else {
                this.back = 0;
            }
        }
        /** @param {number} [time] seconds */
        graze(time) {
            this.entity.state = this.random() < 0.18 ? "rest" : "graze"; this.goal = null; this.habit = null; this.timer = time || 4 + this.random() * 10;
        }
        wander() {
            const a = this.random() * TAU, d = Math.sqrt(this.random()) * this.settings.roam, home = this.entity.home;
            this.goal = { x: home.x + Math.sin(a) * d, z: home.z + Math.cos(a) * d };
            this.entity.state = "walk"; this.timer = 25;
        }
    }

    /** Something an animal that Roams does now and then. It uses the timer of Roams and ends with its graze(). */
    class Habit extends Nature {
    /** Asked while it has nothing else to do: does it want to now? calm: nobody is near. @param {number} _dt @param {boolean} _calm @returns {boolean} */
        wanted(_dt, _calm) {
            return false;
        }
        /** It begins; false when it cannot. @param {Roams} _mind @returns {boolean} */
        starts(_mind) {
            return true;
        }
        /** One step of it: how fast and where to. @param {Roams} _mind @returns {{ speed: number, face: number }} */
        does(_mind) {
            return { speed: 0, face: this.entity.heading };
        }
    }

    /** Goes to a river to drink. A herd only settles where it can; one goes, the others follow. */
    class Drinks extends Habit {
        static fields = { trot: f.number(0.1, 30) };   // metres per second when it is far
        /** Seconds until it is thirsty. */
        thirst = 0;
        /** Its own place at the bank, so that the herd stands side by side. */
        beside = { x: 0, z: 0 };
        /** @param {any} herd */
        founds(herd) {
            herd.drink = herd.game.drinkSpot(herd.home); return !!herd.drink;
        }
        /** @param {any} birth */
        born(birth) {
            const random = birth.random;
            this.thirst = 18 + random() * 55; const bank = random() * TAU;
            this.beside = { x: Math.cos(bank) * (0.8 + random() * 2.2), z: Math.sin(bank) * (0.8 + random() * 2.2) };
        }
        /** @param {any} herd @param {number} _dt */
        together(herd, _dt) {
            if (!herd.list.some(function (/** @type {any} */ a) {
                return a.state === "drinkWalk" || a.state === "drink";
            })) {
                return;
            }
            herd.list.forEach(function (/** @type {any} */ a, /** @type {number} */ i) {
                if (a.state === "graze" || a.state === "rest" || a.state === "walk") {
                    a.get(Drinks).thirst = Math.min(a.get(Drinks).thirst, 0.4 + i * 1.3);
                }
            });
        }
        /** @param {number} dt @param {boolean} calm @override */
        wanted(dt, calm) {
            this.thirst -= dt; return this.thirst <= 0 && calm;
        }
        /** @param {Roams} mind @override */
        starts(mind) {
            this.entity.state = "drinkWalk"; mind.timer = 90; return true;
        }
        /** @param {Roams} mind @override */
        does(mind) {
            const animal = this.entity, drink = animal.herd.drink;
            if (animal.state === "drink") {
                /* Head down at the water, facing it; then back to the grass. */
                if (mind.timer <= 0) {
                    this.thirst = 75 + mind.random() * 80; mind.graze();
                }
                return { speed: 0, face: drink.face };
            }
            const x = drink.x + this.beside.x - animal.x, z = drink.z + this.beside.z - animal.z, far = Math.hypot(x, z);
            /* Somebody else may stand at its place already. */
            if (far < 1.5 || far < AROUND.nearly && mind.stuck) {
                animal.state = "drink"; mind.timer = 7 + mind.random() * 7;
            } else if (mind.timer <= 0 || mind.stuck > 50) {
                this.thirst = 25 + mind.random() * 30; mind.graze();
            }
            /* Trot when the river is far, walk the last stretch. */
            return { speed: far > 17 ? this.settings.trot : animal.pace.walk, face: Math.atan2(x, z) };
        }
    }

    /** The place around which the herd grazes moves slowly over the meadow, so it stays together. */
    class MovesOn extends Nature {
        static fields = { reach: f.metres(1, 500) };   // so far from its home
        /** @param {any} herd */
        founds(herd) {
            herd.anchor = { x: herd.home.x, z: herd.home.z }; herd.movesIn = 10 + herd.random() * 15; return true;
        }
        /** @param {any} herd @param {number} dt */
        together(herd, dt) {
            const random = herd.random, at = herd.anchor, first = herd.list[0].get(Roams);
            if ((herd.movesIn -= dt) <= 0) {
                herd.movesIn = 20 + random() * 25;
                for (let i = 0; i < 6; i++) {
                    const x = herd.home.x + (random() - 0.5) * 2 * this.settings.reach, z = herd.home.z + (random() - 0.5) * 2 * this.settings.reach;
                    if (herd.suits(x, z) && first.free(x, z)) {
                        herd.next = { x: x, z: z }; break;
                    }
                }
            }
            if (!herd.next) {
                return;
            }
            at.x += (herd.next.x - at.x) * Math.min(1, dt * 0.03);
            at.z += (herd.next.z - at.z) * Math.min(1, dt * 0.03);
        }
    }

    Object.assign(InselAdventure.AnimalAbilities, { Roams: Roams, Habit: Habit, Drinks: Drinks, MovesOn: MovesOn });
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.AnimalAbilities;
    }
})(typeof window !== "undefined" ? window : globalThis);
