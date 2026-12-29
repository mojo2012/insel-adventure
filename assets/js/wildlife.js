/**
 * Insel Adventure - the herds around the player.
 *
 * Fills the surroundings of the player with animals that fit the land and the sea there, lets
 * them act and takes them away when he has gone. What they are and do is in the classes of
 * animals/ and their abilities; this file knows none by name.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const source = InselAdventure.SeededRandom.source, Animals = InselAdventure.Animals;
    const { HasOwnPlace, Herd, LeavesCarcass, LivesInSea, LivesOnLand, SolidBody, Voice } = InselAdventure.AnimalAbilities;
    const ANIMALS = InselAdventure.GameData.animals, CELL = ANIMALS.onLand.square, SEA_CELL = ANIMALS.inSea.square, SHOW = 125, DROP = 165, NEAR = 60;

    /** The seed of a square of the map. @param {number} i @param {number} k @param {number} a @param {number} b */
    function seedOf(i, k, a, b) {
        return Math.imul(i + 4000, a) ^ Math.imul(k + 4000, b);
    }

    /**
     * o: { ground(x, z), depth(x, z), spot(x, z) -> { height, slope, shore, forest, water, river,
     * moisture }, passable(x, z, animal, needs { radius, slope }), solids(x, z, reach) -> what is solid there, homes: [{ kind, x, z, count }],
     * drinkSpot(home) -> { x, z, face } at the bank or null, play(notes, distance), onSee(ability),
     * missing(key) animals taken from a herd, quality, models }.
     * @param {any} THREE @param {any} o
     */
    function create(THREE, o) {
        const low = o.quality === "low", models = InselAdventure.AnimalModels.create(THREE, { low: low, models: o.models }), group = new THREE.Group();
        let checked = 0;
        const most = low ? 14 : 26;
        const /** @type {Record<string, any>} */ herds = {}, /** @type {Set<string>} */ noted = new Set();
        group.name = "wildlife";
        /** What the abilities of the animals find in this.game. */
        const game = {
            player: { x: 0, z: 0, y: 0, speed: 0, swimming: false },
            ground: o.ground, depth: o.depth, passable: o.passable, solids: o.solids, bodies: bodies, drinkSpot: o.drinkSpot || function () {
                return null;
            }, play: o.play || function () {},
            /** Seen for the first time since the game began. @param {any} ability Noted */
            noted: function (ability) {
                if (!noted.has(ability.entity.kind)) {
                    noted.add(ability.entity.kind); if (o.onSee) {
                        o.onSee(ability);
                    }
                }
            }
        };
        const world = { game: game };
        /**
         * Calls visit for every part of the bodies near x, z.
         * @param {number} x @param {number} z @param {(part: any) => void} visit @param {any} [except] this animal not @param {number} [reach] metres
         */
        function bodies(x, z, visit, except, reach) {
            Object.keys(herds).forEach(function (key) {
                herds[key].list.forEach(function (/** @type {any} */ a) {
                    const body = a !== except && !a.dead && a.get(SolidBody);
                    if (body && Math.hypot(a.x - x, a.z - z) < body.length + (reach || 1)) {
                        body.now.forEach(visit);
                    }
                });
            });
        }

        /** @param {string} key @param {string} kind @param {{ x: number, z: number }} home @param {number} seed @param {number} [count] */
        function spawn(key, kind, home, seed, count) {
            const Kind = Animals.get(kind), random = source(seed), own = Animals.ability(kind, HasOwnPlace);
            const /** @type {any} */ herd = herds[key] = { key: key, kind: kind, home: home, anchor: home, list: [], random: random, game: game, scared: null,
                suits: function (/** @type {number} */ x, /** @type {number} */ z) {
                    return !own || own.suits(o.spot(x, z));
                } };
            const many = (count || Animals.ability(kind, Herd).many(random)) - (o.missing ? o.missing(key) : 0);
            if (!Kind.abilities.every(function (/** @type {any} */ ability) {
                return !ability.founds || ability.founds(herd);
            })) {
                return;
            }
            for (let i = 0; i < many; i++) {
                add(herd, Kind, { i: i, n: many, random: random });
            }
        }
        /** @param {any} herd @param {any} Kind @param {{ i: number, n: number, random: () => number }} birth */
        function add(herd, Kind, birth) {
            const animal = new Kind(world, { x: herd.home.x, z: herd.home.z, herd: herd });
            animal.seed = birth.random() * 20;
            animal.abilities.forEach(function (/** @type {any} */ ability) {
                if (ability.born) {
                    ability.born(birth);
                }
            });
            if (animal.homeless) {
                return;
            }
            animal.on("alarm", function () {
                herd.scared = animal;
            });
            animal.model = models.make(Kind.model, animal);
            animal.model.root.visible = false;
            group.add(animal.model.root); herd.list.push(animal);
        }
        /** @param {any} animal */
        function vanish(animal) {
            group.remove(animal.model.root); animal.model.mesh.skeleton.dispose();
        }
        /** @param {string} key */
        function drop(key) {
            herds[key].list.forEach(vanish); delete herds[key];
        }

        /** Homes around the player: fixed ones and those the land offers. all: at once, else one herd at a time. @param {number} x @param {number} z @param {boolean} all */
        function populate(x, z, all) {
            const wanted = /** @type {{ key: string, kind: string, x: number, z: number, seed: number, count?: number, first?: boolean }[]} */ ([]);
            let i, k, count = 0;
            function near(/** @type {number} */ px, /** @type {number} */ pz) {
                return Math.hypot(px - x, pz - z) <= SHOW;
            }
            o.homes.forEach(function (/** @type {any} */ h, /** @type {number} */ n) {
                if (near(h.x, h.z)) {
                    wanted.push({ key: "home" + n, kind: h.kind, x: h.x, z: h.z, seed: n * 911 + 5, count: h.count });
                }
            });
            let ci = Math.floor(x / CELL), ck = Math.floor(z / CELL);
            for (i = ci - 1; i <= ci + 1; i++) {
                for (k = ck - 1; k <= ck + 1; k++) {
                    onLand(i, k);
                }
            }
            ci = Math.floor(x / SEA_CELL); ck = Math.floor(z / SEA_CELL);
            for (i = ci - 1; i <= ci + 1; i++) {
                for (k = ck - 1; k <= ck + 1; k++) {
                    inSea(i, k);
                }
            }
            function onLand(/** @type {number} */ i, /** @type {number} */ k) {
                const seed = seedOf(i, k, 73856093, 19349663), random = source(seed), px = (i + 0.15 + random() * 0.7) * CELL, pz = (k + 0.15 + random() * 0.7) * CELL, roll = random();
                const spot = o.spot(px, pz), kind = LivesOnLand.at(spot, roll);
                /* The point of the square decides for most animals; some have places of their own, which count
                   by where they are, so that such a herd still comes when the player stands far from the point. */
                if (kind && near(px, pz)) {
                    wanted.push({ key: "l" + i + "," + k, kind: kind, x: px, z: pz, seed: seed });
                }
                const square = { x: px, z: pz, spot: spot, random: random, near: near, look: o.spot, any: function () {
                    return { x: (i + 0.12 + random() * 0.76) * CELL, z: (k + 0.12 + random() * 0.76) * CELL };
                } };
                Animals.able(HasOwnPlace).forEach(function (/** @type {any} */ one) {
                    const place = one.ability.place(square), set = one.ability.settings;
                    if (place) {
                        wanted.push({ key: set.mark + i + "," + k, kind: one.kind, x: place.x, z: place.z, seed: seed + set.seed, first: set.first });
                    }
                });
            }
            function inSea(/** @type {number} */ i, /** @type {number} */ k) {
                const seed = seedOf(i, k, 83492791, 15485863), random = source(seed), px = (i + 0.2 + random() * 0.6) * SEA_CELL, pz = (k + 0.2 + random() * 0.6) * SEA_CELL, roll = random(), deep = o.depth(px, pz);
                if (deep < ANIMALS.inSea.depth || o.spot(px, pz).shore > 0 || !near(px, pz)) {
                    return;
                }
                const kind = LivesInSea.at(deep, roll);
                if (kind) {
                    wanted.push({ key: "s" + i + "," + k, kind: kind, x: px, z: pz, seed: seed });
                }
            }
            Object.keys(herds).forEach(function (key) {
                const h = herds[key], close = h.list.some(function (/** @type {any} */ a) {
                    return Math.hypot(a.x - x, a.z - z) < DROP;
                });
                if (Math.hypot(h.home.x - x, h.home.z - z) > DROP && !close) {
                    drop(key);
                } else {
                    count += h.list.length;
                }
            });
            /* Those that come first fill the place, even when it is full of others already: a herd of
               horses must not stay away from the meadow the player went to for it. */
            wanted.sort(function (a, b) {
                return +!!b.first - +!!a.first;
            });
            wanted.some(function (one) {
                if (herds[one.key] || count >= most && !one.first) {
                    return false;
                }
                spawn(one.key, one.kind, { x: one.x, z: one.z }, one.seed, one.count); count += herds[one.key].list.length;
                /* One herd at a time keeps the frame rate even. */
                return !all;
            });
        }

        /** @param {any} a @param {number} dt @param {number} t */
        function live(a, dt, t) {
            const player = game.player, root = a.model.root, Kind = a.constructor;
            if (!a.dead) {
                a.abilities.forEach(function (/** @type {any} */ ability) {
                    if (ability.act) {
                        ability.act(dt, t);
                    }
                });
            }
            a.away = Math.hypot(a.x - player.x, a.z - player.z);
            root.visible = a.away < Kind.seen;
            if (!root.visible) {
                return;
            }
            a.model.mesh.castShadow = a.away < NEAR;
            if (a.dead) {
                a.get(LeavesCarcass).lie(dt); return;
            }
            /* Far away every other picture is enough. */
            a.wait = (a.wait || 0) + dt;
            if (a.away > NEAR && (a.skip = !a.skip)) {
                return;
            }
            a.abilities.forEach(function (/** @type {any} */ ability) {
                if (ability.pose) {
                    ability.pose(a.wait, t);
                }
            });
            a.wait = 0;
            a.model.look(a.away);
        }

        return {
            group: group, herds: herds, bodies: bodies,
            /** @returns {any[]} */
            list: function () {
                return Object.keys(herds).reduce(function (/** @type {any[]} */ l, k) {
                    return l.concat(herds[k].list);
                }, []);
            },
            /** Sculpts all kinds while the game loads. */
            prepare: function () {
                Animals.able(Herd).forEach(function (/** @type {any} */ one) {
                    models.build(Animals.get(one.kind).model);
                });
            },
            /** One animal of every kind, in no herd: to prepare the graphics. */
            samples: function () {
                return Animals.able(Herd).map(function (/** @type {any} */ one) {
                    return models.make(Animals.get(one.kind).model, { size: 1, male: true }).root;
                });
            },
            populate: populate,
            /** An animal dies; it stays where it is until it is removed. @param {any} a */
            fell: function (a) {
                a.dead = true; a.speed = 0; if (a.has(Voice)) {
                    a.get(Voice).cry(0);
                }
            },
            /** @param {any} a */
            remove: function (a) {
                const list = a.herd.list, i = list.indexOf(a);
                a.dead = true;
                if (i < 0) {
                    return;
                }
                list.splice(i, 1); vanish(a);
            },
            /** Whatever lives within r of a point runs from there, with its herd. @param {number} x @param {number} z @param {number} r */
            scare: function (x, z, r) {
                Object.keys(herds).forEach(function (key) {
                    const list = herds[key].list.filter(function (/** @type {any} */ a) {
                        return !a.dead;
                    });
                    if (list.some(function (/** @type {any} */ a) {
                        return Math.hypot(a.x - x, a.z - z) < r;
                    })) {
                        list.forEach(function (/** @type {any} */ a) {
                            a.frighten({ x: x, z: z });
                        });
                    }
                });
            },
            reset: function () {
                Object.keys(herds).forEach(drop); checked = 0; noted.clear();
            },
            /** player: { x, y, z, speed, swimming, noise } @param {number} dt @param {number} t @param {any} player */
            update: function (dt, t, player) {
                dt = Math.min(dt, 0.1);
                Object.assign(game.player, player);
                checked -= dt;
                if (checked <= 0) {
                    checked = 0.7; populate(player.x, player.z, false);
                }
                Object.keys(herds).forEach(function (key) {
                    const herd = herds[key], first = herd.list[0];
                    if (first) {
                        first.abilities.forEach(function (/** @type {any} */ ability) {
                            if (ability.together) {
                                ability.together(herd, dt);
                            }
                        });
                    }
                    herd.scared = null;
                    herd.list.forEach(function (/** @type {any} */ a) {
                        live(a, dt, t);
                    });
                    /* One runs, all run. */
                    const scared = herd.scared;
                    if (!scared) {
                        return;
                    }
                    herd.list.forEach(function (/** @type {any} */ a) {
                        if (a !== scared && !a.dead) {
                            a.frighten(player);
                        }
                    });
                    if (scared.has(Voice)) {
                        scared.get(Voice).cry(scared.away);
                    }
                });
            }
        };
    }

    InselAdventure.Wildlife = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
