/** Insel Adventure - small birds that circle high over the player by day (Overhead in abilities/swarms.js). */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** game: { scene, models, random, isNight(), chirp() }. @param {any} game */
    function create(game) {
        const { Overhead, between } = InselAdventure.AnimalAbilities, random = game.random;
        const flocks = InselAdventure.Animals.able(Overhead).map(function (/** @type {any} */ one) {
            const set = one.ability.settings, birds = [];
            for (let i = 0; i < set.number; i++) {
                const body = game.models.file(InselAdventure.Animals.get(one.kind).model).clone(true);
                game.scene.add(body);
                birds.push({ body: body, left: body.getObjectByName("wing-left"), right: body.getObjectByName("wing-right"),
                    radius: between(set.radius, random()), above: between(set.above, random()), rounds: between(set.rounds, random()), phase: random() * 9 });
            }
            return { set: set, birds: birds, wait: 4 };
        });
        return {
            /** @param {number} t @param {{ px: number, py: number, pz: number }} at */
            fly: function (t, at) {
                const night = game.isNight();
                flocks.forEach(function (/** @type {any} */ flock) {
                    flock.birds.forEach(function (/** @type {any} */ b) {
                        const a = t * b.rounds * Math.PI * 2 + b.phase, flap = Math.sin(t * 9 + b.phase * 3) * 0.65;
                        b.body.position.set(at.px + Math.cos(a) * b.radius, at.py + b.above + Math.sin(t * 0.8 + b.phase) * 1.8, at.pz + Math.sin(a) * b.radius);
                        b.body.rotation.y = -a;
                        b.left.rotation.z = flap; b.right.rotation.z = -flap;
                        b.body.visible = !night;
                    });
                });
            },
            /** @param {number} dt */
            sing: function (dt) {
                flocks.forEach(function (/** @type {any} */ flock) {
                    if ((flock.wait -= dt) > 0) {
                        return;
                    }
                    flock.wait = between(flock.set.chirp, Math.random());
                    if (!game.isNight()) {
                        game.chirp();
                    }
                });
            }
        };
    }

    InselAdventure.Songbirds = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
