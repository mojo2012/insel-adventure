/**
 * Insel Adventure - what stays on the ground when a lying tree is cut up.
 *
 * With the first cut the crown comes off the trunk: boughs with their leaves
 * (palms: whole fronds) lie where it was, with loose leaves between them, and
 * every cut leaves wood chips behind. All of it follows from the tree, so
 * nothing is saved; it withers and thins out until the tree has grown back.
 *
 * LitterRules decides what lies where (no DOM, tested in node), FellingLitter
 * draws it.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const REGROWN = 72;   // hours until the tree stands again

    function mix(a, b, f) {
        return a + (b - a) * f;
    }
    function clamp(v, low, high) {
        return Math.max(low, Math.min(high, v));
    }

    const LitterRules = {
    /** 0 = just cut, 1 = dry and brown. */
        dryness: function (hours) {
            return clamp((hours - 6) / 42, 0, 1);
        },
        /** Share of the pieces still there: all of them at first, few before the tree is back. */
        amount: function (hours) {
            return clamp(1 - (hours - 40) / (REGROWN - 40) * 0.7, 0.3, 1);
        },
        /** Colour factors for withering leaves. */
        tint: function (hours) {
            const dry = LitterRules.dryness(hours);
            return [mix(1, 1.5, dry), mix(1, 0.92, dry), mix(1, 0.72, dry)];
        },
        /**
         * tree: { kind ("palm" | "leafy" | "pine"), length (of the trunk), crown (radius),
         * leaf (length of a frond), total, left (pieces of trunk), random() }.
         * Places are along the trunk (from its cut end) and beside it, in metres.
         */
        plan: function (tree) {
            const random = tree.random, boughs = [], leaves = [], chips = [];
            let i;
            if (!(tree.left < tree.total)) {
                return { boughs: boughs, leaves: leaves, chips: chips };
            }
            const palm = tree.kind === "palm", crown = clamp(tree.crown, 0.5, 9), L = tree.length;
            const count = palm ? 15 : Math.round(clamp(4 + crown * 1.9, 5, 18));
            for (i = 0; i < count; i++) {
                /* Palms carry everything at the tip, pines nearly down to the foot. */
                const along = palm ? L + (random() - 0.5) * 2.4 : L * mix(tree.kind === "pine" ? 0.35 : 0.55, 1.08, (i + random()) / count);
                const hand = i % 2 ? 1 : -1, out = palm ? random() * 1.1 : 0.3 + random() * crown * 0.5;
                const turn = palm ? hand * mix(0.1, 2.9, (i * 7 % count + random()) / count) : hand * (0.5 + random() * 1.1);
                boughs.push({ along: along, side: hand * out, turn: turn, lift: 0.04 + random() * 0.10 + (palm ? i * 0.012 : 0),
                    length: palm ? tree.leaf * (0.95 + random() * 0.25) : clamp(crown * (0.55 + random() * 0.35), 0.8, 2.6), bare: !palm && i % 5 === 4 });
            }
            const patches = palm ? 0 : Math.round(clamp(crown * 2.2, 3, 14));   // fronds stay whole
            for (i = 0; i < patches; i++) {
                leaves.push({ along: L * mix(0.5, 1.12, random()), side: (random() - 0.5) * 1.7 * crown, turn: random() * 6.283, size: 0.8 + random() * 0.7 });
            }
            for (i = tree.left; i < tree.total; i++) {
                chips.push({ along: L * i / tree.total, side: (random() - 0.5) * 0.3, turn: random() * 6.283, size: 0.45 + tree.radius * 1.2 });
            }
            return { boughs: boughs, leaves: leaves, chips: chips };
        }
    };

    /**
     * options: shapes (the objects of parts/litter: leaves, chips, and twigs along a bough of length 1 that lies along +z), scene, height(x, z), hours(), distance, clearings(x, z, r) (nothing lies there),
     * part(name) -> geometry, material(name) of tree parts.
     */
    function create(THREE, options) {
        const places = new Map(), up = new THREE.Vector3(), side = new THREE.Vector3(), ahead = new THREE.Vector3();
        const loose = {
            leaves: { geometry: options.shapes.leaves },
            chips: { geometry: options.shapes.chips }
        };
        function shapeOf(name) {
            /* Willows have twigs over the full height of their picture, the others over half of it. */
            if (name.indexOf("twigs:") === 0) {
                return options.shapes[/Willow/.test(name) ? "twigs-birch" : "twigs"];
            }
            return options.part(name);
        }
        Object.keys(loose).forEach(function (name) {
            loose[name].material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
        });

        /** Frame on the ground: +Z along yaw for length metres, +Y away from the ground. */
        function lay(x, z, yaw, length, lift) {
            const dx = Math.sin(yaw), dz = Math.cos(yaw), y = options.height(x, z), e = 0.4;
            ahead.set(dx * length, options.height(x + dx * length, z + dz * length) - y, dz * length).normalize();
            side.set(dz * e * 2, options.height(x + dz * e, z - dx * e) - options.height(x - dz * e, z + dx * e), -dx * e * 2).normalize();
            up.crossVectors(ahead, side).normalize();
            side.crossVectors(up, ahead);
            return new THREE.Matrix4().makeBasis(side, up, ahead).setPosition(x, y + lift, z);
        }
        const tipOver = new THREE.Matrix4().makeRotationX(Math.PI / 2), frondDown = new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.2);
        function scaled(x, y, z) {
            return new THREE.Matrix4().makeScale(x, y, z);
        }

        function build(place) {
            const tree = place.tree, hours = Math.max(0, options.hours() - tree.since), sets = {};
            const plan = LitterRules.plan(Object.assign({ random: InselAdventure.SeededRandom.source(tree.seed) }, tree));
            const dx = Math.sin(tree.dir), dz = Math.cos(tree.dir), rate = LitterRules.tint(hours), share = LitterRules.amount(hours);
            const clearings = options.clearings(tree.x + dx * tree.length * 0.7, tree.z + dz * tree.length * 0.7, tree.length + tree.crown);
            const leafColor = new THREE.Color(tree.leafColor), dry = LitterRules.dryness(hours);
            /* Lying flat they catch more light than in the crown. */
            leafColor.multiplyScalar(0.8);
            leafColor.r *= rate[0]; leafColor.g *= rate[1]; leafColor.b *= rate[2];
            const limbColor = new THREE.Color(tree.limbColor), plain = new THREE.Color(1, 1, 1), looseColor = new THREE.Color(1 + dry * 0.7, 1 - dry * 0.1, 1 - dry * 0.1);
            function put(name, matrix, color) {
                const set = sets[name] = sets[name] || { m: [], c: [] };
                set.m.push(matrix); set.c.push(color);
            }
            function each(list, some, draw) {
                list.slice(0, Math.ceil(list.length * some)).forEach(function (p) {
                    const x = tree.x + dx * p.along + dz * p.side, z = tree.z + dz * p.along - dx * p.side;
                    if (clearings.some(function (c) {
                        return c.covers ? c.covers(x, z) : Math.hypot(c.x - x, c.z - z) < c.r + 0.3;
                    })) {
                        return;
                    }
                    draw(p, x, z);
                });
            }
            each(plan.boughs, share, function (p, x, z) {
                const l = p.length, at = lay(x, z, tree.dir + p.turn, l * 0.75, p.lift);
                if (tree.kind === "palm") {
                    /* They fell every which way: the middle lies about where the crown was. */
                    at.multiply(new THREE.Matrix4().makeTranslation(0, 0, -l * 0.22));
                    put(tree.leafPart, at.multiply(frondDown).multiply(scaled(l * 0.46, l, l * 0.25)), leafColor);
                    return;
                }
                if (tree.boughs) {   // whole ones, made for this
                    const own = tree.boughs[p.side > 0 ? 0 : tree.boughs.length - 1];
                    at.multiply(scaled(l, l, l));
                    put(own.limb, at, limbColor);
                    if (!p.bare) {
                        put(own.leaf, at, leafColor);
                    }
                    return;
                }
                if (tree.limbPart) {
                    put(tree.limbPart, at.clone().multiply(tipOver).multiply(scaled(l * 0.24, l, l * 0.17)), limbColor);
                }
                if (p.bare) {
                    return;
                }
                if (tree.kind === "pine") {
                    put(tree.leafPart, at.multiply(new THREE.Matrix4().makeTranslation(0, 0.05, l * 0.15)).multiply(tipOver).multiply(scaled(l * 0.34, l * 0.95, l * 0.14)), leafColor);
                    return;
                }
                put("twigs:" + tree.leafPart, at.multiply(scaled(p.side > 0 ? l : -l, l * 0.8, l)), leafColor);
            });
            if (tree.kind !== "pine") {
                each(plan.leaves, share, function (p, x, z) {
                    put("leaves", lay(x, z, p.turn, 0.8, 0.01).multiply(scaled(p.size, 1, p.size)), looseColor);
                });
            }
            each(plan.chips, 1, function (p, x, z) {
                put("chips", lay(x, z, p.turn, 0.6, 0.01).multiply(scaled(p.size, 1, p.size)), plain);
            });
            Object.keys(sets).forEach(function (name) {
                const own = loose[name], set = sets[name];
                const mesh = new THREE.InstancedMesh(own ? own.geometry : shapeOf(name), own ? own.material : options.material(name.replace("twigs:", "")), set.m.length);
                set.m.forEach(function (m, i) {
                    mesh.setMatrixAt(i, m); mesh.setColorAt(i, set.c[i]);
                });
                mesh.castShadow = !own; mesh.receiveShadow = true;
                mesh.name = "litter:" + name;
                place.group.add(mesh);
            });
        }
        function empty(place) {
            place.group.children.slice().forEach(function (mesh) {
                place.group.remove(mesh); mesh.dispose();
            });   // the shapes are shared
        }
        /** Changes when it has to be laid out anew: it withers, or something was built there. */
        function state(place) {
            const tree = place.tree, reach = tree.length + tree.crown;
            return Math.floor((options.hours() - tree.since) / 6) + ":" + options.clearings(tree.x, tree.z, reach).length;
        }
        function hide(key) {
            const place = places.get(key);
            if (!place) {
                return;
            }
            empty(place);
            options.scene.remove(place.group);
            places.delete(key);
        }
        return {
            places: places, hide: hide,
            /** tree: as for LitterRules.plan, and x, z (cut end), dir, seed, since (hour), leafPart, limbPart, leafColor, limbColor; boughs: [{ limb, leaf }] instead of these parts. */
            show: function (key, tree) {
                hide(key);
                if (!(tree.left < tree.total)) {
                    return;
                }
                const /** @type {any} */ place = { tree: tree, group: new THREE.Group(), state: null };
                place.group.name = "felling litter";
                options.scene.add(place.group);
                places.set(key, place);
                place.state = state(place);
                build(place);
            },
            update: function (x, z) {
                places.forEach(function (place) {
                    place.group.visible = Math.hypot(place.tree.x - x, place.tree.z - z) < options.distance + place.tree.length;
                    if (!place.group.visible) {
                        return;
                    }
                    const now = state(place);
                    if (now === place.state) {
                        return;
                    }
                    place.state = now;
                    empty(place);
                    build(place);
                });
            }
        };
    }

    InselAdventure.LitterRules = LitterRules;
    InselAdventure.FellingLitter = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { LitterRules: LitterRules };
    }
})(typeof window !== "undefined" ? window : globalThis);
