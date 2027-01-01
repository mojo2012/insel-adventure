/**
 * Insel Adventure - rocks in and by the sea.
 *
 * Sea stacks, rock arches, reefs that just break the surface, and big rocks
 * on the beach. Their shapes are files (assets/models/nature/sea-*). Everything is placed once from its own random sequence, so
 * the shared world sequence stays untouched, and drawn as instances in
 * sectors around the island. A foam ring marks where each rock meets the sea.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp;
    const tools = InselAdventure.NatureModels.textureTools;
    /** Beyond this distance (m) a sector shows its rocks with a quarter of the triangles. */
    const FAR = 260;
    /** Blocks, reefs and foam are only a few pixels beyond this distance (m). */
    const SMALL_FAR = 750;
    const SECTORS = 12;
    const ROUND = 26, ROUND_SMALL = 14;   // corners of a ring of foam: around large rocks, around those on the beach
    const SURF = 4;   // metres of foam around a wreck

    /** How far a rock reaches at the height of the sea, y = 0: a function of the angle around it. */
    function waterline(geometry) {
        const at = geometry.attributes.position, order = geometry.index, count = order ? order.count : at.count, cut = [];
        function corner(i) {
            return order ? order.getX(i) : i;
        }
        for (let i = 0; i < count; i++) {
            const p = corner(i), q = corner(i % 3 === 2 ? i - 2 : i + 1), y0 = at.getY(p), y1 = at.getY(q);
            if (y0 < 0 === y1 < 0) {
                continue;
            }
            const t = y0 / (y0 - y1), x = mix(at.getX(p), at.getX(q), t), z = mix(at.getZ(p), at.getZ(q), t);
            cut.push([Math.atan2(z, x), Math.hypot(x, z)]);
        }
        cut.sort(function (a, b) {
            return a[0] - b[0];
        });
        return function (angle) {
            const a = Math.atan2(Math.sin(angle), Math.cos(angle)), next = cut.findIndex(function (c) {
                return c[0] >= a;
            });
            const hi = cut[next < 0 ? 0 : next], lo = cut[next > 0 ? next - 1 : cut.length - 1], turn = 2 * Math.PI;
            const span = (hi[0] - lo[0] + turn) % turn;
            return span ? mix(lo[1], hi[1], (a - lo[0] + turn) % turn / span) : hi[1];
        };
    }

    function foamTexture(THREE) {
        const n = 128, data = new Uint8Array(n * n * 4);
        for (let i = 0; i < n * n; i++) {
            const u = (i % n) / n, v = Math.floor(i / n) / n;
            const cells = 1 - Math.abs(tools.tileFbm(u, v, 9, 9, 3, 1301) - 0.5) * 5, spray = tools.tileFbm(u, v, 24, 24, 2, 1311);
            data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255;
            data[i * 4 + 3] = 255 * clamp01(cells * 0.75 + spray * 0.55 - 0.18);
        }
        return tools.dataTexture(THREE, data, n, n, false);
    }

    /**
     * Decide what stands where. world: { terrain, clearOf(x, z) } where
     * clearOf keeps beaches, wrecks and landmarks free.
     * Returns [{ kind, x, y, z, r, h, turn, tilt }].
     */
    function plan(world) {
        const terrain = world.terrain, r = tools.randomSource(9173), rocks = [];
        const spawnAngle = Math.atan2(terrain.spawn.z, terrain.spawn.x);
        function at(angle, out) {
            const d = terrain.coastRadius(angle) + out;
            return { x: Math.cos(angle) * d, z: Math.sin(angle) * d };
        }
        function put(kind, p, size, height, more) {
            if (!world.clearOf(p.x, p.z, size)) {
                return;
            }
            const river = terrain.riverInfo(p.x, p.z);
            if (river && river.dist < 34 + size) {
                return;
            }
            rocks.push(Object.assign({ kind: kind, x: p.x, z: p.z, r: size, h: height, turn: r() * 6.283, tilt: 0 }, more));
        }
        function reef(angle, out, count, spread, big) {
            /* Long ridges of rock, roughly along the coast. */
            const run = (r() - 0.5) * 0.9, length = spread;
            for (let i = 0; i < count; i++) {
                const t = (r() - 0.5) * 2, side = (r() + r() - 1) * spread * 0.16;
                const a = angle + (t * length * Math.cos(run)) / terrain.coastRadius(angle);
                const s = (1.1 + Math.pow(r(), 2.2) * big) * (1 - 0.45 * Math.abs(t));
                put("reef", at(a, out + t * length * Math.sin(run) + side), s, s * (0.30 + r() * 0.42), { tilt: (r() - 0.5) * 0.5 });
            }
        }
        function group(angle, out, count, size, height) {
            for (let i = 0; i < count; i++) {
                const f = i ? 0.25 + r() * 0.45 : 1, away = i ? size * (1.6 + r() * 3.2) : 0, a = r() * 6.283, p = at(angle, out);
                p.x += Math.cos(a) * away; p.z += Math.sin(a) * away;
                put(!i && r() < 0.24 ? "arch" : "stack", p, size * f, height * f * (0.8 + r() * 0.4));
            }
            reef(angle, out - size, 5 + Math.floor(r() * 6), size * 4, size * 0.4);
        }
        const around_ = 26;
        let i, angle;
        for (i = 0; i < around_; i++) {
            angle = (i + r() * 0.8) / around_ * 6.283;
            /* Off the coast, within swimming distance or just beyond. */
            if (r() < 0.62) {
                group(angle, 45 + r() * 130, 2 + Math.floor(r() * 4), 5 + r() * 8, 11 + r() * 24);
            }
            if (r() < 0.75) {
                reef(angle + 0.09, 16 + r() * 60, 12 + Math.floor(r() * 14), 22 + r() * 34, 3.4);
            }
            /* Big rocks on the beach and in the surf. */
            if (r() < 0.8) {
                const place = angle + 0.16 * r(), count = 3 + Math.floor(r() * 6);
                for (let k = 0; k < count; k++) {
                    const s = 1.2 + Math.pow(r(), 1.8) * 4.2;
                    put("shore", at(place + (r() - 0.5) * 38 / terrain.coastRadius(place), -26 + r() * 40), s, s * (0.7 + r() * 0.4), { tilt: (r() - 0.5) * 0.4 });
                }
            }
        }
        /* Far out: large lonely rocks on the way to the horizon. */
        for (i = 0; i < 15; i++) {
            group(r() * 6.283, (260 + Math.pow(r(), 1.3) * 900), 1 + Math.floor(r() * 4), 12 + r() * 20, 26 + r() * 44);
        }
        /* A landmark for the first look at the sea from the starting beach. */
        const first = at(spawnAngle + 0.115, 150);
        put("arch", first, 13, 24, { turn: -spawnAngle + 0.5 });
        put("stack", at(spawnAngle + 0.135, 175), 9, 31);
        put("stack", at(spawnAngle + 0.095, 190), 5, 17);
        /* The "Albatros" lies against this one, see shipwreck() in terrain-places.js. */
        put("stack", at(spawnAngle - 0.17, 330), 14, 42);
        reef(spawnAngle + 0.085, 95, 16, 34, 3);
        reef(spawnAngle - 0.075, 70, 18, 40, 3.4);
        return rocks;
    }

    /**
     * Build all rocks. options: world (see plan), models (ModelStore), rockMaterial, and
     * addSolid(ax, az, bx, bz, radius) for those the player can reach; surf:
     * more places with foam.
     */
    function create(THREE, options) {
        const terrain = options.world.terrain, group = new THREE.Group();
        function shape(name) {
            return options.models.shape("nature/sea-" + name);
        }
        /** With the simple one for far away. */
        function both(name) {
            const g = shape(name);
            g.userData.far = InselAdventure.FarShapes.of(THREE, g);
            return g;
        }
        const stacks = [1, 2, 3, 4].map(function (n) {
                return both("stack-" + n);
            }), arch = both("arch"), edges = stacks.map(waterline);
        const detailed = [], small = [];
        function gap(ball, x, z) {
            return Math.hypot(ball.center.x - x, ball.center.z - z) - ball.radius;
        }
        const blocks = [1, 2, 3, 4].map(function (n) {
                return shape("boulder-" + n);
            }), low = shape("rock");
        const material = options.rockMaterial;
        material.vertexColors = true;
        const foamMap = foamTexture(THREE), buckets = {}, foams = {};
        let triangles = 0;
        const foamMaterial = new THREE.MeshLambertMaterial({ map: foamMap, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
        const tints = [0xffffff, 0xe9e4da, 0xdadfe2, 0xf0e4d0, 0xcfd2d0].map(function (c) {
            return new THREE.Color(c);
        });
        const rocks = plan(options.world), matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();

        function foamRing(sector, x, z, turn, width, edge, /** @type {number} */ corners = ROUND) {
            const soup = foams[sector] = foams[sector] || { pos: [], uv: [], col: [], nor: [], idx: [] }, n = corners, first = soup.pos.length / 3;
            for (let k = 0; k <= n; k++) {
                const a = k / n * 6.28319, r = edge(a), c = Math.cos(a - turn), s = Math.sin(a - turn);
                [[0.80, 1], [1.04, 0.95], [1 + width / r, 0]].forEach(function (band) {
                    const d = r * band[0];
                    soup.pos.push(x + c * d, 0.05, z + s * d); soup.nor.push(0, 1, 0);
                    soup.uv.push((x + c * d) / 7, (z + s * d) / 7); soup.col.push(1, 1, 1, band[1]);
                });
                if (k < n) {
                    for (let b = 0; b < 2; b++) {
                        const p = first + k * 3 + b;
                        soup.idx.push(p, p + 3, p + 1, p + 1, p + 3, p + 4);
                    }
                }
            }
        }
        rocks.forEach(function (rock, i) {
            const sector = Math.floor((Math.atan2(rock.z, rock.x) / 6.28319 + 0.5) * SECTORS) % SECTORS;
            const ground = terrain.groundHeightAt(rock.x, rock.z), wet = ground < 0.1;
            let shape, sx = rock.r, sy = rock.h, sz = rock.r, y = 0, name;
            const reach = Math.hypot(rock.x, rock.z) - terrain.coastRadius(Math.atan2(rock.z, rock.x)) < 110 + rock.r;
            const cos = Math.cos(rock.turn), sin = Math.sin(rock.turn);
            if (rock.kind === "stack") {
                name = "stack" + i % stacks.length; shape = stacks[i % stacks.length];
                /* On land the foot goes into the ground. */
                y = Math.max(0, ground);
                if (reach) {
                    options.addSolid(rock.x, rock.z, rock.x, rock.z, rock.r * 1.02);
                }
                if (wet) {
                    foamRing(sector, rock.x, rock.z, rock.turn, 1.6 + rock.r * 0.22, function (a) {
                        return rock.r * edges[i % edges.length](a);
                    });
                }
            } else if (rock.kind === "arch") {
                name = "arch"; shape = arch; sz = rock.r * 0.9;
                [-1, 1].forEach(function (side) {
                    const x = rock.x + side * cos * rock.r * 1.02, z = rock.z - side * sin * rock.r * 1.02;
                    if (reach) {
                        options.addSolid(x, z, x, z, rock.r * 0.50);
                    }
                    foamRing(sector, x, z, rock.turn, 1.8 + rock.r * 0.12, function () {
                        return rock.r * 0.50;
                    });
                });
            } else {
                /* Rounded blocks: reefs lie flat at the surface, others on the sand. */
                const big = rock.kind === "shore" && rock.r > 2.2, pick = i % blocks.length;
                name = big ? "block" + pick : "rock"; shape = big ? blocks[pick] : low;
                sx = rock.r * 1.15; sz = rock.r * 0.86;
                if (rock.kind === "reef") {
                    y = rock.h * 0.15 + 0.1 * Math.sin(i * 7) - Math.max(0, -ground - 2.5) * 0.04;
                } else {
                    y = Math.max(ground, -0.6) + rock.h * 0.20;
                }
                /* Deep water: pull the block down instead of letting it float. */
                if (rock.kind === "reef" && ground < y - sy) {
                    const top = y + sy; sy = (top - ground + 0.5) / 2; y = top - sy;
                }
                if (reach && y + sy > 0.35) {
                    options.addSolid(rock.x - cos * (sx - sz), rock.z + sin * (sx - sz), rock.x + cos * (sx - sz), rock.z - sin * (sx - sz), sz * 0.82);
                }
                if (wet) {
                    foamRing(sector, rock.x, rock.z, rock.turn, 0.9 + rock.r * 0.25, function (a) {
                        return 0.92 / Math.sqrt(Math.pow(Math.cos(a) / sx, 2) + Math.pow(Math.sin(a) / sz, 2));
                    });
                }
            }
            e.set(rock.tilt, rock.turn, rock.tilt * 0.6, "YXZ");
            matrix.compose(new THREE.Vector3(rock.x, y, rock.z), q.setFromEuler(e), new THREE.Vector3(sx, sy, sz));
            const key = sector + "|" + name + "|" + (rock.r > 11 ? "far" : "near"), bucket = buckets[key] = buckets[key] || { shape: shape, list: [] };
            bucket.list.push({ m: matrix.clone(), c: tints[(i * 7) % tints.length] });
        });
        /* Foam around other things out there: { x, z, turn, long, wide } (half axes), reach: how wide the foam is. */
        (options.surf || []).forEach(function (s) {
            foamRing(Math.floor((Math.atan2(s.z, s.x) / 6.28319 + 0.5) * SECTORS) % SECTORS, s.x, s.z, s.turn, s.reach || SURF, function (/** @type {number} */ a) {
                return 1 / Math.hypot(Math.cos(a) / s.long, Math.sin(a) / s.wide);
            }, s.reach ? ROUND_SMALL : ROUND);
        });
        Object.keys(buckets).forEach(function (key) {
            const bucket = buckets[key], mesh = new THREE.InstancedMesh(bucket.shape, material, bucket.list.length);
            bucket.list.forEach(function (item, i) {
                mesh.setMatrixAt(i, item.m); mesh.setColorAt(i, item.c);
            });
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.computeBoundingSphere();
            if (bucket.shape.userData.far) {
                detailed.push({ mesh: mesh, near: bucket.shape, far: bucket.shape.userData.far });
            } else {
                small.push(mesh);
            }
            triangles += bucket.shape.index.count / 3 * bucket.list.length;
            group.add(mesh);
        });
        Object.keys(foams).forEach(function (key) {
            const soup = foams[key];
            /* The lists are large and would stay in memory as long as the sea. */
            delete foams[key];
            const g = MeshTools.bufferGeometry(THREE, { position: soup.pos, normal: soup.nor, uv: soup.uv, color: soup.col }, soup.idx, { color: 4 });
            const mesh = new THREE.Mesh(g, foamMaterial);
            mesh.renderOrder = 3;
            g.computeBoundingSphere();
            small.push(mesh);
            group.add(mesh);
        });
        group.userData.rocks = rocks;
        group.userData.triangles = triangles;
        /** Choose the detail of every sector for a viewer at (x, z). */
        group.userData.look = function (x, z) {
            detailed.forEach(function (d) {
                d.mesh.geometry = gap(d.mesh.boundingSphere, x, z) > FAR ? d.far : d.near;
            });
            small.forEach(function (mesh) {
                mesh.visible = gap(mesh.boundingSphere || mesh.geometry.boundingSphere, x, z) < SMALL_FAR;
            });
        };
        group.userData.update = function (time) {
            foamMap.offset.set(Math.sin(time * 0.23) * 0.10 + time * 0.006, Math.cos(time * 0.19) * 0.10);
            foamMaterial.opacity = 0.78 + 0.16 * Math.sin(time * 0.9);
        };
        return group;
    }

    InselAdventure.SeaRocks = { plan: plan, create: create };
})(typeof window !== "undefined" ? window : globalThis);
