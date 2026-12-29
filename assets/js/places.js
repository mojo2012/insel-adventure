/**
 * Insel Adventure - the places on the island: caves, mine, finds.
 *
 * Builds what stands at the sites TerrainPlaces has chosen, answers questions
 * about walking in there, tells the ground shader where to leave the doors
 * open and shows the finds that have not been taken yet.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp;
    const Parts = InselAdventure.PlaceParts;
    /* The drawn rock is coarser than the cave's formula: a camera closer than this looks through it. */
    const CLEAR = 0.32;
    const CaveField = InselAdventure.Interiors.CaveField, SolidBoxes = InselAdventure.Interiors.SolidBoxes, RelicLog = InselAdventure.RelicLog;

    const CAVES = ["", "crack", "tomb", "pool"];   // plan by index of the hidden caves


    /* ---------- The whole ---------- */
    /**
     * o: { terrain, scenes (files of assets/scenes by place), models (ModelStore), nature, sandMap, mossTop, quality, ground(x, z),
     * shrubGeometry, doors (uniform for the ground shader),
     * tree: { geo, bark, leaves(colour), wind(material, strength, height) },
     * wind(): { blow, x, z } strength and direction right now }.
     */
    function create(THREE, o) {
        const terrain = o.terrain, group = new THREE.Group(), boxes = new SolidBoxes(), log = new RelicLog();
        const mats = Parts.materials(THREE, o.nature, o.mossTop, o.sandMap), low = o.quality === "low", caves = [], finds = [], doors = [];
        mats.leather = new THREE.MeshStandardMaterial({ color: 0x4a2a18, roughness: 0.8, vertexColors: true });
        mats.pages = new THREE.MeshStandardMaterial({ color: 0xcdbb90, roughness: 0.95, vertexColors: true });
        mats.clay2 = mats.clay;
        mats.quartz = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.1, emissive: 0x6a5a98, emissiveIntensity: 0.10, flatShading: true });
        mats.basalt = o.nature.rockMaterial(0x6a625a, o.mossTop, { object: false, mossScale: 0.55, lichenScale: 0.7 }); mats.basalt.vertexColors = true;
        mats.mossy = o.nature.rockMaterial(0x9c957f, null, { object: false, mossScale: 0.62, lichenScale: 0.8 }); mats.mossy.vertexColors = true;
        mats.silk = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });
        mats.shimmer = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.1, emissive: 0x3f7a58, emissiveIntensity: 0.16, flatShading: true });
        mats.gills = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0x4f9a3c, emissiveIntensity: 0.35 });
        mats.fungus = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: 0x4f9a3c, emissiveIntensity: 0.05 });
        mats.gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2 });
        mats.ember = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xff3600, emissiveIntensity: 0.75, side: THREE.DoubleSide });
        group.name = "places";
        let caveRock = null;
        function rock() {
            if (caveRock) {
                return caveRock;
            }
            caveRock = o.nature.rockMaterial(0x837d72, o.mossTop, { object: false, mossScale: 0.55 });
            caveRock.vertexColors = true;
            return (caveRock = Parts.daylit(caveRock));
        }

        terrain.places.list.forEach(function (place) {
            if (!/cave|mine|colliery|firetemple/i.test(place.kind)) {
                return;
            }
            const plan = place.kind === "cliffCave" ? place.room : place.kind === "cave" ? CAVES[place.index] : place.kind;
            const field = new CaveField(place, plan, o.ground, terrain.noise), root = new THREE.Group();
            field.obstacles = [];
            root.position.set(place.x, place.h, place.z);
            root.rotation.y = place.rot;
            root.updateMatrixWorld(true);
            root.visible = false;
            group.add(root);
            const scene = InselAdventure.PlaceScenes.read(THREE, o.scenes[place.id], mats, o.models);
            field.obstacles = scene.obstacles;
            caves.push({ place: place, field: field, root: root, scene: scene, built: false });
            field.openings().forEach(function (o) {
                const inner = field.toWorld(o.from[0], o.from[1]), outer = field.toWorld(o.to[0], o.to[1]);
                doors.push([inner.x, inner.z, outer.x, outer.z, place.h + o.sill, o.r0, o.r1, o.flare]);
            });
        });

        function build(cave) {
            cave.built = true;
            const geometry = Parts.caveGeometry(THREE, cave.field, (low ? 0.6 : 0.36) * (cave.field.plan.large ? 1.25 : 1)), mesh = new THREE.Mesh(geometry, rock());
            mesh.castShadow = mesh.receiveShadow = true;
            cave.root.add(mesh);
            const inside = cave.inside = new THREE.Group(), scene = cave.scene;
            inside.add(scene.group);
            scene.paintings.forEach(function (p) {
                inside.add(Parts.decal(THREE, geometry, p.at, p.rot, p.width, p.height, Parts.paintingMaterial(THREE, p.picture)));
            });
            if (cave.place.kind === "colliery") {
                works = worksOf(cave);
            }
            inside.traverse(function (m) {
                m.castShadow = false;
            });
            const pool = cave.field.plan.pool;
            if (pool) {
                const water = new THREE.Mesh(new THREE.CircleGeometry(pool[3] * 1.12, 40), new THREE.MeshStandardMaterial({ color: 0x0d3a40, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.82, emissive: 0x0b4a4a, emissiveIntensity: 0.35 }));
                water.rotation.x = -Math.PI / 2;
                water.position.set(pool[1], pool[2] + 0.12, pool[0]);
                inside.add(water);
                cave.pool = { x: cave.field.toWorld(pool[1], pool[0]).x, z: cave.field.toWorld(pool[1], pool[0]).z, r: pool[3] };
            }
            cave.root.add(inside);
            if (cave.place.kind === "firetemple") {
                fires = InselAdventure.FireTemple.create(THREE, { cave: cave, log: log, reducedMotion: o.reducedMotion });
            }
        }

        /* Veins and the fall of rock in the great mine: both are work for the pickaxe. */
        let works = null, fires = null;
        function worksOf(cave) {
            const field = cave.field, fall = cave.scene.until[RelicLog.FALL], at = field.toWorld(fall.x, fall.z);
            cave.inside.add(fall.group);
            return {
                veins: cave.scene.veins.map(function (v) {
                    const p = field.toWorld(v.x, v.z), q = field.toWorld(v.x + v.nx, v.z + v.nz);
                    return { x: p.x, y: cave.place.h + v.y, z: p.z, nx: q.x - p.x, nz: q.z - p.z, ore: v.ore, kind: InselAdventure.WildAbilities.Vein.of(v.ore) };
                }),
                fall: { x: at.x, z: at.z, y: cave.place.h + fall.y + 1.2, mesh: fall.group, block: fall.obstacles[0], hits: 0, field: field }
            };
        }

        /** Weathered letters on a board or a wall. */
        function signMesh(text, width, height, dark) {
            const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 128;
            const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")); g.font = "bold 92px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = dark ? "rgba(38,28,20,.86)" : "rgba(214,178,96,.82)"; g.fillText(text, 512, 66, 1000);
            g.globalCompositeOperation = "destination-out"; for (let i = 0; i < 260; i++) {
                g.globalAlpha = 0.5; g.beginPath(); g.arc((i * 397) % 1024, (i * 71) % 128, 1 + i % 5, 0, 7); g.fill();
            }
            const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
            return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: map, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
        }
        function writeSigns(list, group) {
            list.forEach(function (s) {
                const sign = signMesh(phrase(s.phrase), s.width, s.height, s.dark);
                sign.position.fromArray(s.at); sign.quaternion.copy(s.turn); group.add(sign);
            });
        }
        /** What stands at a site, from its file. */
        function furnishSite(site) {
            const scene = site.scene, root = site.root;
            [scene.group, scene.far].forEach(function (g) {
                g.traverse(function (/** @type {any} */ m) {
                    m.castShadow = m.receiveShadow = true;
                });
            });
            root.add(levelsOf(scene.group, scene.far));
            scene.solids.forEach(site.solid);
            writeSigns(scene.signs, root);
            if (scene.plants.length) {
                root.add(Parts.bushes(THREE, o.nature.geo.shrub, mats.leaf, scene.plants));
            }
        }

        /** Simpler from so many metres beyond its edge, there it differs by about a pixel. */
        const SIMPLER = low ? 60 : 100;
        /** Two groups of a site, or of a part of it that moves, of which the nearer or the simpler one is drawn. */
        function levelsOf(/** @type {any} */ near, /** @type {any} */ far) {
            const ball = new THREE.Box3().setFromObject(near).getBoundingSphere(new THREE.Sphere());
            return InselAdventure.FarShapes.both(THREE, near, far, SIMPLER + ball.center.length() + ball.radius);
        }
        /** The rock face of the great sea cliff with its shrubs, just in front of the ground, which is too coarse for a wall. @param {any} material */
        function buildCliff(material) {
            const at = terrain.places.coastPoint(terrain.places.cliff, 0, 0), root = new THREE.Group();
            const scene = InselAdventure.PlaceScenes.read(THREE, o.scenes.cliff, Object.assign({ cliff: material }, mats), o.models, undefined, low), rock = (low ? scene.far : scene.group).children[0];
            rock.castShadow = rock.receiveShadow = true;
            /* A single sheet would shade itself in fine stripes where the sun
               grazes it: for the shadow it stands a little further back. */
            rock.customDepthMaterial = new THREE.MeshDepthMaterial({ polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 24 });
            rock.name = "cliff";
            root.position.set(at.x, 0, at.z);
            root.rotation.y = Math.atan2(Math.cos(at.theta), Math.sin(at.theta));
            root.add(rock, Parts.bushes(THREE, o.nature.geo.shrub, mats.leaf, scene.plants));
            group.add(root);
            api.cliffMesh = rock;
        }
        /* Temple, fortress, village, ship and the settlement of the miners. */
        const sites = [];
        /** @type {any} */
        let gate = null;
        const SIGHT = { relic: [160, 380], flotsam: [220, 480], capsized: [1100, 2000], balloon: [340, 900], other: [420, 1300] };   // seen from: low, better
        terrain.places.list.forEach(function (place) {
            if (/cave|mine|colliery|firetemple/i.test(place.kind)) {
                return;
            }
            /* Village and ships count heights from the sea, the others from their ground. */
            const base = /temple|fortress|settlement|firesite|relic|balloon/.test(place.kind) ? place.h : 0, root = new THREE.Group();
            function world(x, z) {
                return { x: place.x + x * place.uz + z * place.ux, z: place.z - x * place.ux + z * place.uz };
            }
            function groundAt(x, z) {
                const p = world(x, z); return o.ground(p.x, p.z) - base;
            }
            root.position.set(place.x, base, place.z);
            root.rotation.y = place.rot;
            const site = {
                /* What the people of the sun left in the woods is of a few forms only, each a file. */
                scene: InselAdventure.PlaceScenes.read(THREE, o.scenes[place.kind === "relic" ? "relic-" + place.form : place.id], mats, o.models, groundAt, true),
                levels: levelsOf, place: place, base: base, root: root, world: world, low: low, THREE: THREE, tree: o.tree, ground: groundAt,
                solid: function (b) {
                    const p = world(b.x, b.z); return boxes.add({ x: p.x, z: p.z, hx: b.hx, hz: b.hz, rot: place.rot + b.rot, y0: base + b.y0, y1: base + b.y1, y2: b.y2 == null ? null : base + b.y2 });
                }
            };
            furnishSite(site);
            const shut = site.scene.until[RelicLog.GATE];
            if (shut) {
                const before = world(shut.x, shut.z);
                shut.group.traverse(function (m) {
                    m.castShadow = m.receiveShadow = true;
                });
                root.add(shut.group);
                gate = { mesh: shut.group, x: before.x, z: before.z, at: base + shut.y, box: site.solid(shut.solids[0]), open: 0 };
            }
            if (place.kind === "balloon") {
                InselAdventure.Balloon.hang(site);
                writeSigns(site.scene.parts.basket.signs, site.scene.parts.basket.group);
            }
            group.add(root);
            sites.push(site);
        });

        const made = {};
        /** A model with the materials of the places, one mesh for every surface. */
        function model(name) {
            if (!made[name]) {
                made[name] = InselAdventure.PlaceScenes.read(THREE, o.models.file(name), mats).group;
                made[name].traverse(function (m) {
                    m.castShadow = m.receiveShadow = true;
                });
            }
            return made[name].clone();
        }
        /* Finds: small models that vanish when they are taken. */
        InselAdventure.Relics.able().forEach(function (/** @type {any} */ relic) {
            const Kind = relic.constructor;
            let cave = caves.filter(function (c) {
                return c.place.id === Kind.place;
            })[0];
            const site = sites.filter(function (s) {
                return s.place.id === Kind.place;
            })[0];
            if (!cave && !site) {
                return;
            }
            if (site) {
                cave = { scene: site.scene, place: { h: site.base, rot: site.place.rot }, field: { toWorld: site.world, floorLocal: site.ground } };
            }
            /* Where the file of the place has it, else where its class says. */
            const drawn = cave.scene && cave.scene.finds[relic.id];
            const at = drawn ? [drawn.x, drawn.y, drawn.z] : Kind.at;
            if (!at) {
                throw new Error("Thing \"" + relic.id + "\": the scene file of " + Kind.place + " has no mark for it (find), and the class does not say where it is (at).");
            }
            const x = at[0], z = at[at.length - 1], y = at.length > 2 ? at[1] : cave.field.floorLocal(x, z), world = cave.field.toWorld(x, z);
            const /** @type {any} */ find = { relic: relic, x: world.x, y: cave.place.h + y, z: world.z, mesh: null };
            if (Kind.model) {
                find.mesh = model(Kind.model);
                find.mesh.position.set(find.x, find.y, find.z);
                find.mesh.rotation.y = cave.place.rot + (drawn ? drawn.rot : 0);
                find.mesh.visible = false;
                group.add(find.mesh);
            }
            finds.push(find);
        });

        const slots = o.doors.value;
        let current = null, checked = { x: 1e9, z: 1e9 };
        const Atmosphere = InselAdventure.Atmosphere;
        /** The closed gate can be examined like a find. */
        const gateFind = gate && { gate: true, relic: { id: RelicLog.GATE, stays: true, title: phrase("places.gateThreeSuns") }, x: gate.x, y: gate.at + 1, z: gate.z };
        const fallFind = { gate: true, relic: { id: RelicLog.FALL, stays: true, title: phrase("places.collapsedTunnel") }, x: 0, y: 0, z: 0 };
        function fallOpen() {
            return log.has(RelicLog.FALL);
        }
        function gone(find) {
            return !find.relic.stays && log.has(find.relic.id);
        }

        /* What is worth a mark on the map; caves only once somebody stands there. */
        const MARKED = ["cave", "cave1", "cave2", "mine", "cliffCave2", "settlement", "firesite", "firetemple", "colliery", "village", "fortress", "ship", "capsized", "flotsam", "balloon"];
        const sights = terrain.places.list.filter(function (p) {
            return MARKED.indexOf(p.id) >= 0;
        }).map(function (p) {
            const small = /cave/i.test(p.kind);
            if (p.kind === "settlement") {
                return { id: p.id, name: phrase("sights.names." + p.id), x: p.x + p.ux * 52, z: p.z + p.uz * 52, y: null, r: 48, found: false, late: true };
            }
            if (p.kind === "firesite") {
                return { id: p.id, name: phrase("sights.names." + p.id), x: p.x + p.ux * 44, z: p.z + p.uz * 44, y: null, r: 46, found: false, late: true };
            }
            if (p.kind === "flotsam") {
                return { id: p.id, name: phrase("sights.names." + p.id), x: p.x - p.ux * 22, z: p.z - p.uz * 22, y: null, r: 36, found: false, late: true };
            }
            /* Far out at sea: seeing it is enough, "seen" is from how far and up to which height of it one looks. */
            if (p.kind === "capsized") {
                return { id: p.id, name: phrase("sights.names." + p.id), x: p.x, z: p.z, y: null, r: 60, seen: { from: 900, top: 8 }, found: false, late: true };
            }
            if (p.kind === "balloon") {
                return { id: p.id, name: phrase("sights.names." + p.id), x: p.x, z: p.z, y: null, r: 24, found: false, late: true };
            }
            if (p.kind === "colliery" || p.kind === "firetemple") {
                const deep = caves.filter(function (c) {
                    return c.place === p;
                })[0].field.toWorld(p.kind === "colliery" ? -4 : 0, p.kind === "colliery" ? -90 : -84);
                return { id: p.id, name: phrase("sights.names." + p.id), x: deep.x, z: deep.z, y: p.h, r: 9, found: false, late: true };
            }
            return { id: p.id, name: phrase("sights.names." + p.id), x: p.x, z: p.z, y: small ? p.h : null, r: small ? 13 : p.kind === "mine" ? 22 : 60, found: false };
        });

        const api = {
            sights: sights.filter(function (s) {
                return !s.late;
            }),
            /** Sights that came later; saved games know them by their number, so the newest is last. */
            lateSights: sights.filter(function (s) {
                return s.late && !s.seen;
            }).concat(sights.filter(function (s) {
                return s.seen;
            })),
            /** An empty kit for models out of the materials of the places. */
            model: model,
            /**
             * Vein or fall of rock in front of somebody underground: { x, y, z, nx,
             * nz, ore or fall }; null when there is nothing for a pickaxe.
             */
            workHere: function (x, y, z, heading) {
                let best = null, bestD = 2.6;
                const fx = Math.sin(heading), fz = Math.cos(heading);
                if (!works) {
                    return null;
                }
                works.veins.forEach(function (v) {
                    const d = Math.hypot(v.x - x, v.z - z);
                    if (d < bestD && Math.abs(v.y - y - 1.3) < 2 && (d < 0.8 || ((v.x - x) * fx + (v.z - z) * fz) / d > 0.35)) {
                        bestD = d; best = v;
                    }
                });
                const f = works.fall, d = Math.hypot(f.x - x, f.z - z);
                if (!best && !fallOpen() && d < InselAdventure.MinePlan.FALL.reach && Math.abs(f.y - y - 1.2) < 2 && ((f.x - x) * fx + (f.z - z) * fz) / d > 0.35) {
                    const k = (d - Math.min(1.5, d - 0.3)) / d;
                    best = { x: f.x + (x - f.x) * k, z: f.z + (z - f.z) * k, y: f.y, nx: -fx, nz: -fz, fall: true, left: InselAdventure.MinePlan.FALL.hits - f.hits };
                }
                return best;
            },
            /** One blow at the fall of rock; true when the way is free. */
            clearFall: function (blows) {
                works.fall.hits += blows;
                if (works.fall.hits < InselAdventure.MinePlan.FALL.hits) {
                    return false;
                }
                log.add(RelicLog.FALL);
                checked.x = 1e9;
                return true;
            },
            /** Fire held to a bowl in the temple of fire: "lit", "open", "wrong" or "same". */
            lightBowl: function (id) {
                return fires.light(id);
            },
            /** A new game: what was only begun is undone. */
            reset: function () {
                if (fires) {
                    fires.reset();
                } checked.x = 1e9;
            },
            /** Circles { x, z, r } without undergrowth. */
            glades: sites.filter(function (s) {
                return s.glade;
            }).map(function (s) {
                const p = s.world(s.glade[0], s.glade[1]); return { x: p.x, z: p.z, r: s.glade[2] };
            }),
            group: group, log: log, boxes: boxes, caves: caves, finds: finds,
            /** Cave whose open space holds these feet, if any. */
            caveAt: function (x, z, y) {
                for (let i = 0; i < caves.length; i++) {
                    if (caves[i].field.contains(x, z, y)) {
                        return caves[i];
                    }
                }
                return null;
            },
            /** Heat from the lava lakes in the hall of the fire temple. */
            lavaHeat: function (x, y, z) {
                const cave = caves.filter(function (c) {
                    return c.place.kind === "firetemple";
                })[0];
                if (!cave) {
                    return { heat: 0, touch: false, distance: 99 };
                }
                const local = cave.field.toLocal(x, z), up = y - cave.place.h;
                if (local.z > -60 || local.z < -112 || Math.abs(local.x) > 18 || up < -14 || up > 2) {
                    return { heat: 0, touch: false, distance: 99 };
                }
                return InselAdventure.TemplePlan.heatAt(local.x, local.z, up);
            },
            /** Ground under feet at height y: cave floor, deck or null for terrain. */
            floorAt: function (x, z, y) {
                const cave = api.caveAt(x, z, y), top = boxes.floorAt(x, z, y);
                if (!cave) {
                    return top;
                }
                const floor = cave.field.floorAt(x, z, y);
                return cave.field.toLocal(x, z).z < 1.5 || o.ground(x, z) > floor ? floor : top;
            },
            resolve: function (x, z, y, radius, tall) {
                let at = boxes.resolve(x, z, y, radius, tall);
                caves.forEach(function (c) {
                    at = c.field.keepOut(at.x, at.z, y, radius, tall);
                });
                const cave = api.caveAt(at.x, at.z, y);
                if (!cave) {
                    return at;
                }
                const l = cave.field.toLocal(at.x, at.z);
                cave.field.obstacles.forEach(function (c) {
                    const dx = l.x - c[0], dz = l.z - c[1], d = Math.hypot(dx, dz), min = c[2] + radius;
                    if (d < min && d > 0.001) {
                        l.x = c[0] + dx / d * min; l.z = c[1] + dz / d * min;
                    }
                });
                at = cave.field.toWorld(l.x, l.z);
                return cave.field.resolve(at.x, at.z, y, radius) || at;
            },
            /** Inside rock or under a roof: no rain, closer camera. */
            inside: function (x, z, y) {
                const cave = api.caveAt(x, z, y);
                if (cave) {
                    return cave.field.toLocal(x, z).z < -1.2 ? cave : null;
                }
                const roof = boxes.ceilingAt(x, z, y + 1);
                return roof !== null ? { roof: roof } : null;
            },
            /** Where the eyes of somebody standing at (px, pz) can be: clear of the rock of a cave. */
            eyesAt: function (at, px, pz, feet) {
                const cave = api.caveAt(px, pz, feet);
                return cave ? cave.field.keepOff(at.x, at.y, at.z, CLEAR) : at;
            },
            /** How far a camera may go from a point along a direction. */
            sight: function (x, y, z, dx, dy, dz, distance) {
                const near = caves.filter(function (c) {
                    return c.field.near(x, z, distance) && Math.abs(y - c.place.h) < 16;
                });
                for (let d = 0.4; d < distance; d += 0.2) {
                    const px = x + dx * d, py = y + dy * d, pz = z + dz * d;
                    if (!boxes.open(px, py, pz, 0.12)) {
                        return d - 0.3;
                    }
                    for (let i = 0; i < near.length; i++) {
                        const l = near[i].field.toLocal(px, pz);
                        if (l.z < 0.5 && py < o.ground(px, pz) + 0.5 && !near[i].field.open(px, py, pz, CLEAR)) {
                            return Math.max(0.3, d - 0.3);
                        }
                    }
                }
                return distance;
            },
            /** No grass where the ground is cut away. */
            bare: function (x, z) {
                for (let i = 0; i < doors.length; i++) {
                    const d = doors[i], ax = d[2] - d[0], az = d[3] - d[1], t = ((x - d[0]) * ax + (z - d[1]) * az) / (ax * ax + az * az);
                    if (t > 0 && t < 1 && Math.hypot(x - d[0] - ax * t, z - d[1] - az * t) < d[5] + (d[6] - d[5]) * t + 0.9) {
                        return true;
                    }
                }
                return false;
            },
            /**
             * Openings to the outside that the camera at a point in a cave could see
             * (see CaveField.exitsFrom); null when it is outside or near an opening.
             */
            exitsFrom: function (x, y, z) {
                for (let i = 0; i < caves.length; i++) {
                    const field = caves[i].field;
                    if (!field.near(x, z) || Math.abs(y - caves[i].place.h) > 16 || !field.contains(x, z, y - 0.9)) {
                        continue;
                    }
                    const l = field.toLocal(x, z), exits = field.exitsFrom(x, y, z);
                    /* In the daylight things outside still throw their shadows. */
                    return exits && exits.length && field.daylight(l.x, y - caves[i].place.h, l.z) > 0.12 ? null : exits;
                }
                return null;
            },
            /** Closest find within reach. */
            nearestFind: function (x, y, z) {
                let best = null, bestD = 2.3;
                finds.forEach(function (f) {
                    const d = Math.hypot(f.x - x, f.z - z);
                    if (d < (f.relic.stays ? 3.0 : bestD) && Math.abs(f.y - y - 0.6) < 1.9 && !(f.relic.stays && log.has(f.relic.id)) && !gone(f)) {
                        if (!best || d < bestD) {
                            best = f; bestD = Math.min(bestD, d);
                        }
                    }
                });
                if (!best && works && !fallOpen() && Math.hypot(works.fall.x - x, works.fall.z - z) < InselAdventure.MinePlan.FALL.reach && Math.abs(works.fall.y - y - 1.2) < 2) {
                    fallFind.x = x; fallFind.z = z; fallFind.y = y; return fallFind;
                }
                if (!best && fires) {
                    best = fires.nearest(x, y, z);
                }
                if (!best && gateFind && !log.has(RelicLog.GATE) && Math.hypot(gate.x - x, gate.z - z) < 2.6 && Math.abs(gate.at - y) < 1.5) {
                    return gateFind;
                }
                return best;
            },
            poolNear: function (x, z, y) {
                for (let i = 0; i < caves.length; i++) {
                    const p = caves[i].pool; if (p && Math.hypot(p.x - x, p.z - z) < p.r + 1.2 && Math.abs(y - caves[i].place.h) < 7) {
                        return p;
                    }
                }
                return null;
            },
            take: function (find) {
                log.add(find.relic.id); if (find.mesh && !find.relic.stays) {
                    find.mesh.visible = false;
                }
            },
            /** Daylight at the player, for sounds, hints and the torch. */
            daylight: function () {
                return current && current.depth ? current.day : 1;
            },
            update: function (x, y, z, dt) {
                if (gate) {
                    const wide = log.has(RelicLog.GATE) ? 1 : 0;
                    if (gate.open !== wide) {
                        gate.open = clamp(gate.open + (wide ? (dt || 0) / 4 : -1), 0, 1);
                        gate.mesh.position.y = -2.44 * gate.open;
                        gate.box.off = gate.open > 0.7;
                    }
                }
                if (works) {
                    const f = works.fall, list = f.field.obstacles, there = list.indexOf(f.block), shut = !fallOpen();
                    if (shut !== there >= 0) {
                        if (shut) {
                            list.push(f.block); f.hits = 0;
                        } else {
                            list.splice(there, 1);
                        }
                    }
                    f.mesh.visible = shut;
                }
                let best = null, bestD = 1e9, i;
                for (i = 0; i < caves.length; i++) {
                    const d = Math.hypot(caves[i].place.x - x, caves[i].place.z - z) + Math.abs(caves[i].place.h - y) * 0.5; if (d < bestD) {
                        bestD = d; best = caves[i];
                    }
                }
                const cave = Atmosphere.cave;
                current = null;
                if (best && bestD < (best.field.plan.large ? 125 : 70)) {
                    const b = best.field.bounds, l = best.field.toLocal(x, z), inside = best.field.contains(x, z, y);
                    cave.set([best.place.x, best.place.z, best.place.ux, best.place.uz, best.place.h + b.y0 - 1, best.place.h + b.y1, Math.max(b.x1, -b.x0), -b.z0, best.field.plan.windows ? 12 : 5, best.field.plan.paths[0].length > 4 ? 0.14 : 0]);
                    current = { depth: inside && l.z < 0 ? -l.z : 0, day: best.field.daylight(l.x, y - best.place.h + 1, l.z) };
                } else {
                    cave[7] = 0;
                }
                if (!o.reducedMotion && dt) {
                    const wind = o.wind(); sites.forEach(function (s) {
                        if (s.sway && s.root.visible) {
                            s.sway(dt, wind.blow, wind.x, wind.z);
                        }
                    });
                }
                if (fires) {
                    fires.update(x, y, z, dt, !!current && best.place.kind === "firetemple" && (current.depth > 0 || bestD < 14));
                }
                if (Math.hypot(x - checked.x, z - checked.z) < 3) {
                    return;
                }
                checked = { x: x, z: z };
                caves.forEach(function (c) {
                    const d = Math.hypot(c.place.x - x, c.place.z - z);
                    c.root.visible = d < (low ? 260 : 900);
                    if (c.inside) {
                        c.inside.visible = d < (c.field.plan.large ? 130 : 80);
                    }
                });
                sites.forEach(function (s) {
                    s.root.visible = Math.hypot(s.place.x - x, s.place.z - z) < (SIGHT[s.place.kind] || SIGHT.other)[low ? 0 : 1];
                });
                finds.forEach(function (f) {
                    if (f.mesh) {
                        f.mesh.visible = !gone(f) && Math.hypot(f.x - x, f.z - z) < 60;
                    }
                });
                doors.sort(function (a, b) {
                    return Math.hypot(a[2] - x, a[3] - z) - Math.hypot(b[2] - x, b[3] - z);
                });
                for (i = 0; i < slots.length / 2; i++) {
                    const s = doors[i]; if (s) {
                        slots[i * 2].set(s[0], s[1], s[2], s[3]); slots[i * 2 + 1].set(s[4], s[5], s[6], s[7]);
                    }
                }
            },
            /** Builds everything; called once while the game loads. */
            buildAll: function () {
                caves.forEach(function (c) {
                    if (!c.built) {
                        build(c);
                    }
                });
                const face = o.nature.rockMaterial(0x8d877b, o.mossTop, { object: false, mossScale: 0.45 });
                face.vertexColors = true;
                buildCliff(face);
                checked.x = 1e9;
            },
            refresh: function () {
                checked.x = 1e9;
            }
        };
        return api;
    }

    InselAdventure.Places = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
