/**
 * Insel Adventure - deadwood and windfall.
 *
 * DeadwoodRules decides where trunks lie that fell long ago: always the same
 * ones, because they only depend on the place. StormRules decides when and
 * in which direction a storm brings down a living tree. Both are pure and
 * run without Three.js. create() draws the old trunks around the player.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp;
    const TAU = Math.PI * 2;

    if (typeof require === "function" && !(InselAdventure.WildAbilities && InselAdventure.WildAbilities.OldTrunk)) {
        require("./wilds/trunks.js");
    }
    if (typeof require === "function" && !InselAdventure.GameData.felling) {
        require("./data/felling.js");
    }
    const STORM = InselAdventure.GameData.felling.storm;
    const RULE = InselAdventure.GameData.finds.deadwood, Wilds = InselAdventure.Wilds, { LiesInWoods, LiesUnderPalms, OldTrunk, WitheredCrown } = InselAdventure.WildAbilities;

    class DeadwoodRules {
        /**
         * Trunks lying in the square { x, z, size }. site: forest(x, z) 0..1,
         * palms(x, z) whether palms grow there, height(x, z), and
         * free(x, z, room) whether nothing else is within `room` metres.
         * Returns [{ kind, x, z (root end), y, dir, pitch, scale, length, radius }].
         */
        static plan(square, site) {
            const random = InselAdventure.SeededRandom.source(
                Math.imul(Math.round(square.x) + 7919, 73856093) ^ Math.imul(Math.round(square.z) + 104729, 19349663));
            const wanted = Math.floor(random() * RULE.most), found = [];
            for (let i = 0; i < DeadwoodRules.TRIES && found.length < wanted; i++) {
                const x = square.x + random() * square.size, z = square.z + random() * square.size;
                const dir = random() * TAU, roll = random(), scale = RULE.size[0] + random() * (RULE.size[1] - RULE.size[0]);
                /* Palms fall more rarely than old forest trees. */
                const kind = site.palms(x, z) ? roll > RULE.palms ? null : LiesUnderPalms.kindFor(roll / RULE.palms)
                    : site.forest(x, z) > RULE.forest ? LiesInWoods.kindFor(roll) : null;
                if (!kind) {
                    continue;
                }
                const /** @type {any} */ log = DeadwoodRules.lay(kind, x, z, dir, scale, square, site);
                if (log && found.every(function (other) {
                    return Math.hypot(other.x - log.x, other.z - log.z) > RULE.apart;
                })) {
                    found.push(log);
                }
            }
            return found;
        }
        /** Lay one trunk down, or null if it does not fit. */
        static lay(kind, x, z, dir, scale, square, site) {
            const trunk = Wilds.settings(kind, OldTrunk), length = trunk.length * scale, radius = trunk.radius * scale;
            const dx = Math.sin(dir), dz = Math.cos(dir), ex = x + dx * length, ez = z + dz * length;
            function inside(a, from) {
                return a > from + 2 && a < from + square.size - 2;
            }
            if (!inside(ex, square.x) || !inside(ez, square.z) || !inside(x, square.x) || !inside(z, square.z)) {
                return null;
            }
            const y0 = site.height(x, z), y1 = site.height(ex, ez), steps = Math.ceil(length / 1.2);
            if (Math.abs(y1 - y0) > length * RULE.steep) {
                return null;
            }
            for (let i = 0; i <= steps; i++) {
                const f = i / steps, px = x + dx * length * f, pz = z + dz * length * f;
                /* Neither buried in a hump nor spanning a hollow. */
                if (Math.abs(site.height(px, pz) - mix(y0, y1, f)) > radius * 0.75) {
                    return null;
                }
                if (!site.free(px, pz, radius + (i === 0 ? 0.9 : 0.45))) {
                    return null;
                }
            }
            /* Old trunks have sunk in a little. */
            const sunk = radius * trunk.sunk;
            return { kind: kind, x: x, z: z, y: y0 + sunk, dir: dir, pitch: Math.atan2(y1 - y0, length),
                scale: scale, length: length, radius: radius, ex: ex, ez: ez };
        }
    }
    DeadwoodRules.TRIES = 40;

    class StormRules {
    /** Real seconds until the storm tries to bring down the next tree. */
        static pause(roll) {
            return STORM.pause[0] + roll * (STORM.pause[1] - STORM.pause[0]);
        }
        /** Is the storm strong enough? */
        static rages(weather) {
            return weather.storm > STORM.from.storm && weather.wind > STORM.from.wind;
        }
        /** With the wind, but no two trees quite the same way. */
        static direction(wind, roll) {
            return wind + (roll - 0.5) * STORM.aside;
        }
        /** Struck by lightning rather than blown over? */
        static lightning(roll) {
            return roll < STORM.struck;
        }
        /**
         * May this tree fall that way? It must be big enough and hit nothing in
         * keep: [{ x, z, r }] (player, buildings).
         */
        static mayFall(tree, dir, keep) {
            if (!(tree.height > STORM.height)) {
                return false;
            }
            const dx = Math.sin(dir), dz = Math.cos(dir), length = tree.height * STORM.clear;
            return keep.every(function (k) {
                const along = clamp((k.x - tree.x) * dx + (k.z - tree.z) * dz, 0, length);
                return Math.hypot(tree.x + dx * along - k.x, tree.z + dz * along - k.z) > k.r;
            });
        }
    }
    StormRules.BLOWS = STORM.blows;   // of the axe to cut up what the storm brought down

    /* ---------- Presentation ---------- */

    /**
     * options: models, bark, palmBark (map, bump), leaf, frond ({ geometry, material }),
     * litter(log, its WitheredCrown or null): what a cut crown leaves on the ground, chunks() -> { key: { cx, cz } } loaded squares, size of a square,
     * site (see DeadwoodRules.plan), grid (collisions), distance.
     */
    function create(THREE, options) {
        const MOST = 48, group = new THREE.Group(), squares = {};
        let dirty = true;
        const seen = { x: 1e9, z: 1e9 };
        const sets = {}, crowns = {}, up = new THREE.Euler(0, 0, 0, "YXZ");
        const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), place = new THREE.Vector3(), size = new THREE.Vector3();
        const kinds = Wilds.able(OldTrunk).map(function (/** @type {any} */ one) {
            return one.kind;
        });
        function crownOf(/** @type {string} */ kind) {
            return Wilds.ability(kind, WitheredCrown);
        }
        kinds.forEach(function (/** @type {string} */ kind) {
            const skin = Wilds.settings(kind, OldTrunk).bark === "palm" ? options.palmBark : options.bark, crown = crownOf(kind);
            sets[kind] = instanced(options.models.shape(Wilds.get(kind).models[0]), new THREE.MeshLambertMaterial({ map: skin.map, bumpMap: skin.bump, bumpScale: 3, vertexColors: true }), MOST);
            if (!crown) {
                return;
            }
            const from = crown.settings.of === "fronds" ? options.frond : options.leaf;
            crowns[kind] = { parts: crownParts(kind), mesh: null };
            crowns[kind].mesh = instanced(from.geometry, from.material, MOST * crowns[kind].parts.length);
        });
        function instanced(geometry, material, count) {
            const mesh = new THREE.InstancedMesh(geometry, material, count);
            mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true;
            group.add(mesh);
            return mesh;
        }
        /** Withering leaves at the tip, in the space of the trunk. */
        function crownParts(kind) {
            const long = Wilds.settings(kind, OldTrunk).length, random = InselAdventure.SeededRandom.source(97), parts = [];
            let i, m;
            if (crownOf(kind).settings.of === "fronds") {
                for (i = 0; i < 13; i++) {
                    const yaw = (i / 12 - 0.5) * 4.4, l = 2.3 + random() * 1.1;
                    m = new THREE.Matrix4().compose(new THREE.Vector3(0, 0.02 + random() * 0.12, long - 0.1),
                        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.75 + random() * 0.4, yaw, 0, "YXZ")), new THREE.Vector3(l * 0.42, l, l));
                    parts.push({ matrix: m, color: new THREE.Color([0xe0b48c, 0xe8c48e, 0xcfa878][i % 3]) });
                }
                return parts;
            }
            [[0, 0.75, 1.02, 1.9], [1.35, 0.35, 0.86, 1.35], [-1.3, 0.4, 0.80, 1.25], [0.5, 1.1, 0.88, 1.2]].forEach(function (c, n) {
                m = new THREE.Matrix4().compose(new THREE.Vector3(c[0], c[1], c[2] * long),
                    new THREE.Quaternion().setFromEuler(new THREE.Euler(n, n * 2.1, 0.4)), new THREE.Vector3(c[3], c[3] * 0.72, c[3]));
                parts.push({ matrix: m, color: new THREE.Color([0xd8c987, 0xc9d08c, 0xd9b678, 0xcfd596][n]) });
            });
            return parts;
        }

        function topOf(log) {
            return InselAdventure.trunkTop(log.x, log.y, log.z, log.ex, log.y + Math.tan(log.pitch) * log.length, log.ez, log.radius);
        }
        function drop(key) {
            squares[key].colliders.forEach(function (c) {
                options.grid.remove(c);
            });
            squares[key].logs.forEach(function (log) {
                options.litter(log, null);
            });
            delete squares[key];
            dirty = true;
        }
        function add(key, chunk) {
            const logs = DeadwoodRules.plan({ x: chunk.cx * options.size, z: chunk.cz * options.size, size: options.size }, options.site), colliders = [];
            logs.forEach(function (log) {
                /* A trunk being cut up keeps only its remaining fraction:
                   collider, crown and drawing all follow options.frac. */
                const frac = options.frac ? options.frac(log) : 1;
                const crown = crownOf(log.kind);
                if (frac < 1 && crown) {
                    options.litter(log, crown);
                }
                if (frac <= 0) {
                    return;
                }
                colliders.push(options.grid.addCapsule(log.x, log.z,
                    log.x + (log.ex - log.x) * frac, log.z + (log.ez - log.z) * frac,
                    log.radius * 0.95, { fallen: true, top: topOf(log) }));
                if (frac === 1 && crown && crown.settings.of === "leaves") {
                    colliders.push(options.grid.addShape({ x: log.ex, z: log.ez, r: 1.8 * log.scale, soft: true, fallen: true }));
                }
            });
            squares[key] = { chunk: chunk, logs: logs, colliders: colliders };
            dirty = true;
        }
        function redraw(x, z) {
            const count = {}, crownCount = {}, own = new THREE.Matrix4();
            kinds.forEach(function (/** @type {string} */ kind) {
                count[kind] = 0; crownCount[kind] = 0;
            });
            Object.keys(squares).forEach(function (key) {
                squares[key].logs.forEach(function (log) {
                    const n = count[log.kind];
                    const frac = options.frac ? options.frac(log) : 1;
                    if (frac <= 0 || n >= MOST || Math.hypot(log.x - x, log.z - z) > options.distance) {
                        return;
                    }
                    count[log.kind]++;
                    up.set(-log.pitch, log.dir, 0);
                    /* Shorten along the trunk axis (+Z in trunk space); the
                       crown at the tip goes with the first segment. */
                    matrix.compose(place.set(log.x, log.y, log.z), turn.setFromEuler(up),
                        size.set(log.scale, log.scale, log.scale * frac));
                    sets[log.kind].setMatrixAt(n, matrix);
                    const crown = frac === 1 ? crowns[log.kind] : null;
                    if (crown) {
                        crown.parts.forEach(function (part, i) {
                            const at = crownCount[log.kind] * crown.parts.length + i;
                            crown.mesh.setMatrixAt(at, own.multiplyMatrices(matrix, part.matrix));
                            crown.mesh.setColorAt(at, part.color);
                        });
                    }
                    if (crown) {
                        crownCount[log.kind]++;
                    }
                });
            });
            kinds.forEach(function (/** @type {string} */ kind) {
                show(sets[kind], count[kind]);
                if (crowns[kind]) {
                    show(crowns[kind].mesh, crownCount[kind] * crowns[kind].parts.length);
                }
            });
        }
        function show(mesh, count) {
            mesh.count = count; mesh.visible = count > 0;
            if (!count) {
                return;
            }
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) {
                mesh.instanceColor.needsUpdate = true;
            }
            mesh.computeBoundingSphere();
        }

        return {
            group: group,
            /** Forget every square so colliders and drawings are rebuilt
                (after a trunk was cut shorter). */
            rebuild: function () {
                Object.keys(squares).forEach(drop);
                seen.x = 1e9; seen.z = 1e9;
            },
            /** All trunks known around the player. */
            logs: function () {
                return Object.keys(squares).reduce(function (all, key) {
                    return all.concat(squares[key].logs);
                }, []);
            },
            /** Follow the loaded squares, a new one per call unless `all`. */
            update: function (x, z, all) {
                const chunks = options.chunks(), size = options.size, near = options.distance + size;
                let done = false;
                Object.keys(squares).forEach(function (key) {
                    if (chunks[key] !== squares[key].chunk) {
                        drop(key);
                    }
                });
                Object.keys(chunks).forEach(function (key) {
                    const chunk = chunks[key];
                    if (squares[key] || done && !all || Math.hypot((chunk.cx + 0.5) * size - x, (chunk.cz + 0.5) * size - z) > near) {
                        return;
                    }
                    add(key, chunk);
                    done = true;
                });
                if (!dirty && Math.hypot(seen.x - x, seen.z - z) < 20) {
                    return;
                }
                dirty = false; seen.x = x; seen.z = z;
                redraw(x, z);
            }
        };
    }

    InselAdventure.DeadwoodRules = DeadwoodRules;
    InselAdventure.StormRules = StormRules;
    InselAdventure.Deadwood = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { DeadwoodRules: DeadwoodRules, StormRules: StormRules };
    }
})(typeof window !== "undefined" ? window : globalThis);
