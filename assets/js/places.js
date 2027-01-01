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
    const Parts = InselAdventure.PlaceParts;
    /* The drawn rock is coarser than the cave's formula: a camera closer than this looks through it. */
    const CLEAR = 0.32;
    const CaveField = InselAdventure.Interiors.CaveField, SolidBoxes = InselAdventure.Interiors.SolidBoxes, RelicLog = InselAdventure.RelicLog;
    const { Hollow, Stands, OnMap, LavaHall, HangsInTree } = InselAdventure.SiteAbilities;
    const { Fixtures, FixtureAbilities: { Opened, ClearedWithPick, OpenedByFires, GivesWay } } = InselAdventure;

    /* ---------- The whole ---------- */
    /**
     * o: { terrain, scenes (files of assets/scenes by place), models (ModelStore), nature, sandMap, mossTop, quality, ground(x, z),
     * memory (see data/memory.js), shrubGeometry, doors (uniform for the ground shader),
     * tree: { geo, bark, leaves(colour), wind(material, strength, height) },
     * wind(): { blow, x, z } strength and direction right now }.
     */
    function create(THREE, o) {
        const terrain = o.terrain, group = new THREE.Group(), boxes = new SolidBoxes(), log = new RelicLog();
        const mats = Parts.materials(THREE, o.nature, o.mossTop, o.sandMap), low = o.quality === "low", caves = [], finds = [], doors = [], /** @type {any[]} */ veins = [], /** @type {any[]} */ barriers = [];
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

        terrain.places.able(Hollow).forEach(function (place) {
            const field = new CaveField(place, place.get(Hollow).plan, o.ground, terrain.noise), root = new THREE.Group();
            field.obstacles = [];
            root.position.set(place.x, place.h, place.z);
            root.rotation.y = place.rot;
            root.updateMatrixWorld(true);
            root.visible = false;
            group.add(root);
            const scene = InselAdventure.PlaceScenes.read(THREE, o.scenes[place.scene], mats, o.models);
            field.obstacles = scene.obstacles;
            caves.push({ place: place, field: field, root: root, scene: scene, built: false });
            field.openings().forEach(function (o) {
                const inner = field.toWorld(o.from[0], o.from[1]), outer = field.toWorld(o.to[0], o.to[1]);
                doors.push([inner.x, inner.z, outer.x, outer.z, place.h + o.sill, o.r0, o.r1, o.flare]);
            });
        });

        /** The rock of a cave and what is painted on it. */
        function raiseWalls(/** @type {any} */ cave) {
            const cell = (o.memory.caveCell || (low ? 0.6 : 0.36)) * (cave.field.plan.large ? 1.25 : 1);
            const geometry = Parts.caveGeometry(THREE, cave.field, cell), mesh = new THREE.Mesh(geometry, rock());
            mesh.castShadow = mesh.receiveShadow = true;
            cave.root.add(mesh);
            cave.walls = [mesh].concat(cave.scene.paintings.map(function (/** @type {any} */ p) {
                const painting = Parts.decal(THREE, geometry, p.at, p.rot, p.width, p.height, Parts.paintingMaterial(THREE, p.picture));
                painting.castShadow = false;
                cave.inside.add(painting);
                return painting;
            }));
        }
        /** Gives the memory of the walls back. */
        function dropWalls(/** @type {any} */ cave) {
            cave.walls.forEach(function (/** @type {any} */ mesh, /** @type {number} */ i) {
                mesh.removeFromParent();
                mesh.geometry.dispose();
                if (i) {   // the rock is the same material everywhere
                    if (mesh.material.map) {
                        mesh.material.map.dispose();
                    }
                    mesh.material.dispose();
                }
            });
            cave.walls = null;
        }
        function build(cave) {
            cave.built = true;
            const inside = cave.inside = new THREE.Group(), scene = cave.scene;
            inside.add(scene.group);
            const field = cave.field, place = cave.place;
            scene.veins.forEach(function (/** @type {any} */ v) {
                const p = field.toWorld(v.x, v.z), q = field.toWorld(v.x + v.nx, v.z + v.nz);
                veins.push({ x: p.x, y: place.h + v.y, z: p.z, nx: q.x - p.x, nz: q.z - p.z, ore: v.ore, kind: InselAdventure.WildAbilities.Vein.of(v.ore) });
            });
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
            /* What bars a gallery is a round obstacle of the cave as long. */
            const mine = barriersOf(place, scene, place.h, inside, (field.plan.bowls || []).map(function (/** @type {any} */ b) {
                const p = field.toWorld(b.x, b.z);
                return { id: b.id, x: p.x, y: place.h + field.floorLocal(b.x, b.z) + 1.08, z: p.z };
            }), function (/** @type {any} */ shown) {
                const list = field.obstacles, stones = shown.obstacles;
                return function (/** @type {boolean} */ on) {
                    stones.forEach(function (/** @type {any} */ stone) {
                        const there = list.indexOf(stone);
                        if (on && there < 0) {
                            list.push(stone);
                        } else if (!on && there >= 0) {
                            list.splice(there, 1);
                        }
                    });
                };
            });
            if (place.has(LavaHall)) {
                const lit = mine.filter(function (b) {
                    return b.thing.has(OpenedByFires);
                })[0];
                fires = InselAdventure.FireTemple.create(THREE, { cave: cave, fires: lit && lit.thing.get(OpenedByFires), reducedMotion: o.reducedMotion });
            }
        }

        let /** @type {any} */ fires = null;
        /**
         * The gates and the like of a place (until in its scene file), each with its class in fixtures/.
         * base: height its file counts from; root: where they are drawn; block(shown): gives the function that bars the way or frees it.
         * @param {any} place @param {any} scene @param {number} base @param {any} root @param {any[]} bowls @param {(shown: any) => (on: boolean) => void} block
         */
        function barriersOf(place, scene, base, root, bowls, block) {
            return Object.keys(scene.until).map(function (id) {
                const Kind = Fixtures.get(id), shown = scene.until[id], at = place.toWorld(shown.x, shown.z);
                if (!Kind || !Fixtures.ability(id, Opened)) {
                    throw new Error("assets/scenes/" + place.scene + ".glb: until says \"" + id + "\", but nothing in assets/js/fixtures/ with that id can be opened.");
                }
                const thing = new Kind({ x: at.x, y: base + shown.y, z: at.z, rot: place.rot, log: log, bowls: bowls });
                const barrier = { thing: thing, opened: thing.get(Opened), way: thing.get(GivesWay), group: shown.group, block: block(shown) };
                root.add(shown.group);
                barriers.push(barrier);
                return barrier;
            });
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
        /* What stands under the open sky. */
        const sites = [];
        terrain.places.able(Stands).forEach(function (place) {
            const base = place.get(Stands).base, root = new THREE.Group(), world = place.toWorld.bind(place);
            function groundAt(x, z) {
                const p = world(x, z); return o.ground(p.x, p.z) - base;
            }
            root.position.set(place.x, base, place.z);
            root.rotation.y = place.rot;
            const site = {
                scene: InselAdventure.PlaceScenes.read(THREE, o.scenes[place.scene], mats, o.models, groundAt, true),
                levels: levelsOf, place: place, base: base, root: root, world: world, low: low, THREE: THREE, tree: o.tree, ground: groundAt,
                solid: function (b) {
                    const p = world(b.x, b.z); return boxes.add({ x: p.x, z: p.z, hx: b.hx, hz: b.hz, rot: place.rot + b.rot, y0: base + b.y0, y1: base + b.y1, y2: b.y2 == null ? null : base + b.y2 });
                }
            };
            furnishSite(site);
            barriersOf(place, site.scene, base, root, [], function (shown) {
                shown.group.traverse(function (/** @type {any} */ m) {
                    m.castShadow = m.receiveShadow = true;
                });
                const walls = shown.solids.map(site.solid);
                return function (on) {
                    walls.forEach(function (/** @type {any} */ wall) {
                        wall.off = !on;
                    });
                };
            });
            if (place.has(HangsInTree)) {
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
        function gone(find) {
            return !find.relic.stays && log.has(find.relic.id);
        }

        /* What is worth a mark on the map; caves only once somebody stands there. */
        const sights = terrain.places.able(OnMap).filter(function (p) {
            return p.entry.onMap !== false;
        }).map(function (p) {
            return p.get(OnMap).mark(phrase("sights.names." + p.id));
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
             * nz, ore or clears (ClearedWithPick) }; null when there is nothing for a pickaxe.
             */
            workHere: function (x, y, z, heading) {
                let best = null, bestD = 2.6;
                const fx = Math.sin(heading), fz = Math.cos(heading);
                veins.forEach(function (v) {
                    const d = Math.hypot(v.x - x, v.z - z);
                    if (d < bestD && Math.abs(v.y - y - 1.3) < 2 && (d < 0.8 || ((v.x - x) * fx + (v.z - z) * fz) / d > 0.35)) {
                        bestD = d; best = v;
                    }
                });
                /* A vein comes first. */
                barriers.forEach(function (b) {
                    const f = b.thing, d = Math.hypot(f.x - x, f.z - z);
                    if (!best && f.has(ClearedWithPick) && !b.opened.open && b.opened.reached(x, y, z) && ((f.x - x) * fx + (f.z - z) * fz) / d > 0.35) {
                        const k = (d - Math.min(1.5, d - 0.3)) / d;
                        best = { x: f.x + (x - f.x) * k, z: f.z + (z - f.z) * k, y: f.y + 1.2, nx: -fx, nz: -fz, clears: b.opened, left: b.opened.left };
                    }
                });
                return best;
            },
            /** A new game: what was only begun is undone. */
            reset: function () {
                barriers.forEach(function (b) {
                    b.opened.reset();
                });
                checked.x = 1e9;
            },
            /** Circles { x, z, r } without undergrowth. */
            glades: terrain.places.able(HangsInTree).map(function (place) {
                return place.get(HangsInTree).glade;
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
                    return c.place.has(LavaHall);
                })[0];
                if (!cave) {
                    return { heat: 0, touch: false, distance: 99 };
                }
                const local = cave.field.toLocal(x, z), up = y - cave.place.h;
                if (!cave.place.get(LavaHall).holds(local.x, up, local.z)) {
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
                for (let i = 0; i < barriers.length && !best; i++) {
                    best = barriers[i].opened.near(x, y, z);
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
                barriers.forEach(function (b) {
                    b.way.step(b.opened.open, dt || 0);
                    b.group.position.y = b.way.lift;
                    b.group.visible = b.way.seen;
                    b.block(b.way.bars);
                });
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
                    fires.update(x, y, z, dt, !!current && best.place.has(LavaHall) && (current.depth > 0 || bestD < 14));
                }
                if (Math.hypot(x - checked.x, z - checked.z) < 3) {
                    return;
                }
                checked = { x: x, z: z };
                caves.forEach(function (c) {
                    const d = Math.hypot(c.place.x - x, c.place.z - z), within = o.memory.caves;
                    if (within && c.built && !c.walls && d < within[0] + c.field.reach) {
                        raiseWalls(c);
                    } else if (within && c.walls && d > within[1] + c.field.reach) {
                        dropWalls(c);
                    }
                    c.root.visible = d < (low ? 260 : 900);
                    if (c.inside) {
                        c.inside.visible = d < (c.field.plan.large ? 130 : 80);
                    }
                });
                sites.forEach(function (s) {
                    s.root.visible = Math.hypot(s.place.x - x, s.place.z - z) < s.place.get(Stands).settings.seen[low ? 0 : 1];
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
            /** Builds everything; called once while the game loads. pause: lets the browser clear away what the last cave left over, a few hundred megabytes in all. @param {() => Promise<void>} pause */
            buildAll: async function (pause) {
                for (const c of caves) {
                    if (!c.built) {
                        build(c);
                        if (!o.memory.caves) {
                            raiseWalls(c);
                            await pause();
                        }
                    }
                }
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
