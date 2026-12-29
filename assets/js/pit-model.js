/**
 * Insel Adventure - dug pits.
 *
 * A pit is a real hollow: the terrain shader leaves out the ground inside it
 * (see GroundCover.surface) and this model fills the gap with an earth bowl,
 * a crumbly rim, the heap of dug-out soil, clods and torn roots (parts/soil). A planted
 * pit is filled in again and shows a low mound of loose earth; a pit the
 * player filled in without planting leaves a flat brown patch of loose
 * earth with clods, so the spot stays visible for good.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp, smooth = MathUtils.smooth;
    const tools = InselAdventure.NatureModels.textureTools;
    const RADIUS = 0.78, DEPTH = 0.62;
    /** Middle of the heap from the middle of the pit (m). */
    const HEAP_AT = 1.68;

    /** Scanned soil; its height frays the outer edge into crumbs, like the painted one. */
    function scannedSoil(THREE, scan) {
        const data = new Uint8Array(scan[0].length), n = Math.sqrt(data.length / 4);
        for (let i = 0; i < data.length; i += 4) {
            for (let k = 0; k < 3; k++) {
                data[i + k] = scan[0][i + k];
            }
            /* Never quite 0: the vertex alpha of closed earth (8, see Soup) has to lift it over the alpha test. */
            data[i + 3] = 255 * Math.max(0.08, clamp01(0.55 + (scan[1][i] / 255 - 0.5) * 1.1));
        }
        return { map: tools.dataTexture(THREE, data, n, n, true), bump: tools.dataTexture(THREE, scan[1], n, n, false) };
    }
    let shared = null;
    function materials(THREE) {
        if (shared) {
            return shared;
        }
        const photos = InselAdventure.PhotoScans && InselAdventure.PhotoScans.surfaces;
        const soil = photos ? scannedSoil(THREE, photos.pixels.soil) : tools.paintSurface(THREE, 256, 256, function (u, v, texel) {
            /* Lumps with dark gaps between them, fine crumbs on top. */
            const lumps = Math.abs(tools.tileFbm(u, v, 14, 14, 2, 811) - 0.5) * 2, fine = tools.tileFbm(u, v, 44, 44, 3, 841);
            const broad = tools.tileFbm(u, v, 3, 3, 3, 821), crumbs = clamp01(0.30 + Math.sqrt(lumps) * 0.45 + (fine - 0.5) * 0.9);
            const stone = smooth(0.74, 0.86, tools.tileFbm(u, v, 21, 21, 1, 831)) * 0.6;
            const tone = 0.42 + crumbs * 0.80 + (broad - 0.5) * 0.35;
            texel[0] = mix(tone * 0.78, 0.80, stone * 0.7);
            texel[1] = mix(tone * 0.76, 0.78, stone * 0.7);
            texel[2] = mix(tone * 0.74, 0.74, stone * 0.7);
            texel[3] = crumbs + stone * 0.4;
            /* With the vertex alpha this frays the outer edge into crumbs. */
            texel[4] = 0.55 + (crumbs - 0.5) * 0.9;
        });
        shared = {
            soil: new THREE.MeshLambertMaterial({
                map: soil.map, bumpMap: soil.bump,
                bumpScale: 3, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide
            }),
            leaf: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
        };
        return shared;
    }

    /**
     * Sand or gravel as it lies around the pit: the texture of the terrain on
     * the walls and the heap, its colour in the vertices. scale is the size of
     * the texture and gain the brightness GroundCover gives it.
     */
    function looseSurface(THREE, ground, y) {
        const sandy = y < 2.7, key = sandy ? "sand" : "gravel", mats = materials(THREE);
        if (!mats[key]) {
            mats[key] = new THREE.MeshStandardMaterial({
                map: ground.textures[key], vertexColors: true, roughness: 0.98, metalness: 0, envMapIntensity: 0.10, side: THREE.DoubleSide
            });
        }
        return { material: mats[key], scale: sandy ? 1 / 4.2 : 1 / 2.7, gain: sandy ? 1.5 : 2.4 };
    }

    /** Shape of one pit: height above the ground by offset from its middle.
        depthScale > 1 is a pit deepened while digging for water, side the
        direction in which the soil was thrown (without: by the seed). */
    function shapeOf(seed, depthScale, side) {
        const depth = DEPTH * (depthScale || 1);
        const r = tools.randomSource(seed), p1 = r() * 6.283, p2 = r() * 6.283;
        let heapAngle = r() * 6.283;
        if (side != null) {
            heapAngle = side;
        }
        const hx = Math.cos(heapAngle) * HEAP_AT, hz = Math.sin(heapAngle) * HEAP_AT;
        function edge(a) {
            return RADIUS * (1 + 0.07 * Math.sin(a * 3 + p1) + 0.05 * Math.sin(a * 5 + p2));
        }
        function patchEdge(a) {
            return RADIUS * 1.22 * (1 + 0.13 * Math.sin(a * 3 + p1) +
        0.09 * Math.sin(a * 5 + p2) + 0.05 * Math.sin(a * 8 + p1 * 2));
        }
        function rough(x, z) {
            return Math.sin(x * 9.1 + p1) * Math.sin(z * 8.3 + p2) + 0.6 * Math.sin(x * 17 - z * 13 + p2);
        }
        function heap(x, z) {
            /* Steep, slightly long pile along the edge of the pit. */
            let along = (x - hx) * -Math.sin(heapAngle) + (z - hz) * Math.cos(heapAngle), away = (x - hx) * Math.cos(heapAngle) + (z - hz) * Math.sin(heapAngle);
            along += 0.10 * Math.sin(away * 5 + p1); away += 0.07 * Math.sin(along * 6 + p2);
            const d = Math.hypot(along / 1.15, away / 0.78);
            if (d >= 1) {
                return 0;
            }
            /* Shovel by shovel: two rounded tops and a slope of loose soil. */
            const top = 0.40 * smooth(1, 0.12, d) * (0.86 + 0.14 * Math.cos(along * 5 + p1));
            return top + 0.022 * (rough(x * 1.6, z * 1.6) + rough(z * 2.9, x * 2.9)) * smooth(1, 0.7, d);
        }
        return {
            p1: p1, p2: p2, side: heapAngle, edge: edge, rough: rough, heap: heap,
            open: function (x, z) {
                const d = Math.hypot(x, z) / edge(Math.atan2(z, x));
                const rim = 0.045 * smooth(0.92, 1.08, d) * smooth(1.6, 1.1, d);
                return -depth * (1 - smooth(0.52, 1.0, d)) + rim + Math.max(0, heap(x, z)) + 0.02 * rough(x, z) * smooth(1.7, 1.1, d);
            },
            /* Covered again after planting: a low mound of loose soil. */
            filled: function (x, z) {
                const d = Math.hypot(x, z) / edge(Math.atan2(z, x));
                return 0.17 * smooth(1.25, 0.2, d) + 0.018 * rough(x, z) * smooth(1.25, 0.8, d);
            },
            /* Filled in without planting: a flat, slightly raised patch
               of loose earth over the old footprint, wider and more
               ragged than the pit mouth, with shovel ridges on top. */
            patchEdge: patchEdge,
            patch: function (x, z) {
                const d = Math.hypot(x, z) / patchEdge(Math.atan2(z, x));
                const ridge = 0.016 * Math.sin(x * 6.5 + z * 2.0 + p1) *
          smooth(1.0, 0.35, d);
                return 0.075 * smooth(1.12, 0.22, d) + ridge +
          0.020 * rough(x, z) * smooth(1.12, 0.65, d);
            }
        };
    }

    function Soup() {
        this.pos = []; this.uv = []; this.col = []; this.idx = [];
    }
    Soup.prototype.point = function (p, uv, c) {
        this.pos.push(p[0], p[1], p[2]); this.uv.push(uv[0], uv[1]); this.col.push(c[0], c[1], c[2], c[3] == null ? 9 : c[3] * 4);
        return this.pos.length / 3 - 1;
    };
    Soup.prototype.mesh = function (THREE, material) {
        const g = MeshTools.bufferGeometry(THREE, { position: this.pos, uv: this.uv, color: this.col }, this.idx, { color: 4 });
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, material);
        m.receiveShadow = true;
        return m;
    };
    /** Earth disc around the origin that follows the ground and a height map. */
    function earth(soup, rings, segments, ground, height, tone, scale) {
        scale = scale || 0.62;
        const climb = scale === 0.62 ? 0.35 : scale;
        for (let i = 0; i < rings.length; i++) {
            for (let k = 0; k <= segments; k++) {
                const a = k / segments * 6.28319, d = rings[i](a), x = Math.cos(a) * d, z = Math.sin(a) * d, y = height(x, z);
                /* Bring the texture up steep walls instead of stretching it. */
                soup.point([x, ground(x, z) + y, z], [x * scale + y * climb * Math.cos(a), z * scale + y * climb * Math.sin(a)], tone(x, y, z, i / (rings.length - 1)));
                if (i && k < segments) {
                    const n = segments + 1, q = soup.pos.length / 3 - 1;
                    soup.idx.push(q, q - n, q - n + 1, q, q - n + 1, q + 1);
                }
            }
        }
    }
    /**
     * A shape from parts/soil at that place. side: metres of its unit in every direction,
     * tone: its colour, shift: moves the picture of the soil, so that no two look alike.
     * @param {any} soup @param {any} shape @param {number[]} at @param {number} turn @param {number[]} side
     * @param {number[]} tone @param {number} shift
     */
    function put(soup, shape, at, turn, side, tone, shift) {
        const place = shape.attributes.position, uv = shape.attributes.uv, paint = shape.attributes.color, first = soup.pos.length / 3, c = Math.cos(turn), s = Math.sin(turn);
        for (let i = 0; i < place.count; i++) {
            const x = place.getX(i) * side[0], z = place.getZ(i) * side[2];
            soup.point([at[0] + x * c + z * s, at[1] + place.getY(i) * side[1], at[2] - x * s + z * c], [uv.getX(i) + shift, uv.getY(i) + shift * 3],
                [tone[0] * paint.getX(i), tone[1] * paint.getY(i), tone[2] * paint.getZ(i)]);
        }
        for (let i = 0; i < shape.index.count; i++) {
            soup.idx.push(first + shape.index.getX(i));
        }
    }
    /** One of the clods of the file, turned at random. @param {any} soup @param {any} shapes @param {() => number} r @param {number[]} at @param {number} size @param {number[]} tone */
    function clod(soup, shapes, r, at, size, tone) {
        const names = Object.keys(shapes).filter(function (name) {
            return name.indexOf("clod") === 0;
        });
        put(soup, shapes[names[Math.floor(r() * names.length)]], at, r() * 6.283, [size, size, size], tone, r());
    }

    /**
     * The ground around the mouth, in the material of the terrain itself, so
     * that no edge shows where the pit begins. World coordinates, because that
     * material reads its textures from them.
     */
    function apron(THREE, shape, options) {
        const o = options.origin, land = options.loose, pos = [], nor = [], col = [], cover = [], soft = [], relief = /** @type {number[]} */ ([]), idx = [], segments = 48;
        const rings = [0.99, 1.06, 1.15, 1.28, 1.45, 1.68, 1.95], n = segments + 1;
        function height(x, z) {
            const d = Math.hypot(x, z) / shape.edge(Math.atan2(z, x));
            return options.groundAt(x, z) + mix(shape.open(x, z) - Math.max(0, shape.heap(x, z)) + 0.014, -0.03, smooth(1.55, 1.95, d));
        }
        rings.forEach(function (f, i) {
            for (let k = 0; k <= segments; k++) {
                const a = k / segments * 6.28319, d = shape.edge(a) * f, x = Math.cos(a) * d, z = Math.sin(a) * d, skin = land.skin(o.x + x, o.z + z), e = 0.06;
                const nx = (height(x - e, z) - height(x + e, z)) / (2 * e), nz = (height(x, z - e) - height(x, z + e)) / (2 * e), l = Math.hypot(nx, 1, nz);
                /* Trodden and thrown over, still damp next to the hole. */
                const tone = mix(0.86, 1, smooth(1.0, 1.6, f));
                pos.push(o.x + x, o.y + height(x, z), o.z + z); nor.push(nx / l, 1 / l, nz / l);
                col.push(skin[0] * tone, skin[1] * tone, skin[2] * tone); cover.push(skin[3], skin[4], skin[5]);
                relief.push(land.relief ? land.relief(o.x + x, o.z + z) : 0);
                const kinds = land.soft ? land.soft(o.x + x, o.z + z) : null;
                soft.push(kinds ? kinds.mud : 0, kinds ? kinds.mire : 0, kinds ? kinds.bog : 0, kinds ? 1 - kinds.gravel : 1);
                if (i && k < segments) {
                    const q = i * n + k; idx.push(q, q - n, q - n + 1, q, q - n + 1, q + 1);
                }
            }
        });
        const g = MeshTools.bufferGeometry(THREE, { position: pos, normal: nor, color: col, aGround: cover }, idx);
        g.setAttribute("aSoft", new THREE.Float32BufferAttribute(soft, 4));
        g.setAttribute("aRelief", new THREE.Float32BufferAttribute(relief, 1));
        const mesh = new THREE.Mesh(g, land.material);
        mesh.position.set(-o.x, -o.y, -o.z);
        mesh.receiveShadow = true;
        return mesh;
    }

    /**
     * options: { seed, groundAt(x, z), depthScale, side, patch } with ground
     * height relative to the pit's origin. On sand and gravel also origin
     * { x, y, z } and loose { material (terrain), skin(x, z), textures }: then
     * the pit is made of the ground it lies in. shapes: the objects of parts/soil. The group's userData.heightAt gives the walkable height
     * above the ground, of an open pit userData.digging moves it while it is dug.
     */
    function create(THREE, options, filled) {
        const shape = shapeOf(options.seed, options.depthScale, options.side), r = tools.randomSource(options.seed + 9), ground = options.groundAt;
        const mats = materials(THREE), group = new THREE.Group(), soup = new Soup();
        let humus = [0.17, 0.115, 0.070], clay = [0.34, 0.225, 0.130], dry = [0.38, 0.28, 0.18];
        let brown = [0.30, 0.195, 0.105], paleBrown = [0.46, 0.33, 0.20], surface = mats.soil, scale = 0.62;
        if (options.loose) {
            /* The colour lying around: damp where it was just dug, darker below. */
            const own = looseSurface(THREE, options.loose, options.origin.y), skin = options.loose.skin(options.origin.x, options.origin.z).slice(0, 3);
            const damp = function (f) {
                return skin.map(function (c, i) {
                    return c * own.gain * f * [1, 0.965, 0.92][i];
                });
            };
            surface = own.material; scale = own.scale;
            humus = damp(0.80); clay = damp(0.60); dry = damp(0.92); brown = damp(0.70); paleBrown = damp(0.90);
        }
        const ring = function (f) {
            return function (a) {
                return shape.edge(a) * f;
            };
        };
        /** What moves while it is dug. @type {any} */
        let parts = null;
        if (filled && options.patch) {
            /* The brown patch a filled-in pit leaves behind: clearly
               darker and browner than grass or sand around it, ragged
               at the edge, clods of loose earth scattered over it. */
            const patchRing = function (f) {
                return function (a) {
                    return shape.patchEdge(a) * f;
                };
            };
            earth(soup, [0.001, 0.22, 0.42, 0.62, 0.80, 0.92, 1.02, 1.14].map(patchRing), 40,
                function (x, z) {
                    return ground(x, z) + 0.014;
                }, shape.patch,
                function (x, _y, z, edge) {
                    const t = clamp01(0.5 + shape.rough(x * 1.4, z * 1.4) * 0.55);
                    return brown.map(function (c, i) {
                        return mix(c, paleBrown[i], t);
                    }).concat(2 * smooth(1.04, 0.80, edge));
                }, scale);
            const patchClods = new Soup();
            for (let ci = 0; ci < 52; ci++) {
                const ca = r() * 6.283, cd = Math.sqrt(r()) * 0.92;
                const px = Math.cos(ca) * shape.patchEdge(ca) * cd;
                const pz = Math.sin(ca) * shape.patchEdge(ca) * cd;
                const size = 0.018 + r() * r() * 0.062;
                const shade = 0.72 + r() * 0.55;
                clod(patchClods, options.shapes, r,
                    [px, ground(px, pz) + shape.patch(px, pz) + size * 0.35, pz],
                    size, brown.map(function (c, i) {
                        return mix(c, paleBrown[i], r() * 0.7) * shade;
                    }));
            }
            const patchCrumbs = patchClods.mesh(THREE, surface);
            patchCrumbs.castShadow = true;
            group.add(patchCrumbs);
        } else if (filled) {
            earth(soup, [0.001, 0.25, 0.5, 0.75, 0.95, 1.1, 1.25].map(ring), 30, function (x, z) {
                return ground(x, z) + 0.012;
            }, shape.filled, function (_x, y, _z, edge) {
                const t = clamp01(y / 0.19); return humus.map(function (c, i) {
                    return mix(c * 0.9, dry[i] * 0.8, t);
                }).concat(2 * smooth(1.05, 0.72, edge));
            }, scale);
        } else {
            earth(soup, [0.001, 0.2, 0.38, 0.52, 0.62, 0.71, 0.79, 0.87, 0.94, 1.0, 1.07].concat(options.loose ? [] : [1.16, 1.3, 1.48, 1.68]).map(ring), 44, function (x, z) {
                return ground(x, z) + 0.012 * smooth(1.9, 1, Math.hypot(x, z));
            },
            function (x, z) {
                return Math.min(shape.open(x, z) - Math.max(0, shape.heap(x, z)), 0.2);
            }, function (x, y, z, edge) {
                /* Dark humus on top, paler clay below, little light at the bottom. */
                const deep = clamp01(-y / (DEPTH * (options.depthScale || 1))), layer = smooth(0.22, 0.40, deep + 0.04 * shape.rough(x, z)), light = mix(1, 0.34, Math.pow(deep, 0.8));
                if (options.loose) {
                    edge = 0;
                }
                return humus.map(function (c, i) {
                    return mix(y > 0.03 ? mix(c, dry[i], 0.6) : c, clay[i], layer) * light;
                }).concat(2 * smooth(1.02, 0.72, edge));
            }, scale);
            const bowlPoints = soup.pos.length / 3, skirt = options.loose ? apron(THREE, shape, options) : null, lying = /** @type {any[]} */ ([]);
            if (skirt) {
                group.add(skirt);
            }
            /* The dug-out heap, pale and dry on top. */
            const heap = new Soup(), n = 40, reach = 2.55;
            let i, k;
            for (i = 0; i <= n; i++) {
                for (k = 0; k <= n; k++) {
                    const x = (i / n - 0.5) * 2 * reach, z = (k / n - 0.5) * 2 * reach, y = shape.heap(x, z);
                    const tone = mix(0.55, 1.05, smooth(0.0, 0.35, y)) * (0.92 + 0.08 * shape.rough(x * 1.7, z));
                    heap.point([x, ground(x, z) + y + (options.loose ? mix(-0.03, 0.02, smooth(0, 0.06, y)) : 0.02), z], [x * scale + y * 0.3, z * scale + y * 0.3], clay.map(function (c, j) {
                        return options.loose ? mix(mix(dry[j] * 1.08, clay[j] * 1.12, smooth(0.0, 0.07, y)), dry[j] * 1.02, smooth(0.08, 0.36, y)) * (0.93 + 0.07 * shape.rough(x * 1.7, z)) : mix(c, dry[j], 0.5) * tone;
                    }).concat(2 * smooth(0.0, 0.05, y)));
                    if (i < n && k < n) {
                        /* Only where the heap is. */
                        const cx = x + reach / n, cz = z + reach / n;
                        if (shape.heap(cx, cz) > 0 || y > 0) {
                            const q = i * (n + 1) + k; heap.idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1);
                        }
                    }
                }
            }
            const pile = heap.mesh(THREE, surface);
            pile.castShadow = true;
            group.add(pile);
            /* Clods rolled off the heap, some fell back into the pit. */
            const clods = new Soup();
            for (i = 0; i < (options.loose ? 34 : 70); i++) {
                const a = r() * 6.283, d = i < 7 ? r() * 0.4 : RADIUS * (1.02 + r() * 1.25), px = Math.cos(a) * d, pz = Math.sin(a) * d, size = 0.012 + r() * r() * r() * 0.055;
                const shade = (i < 7 ? 0.4 : 0.75) + r() * 0.3, pebble = r() < 0.18;
                lying.push({ first: clods.pos.length / 3, x: px, z: pz, size: size });
                clod(clods, options.shapes, r, [px, ground(px, pz) + shape.open(px, pz) + size * 0.4 + 0.01, pz], size, (pebble ? [0.44, 0.42, 0.38] : clay).map(function (c) {
                    return c * shade;
                }));
            }
            const crumbs = clods.mesh(THREE, surface);
            crumbs.castShadow = true;
            group.add(crumbs);
            parts = { around: bowlPoints, scale: scale, apron: skirt, pile: pile, crumbs: crumbs, clods: lying };
            /* Torn roots sticking out of the wall below the turf. */
            for (i = 0; !options.loose && i < 6; i++) {
                /* Its length lies along +z, here towards the middle of the pit. */
                const ra = r() * 6.283, from = shape.edge(ra) * 0.96, len = 0.12 + r() * 0.16, hand = r() < 0.5 ? -1 : 1;
                put(soup, options.shapes.root, [Math.cos(ra) * from, ground(0, 0) - 0.13 - i % 3 * 0.05, Math.sin(ra) * from], -ra - Math.PI / 2 + (r() - 0.5) * 0.5, [len * hand, 0.2, len], [1, 1, 1], 0);
            }
        }
        const bottom = soup.mesh(THREE, surface);
        group.add(bottom);
        group.userData.heightAt = filled && options.patch ? shape.patch
            : filled ? shape.filled : shape.open;
        /* For the ground shader: outline phases of the hole (see edge()). */
        group.userData.outline = [shape.p1, shape.p2];
        /* And where its mouth is while it is being dug: moved by x, z, and its width. */
        group.userData.mouth = [0, 0, 1];
        if (parts) {
            group.userData.digging = digging(group, shape, options, Object.assign(parts, { bowl: bottom }));
        }
        return group;
    }

    /* ---------- Digging ----------
       A new hole opens stroke by stroke. After every one its mouth is as wide as here, moved
       that far towards whoever digs (m), so deep (share of the depth), and so much of the heap is there. */
    /** @type {any} */
    const STROKES = [
        { width: 0.16, off: 0.28, depth: 0, heap: 0 }, { width: 0.50, off: 0.20, depth: 0.36, heap: 0.42 },
        { width: 0.78, off: 0.04, depth: 0.72, heap: 0.75 }, { width: 1, off: 0, depth: 1, heap: 1 }
    ];
    /** Seconds of one stroke: the ground gives way, the earth flies, the heap takes it in. */
    const GIVES = 0.32, FLIES = 0.6, LANDS = { from: 0.38, to: 0.8 };
    /** From the heap to whoever dug the hole: it is thrown to the right and a little ahead (pit-work.js). */
    const TO_DIGGER = Math.PI / 2 + Math.atan(0.35);

    /**
     * Moves the meshes of an open pit while it is being dug. Nothing is scaled: the bowl sinks and
     * widens, the heap grows from its middle as piles do, clods fly over and stay where they belong.
     * at(seconds, every): a new hole, one stroke every so many seconds; sink(from, seconds): the
     * bottom goes down from that share of its depth. Both return whether it is finished.
     * @param {any} group @param {any} shape @param {any} options
     * @param {{ bowl: any, around: number, scale: number, apron: any, pile: any, crumbs: any, clods: { first: number, x: number, z: number, size: number }[] }} parts
     */
    function digging(group, shape, options, parts) {
        const ground = options.groundAt, toward = shape.side + TO_DIGGER, /** @type {any} */ away = [Math.cos(toward), Math.sin(toward)], o = options.origin || { x: 0, y: 0, z: 0 };
        const whole = group.userData.heightAt;
        let now = STROKES[3], /** @type {any} */ kept = null;
        /** @param {any} mesh @param {string} name @returns {any} the numbers of an attribute */
        function values(mesh, name) {
            return mesh.geometry.attributes[name].array;
        }
        /** The shape when finished, to come back to. */
        function keep() {
            if (kept) {
                return;
            }
            kept = { meshes: [parts.bowl, parts.apron, parts.pile, parts.crumbs].filter(Boolean).map(function (mesh) {
                /* What is seen of it is judged by its full size. */
                mesh.geometry.computeBoundingSphere();
                return { mesh: mesh, position: values(mesh, "position").slice(), normal: values(mesh, "normal").slice() };
            }), uv: values(parts.bowl, "uv").slice(), heap: /** @type {number[]} */ ([]) };
            const pile = values(parts.pile, "position");
            for (let i = 0; i < pile.length; i += 3) {
                kept.heap.push(shape.heap(pile[i], pile[i + 2]));
            }
        }
        /** @param {any} mesh */
        function base(mesh) {
            return kept.meshes.find(function (/** @type {any} */ k) {
                return k.mesh === mesh;
            }).position;
        }
        /** @param {any} mesh @param {string[]} names */
        function changed(mesh, names) {
            names.forEach(function (name) {
                mesh.geometry.attributes[name].needsUpdate = true;
            });
        }
        /** The heap so far: with the same slope as later, so narrower at first. @param {number} full */
        function piled(full) {
            return Math.max(0, full - 0.42 * (1 - now.heap));
        }
        /** @param {number} x @param {number} z */
        function height(x, z) {
            const fromX = (x - away[0] * now.off) / now.width, fromZ = (z - away[1] * now.off) / now.width;
            return (shape.open(fromX, fromZ) - Math.max(0, shape.heap(fromX, fromZ))) * now.depth + piled(shape.heap(x, z));
        }
        /** Bowl and apron: every point goes with the mouth. @param {any} mesh @param {number} ox @param {number} oy @param {number} oz */
        function mouth(mesh, ox, oy, oz) {
            const from = base(mesh), to = values(mesh, "position");
            for (let i = 0; i < from.length; i += 3) {
                const x = from[i] - ox, z = from[i + 2] - oz, nx = away[0] * now.off + x * now.width, nz = away[1] * now.off + z * now.width;
                to[i] = ox + nx; to[i + 2] = oz + nz;
                to[i + 1] = oy + ground(nx, nz) + (from[i + 1] - oy - ground(x, z)) * (mesh === parts.bowl ? now.depth : 1);
            }
            changed(mesh, ["position"]);
        }
        function bowl() {
            mouth(parts.bowl, 0, 0, 0);
            /* The picture of the soil stays where it is while the walls move. */
            const at = values(parts.bowl, "position"), uv = values(parts.bowl, "uv"), climb = parts.scale === 0.62 ? 0.35 : parts.scale;
            for (let i = 0; i < parts.around; i++) {
                const x = at[i * 3], z = at[i * 3 + 2], y = at[i * 3 + 1] - ground(x, z), a = Math.atan2(z - away[1] * now.off, x - away[0] * now.off);
                uv[i * 2] = x * parts.scale + y * climb * Math.cos(a); uv[i * 2 + 1] = z * parts.scale + y * climb * Math.sin(a);
            }
            changed(parts.bowl, ["uv", "normal"]);
            parts.bowl.geometry.computeVertexNormals();
            if (parts.apron) {
                mouth(parts.apron, o.x, o.y, o.z);
            }
            group.userData.mouth = [away[0] * now.off, away[1] * now.off, now.width];
        }
        function heap() {
            const from = base(parts.pile), to = values(parts.pile, "position");
            for (let i = 0; i < kept.heap.length; i++) {
                const full = kept.heap[i], h = piled(full);
                /* Where nothing lies yet, it hides below the ground. */
                to[i * 3 + 1] = from[i * 3 + 1] - Math.max(0, full) + h - (now.heap < 1 ? 0.07 * (1 - smooth(0, 0.05, h)) : 0);
            }
            changed(parts.pile, ["position", "normal"]);
            parts.pile.geometry.computeVertexNormals();
        }
        /** @param {(index: number) => number} flown share of its way that a clod has behind it, below 0: not dug yet */
        function clods(flown) {
            const from = base(parts.crumbs), to = values(parts.crumbs, "position"), sx = away[0] * 0.25, sz = away[1] * 0.25;
            parts.clods.forEach(function (c, i, /** @type {any} */ all) {
                const p = Math.min(1, flown(i)), last = i + 1 < all.length ? all[i + 1].first : from.length / 3;
                /* In the air whole lumps, which burst when they land. */
                const size = p > 0 ? mix(2.4, 1, p) : 0, x = mix(sx, c.x, p), z = mix(sz, c.z, p), rest = c.size * 0.4 + 0.01, there = ground(c.x, c.z) + shape.open(c.x, c.z) + rest;
                const y = p <= 0 ? there - 1 : mix(ground(sx, sz) + 0.1, ground(c.x, c.z) + height(c.x, c.z) + rest, p) + 3 * p * (1 - p);
                for (let k = c.first * 3; k < last * 3; k += 3) {
                    to[k] = x + (from[k] - c.x) * size; to[k + 1] = y + (from[k + 1] - there) * size; to[k + 2] = z + (from[k + 2] - c.z) * size;
                }
            });
            changed(parts.crumbs, ["position"]);
        }
        function finish() {
            now = STROKES[3];
            kept.meshes.forEach(function (/** @type {any} */ k) {
                values(k.mesh, "position").set(k.position); values(k.mesh, "normal").set(k.normal);
                changed(k.mesh, ["position", "normal"]);
            });
            values(parts.bowl, "uv").set(kept.uv);
            changed(parts.bowl, ["uv"]);
            kept = null;
            group.userData.mouth = [0, 0, 1];
            group.userData.heightAt = whole;
            return true;
        }
        return {
            at: function (/** @type {number} */ seconds, /** @type {number} */ every) {
                keep();
                const last = STROKES.length - 2, stroke = Math.min(last, Math.floor(seconds / every)), since = seconds - stroke * every;
                if (stroke === last && since > Math.max(FLIES, LANDS.to)) {
                    return finish();
                }
                const from = STROKES[stroke], to = STROKES[stroke + 1], gives = smooth(0, GIVES, since);
                now = { width: mix(from.width, to.width, gives), off: mix(from.off, to.off, gives), depth: mix(from.depth, to.depth, gives), heap: mix(from.heap, to.heap, smooth(LANDS.from, LANDS.to, since)) };
                group.userData.heightAt = height;
                bowl(); heap();
                clods(function (i) {
                    return (seconds - i % (last + 1) * every) / (FLIES * (0.75 + 0.25 * (i * 0.618 % 1)));
                });
                return false;
            },
            sink: function (/** @type {number} */ from, /** @type {number} */ seconds) {
                keep();
                if (seconds >= GIVES) {
                    return finish();
                }
                now = { width: 1, off: 0, depth: mix(from, 1, smooth(0, GIVES, seconds)), heap: 1 };
                group.userData.heightAt = height;
                bowl(); clods(function () {
                    return 1;
                });
                return false;
            }
        };
    }

    /** Young apple shoot. shape: plants/seedling. @param {any} THREE @param {any} shape */
    function seedling(THREE, shape) {
        const m = new THREE.Mesh(shape, materials(THREE).leaf);
        m.castShadow = m.receiveShadow = true;
        m.position.y = 0.08;
        return m;
    }

    /**
     * Water surface of a seep pit: a still disc near the pit bottom
     * that rises and widens with the fill level (0..1). The caller
     * positions it at the pit origin; the disc carries its own height.
     */
    function waterSurface(THREE, level, depthScale) {
        const fill = clamp01(level);
        const bottom = -DEPTH * (depthScale || 1);
        const geo = new THREE.CircleGeometry(0.34 + 0.30 * fill, 26);
        const mat = new THREE.MeshStandardMaterial({
            color: 0x2e7fa8, transparent: true, opacity: 0.55 + 0.35 * fill,
            roughness: 0.15, metalness: 0
        });
        const disc = new THREE.Mesh(geo, mat);
        disc.rotation.x = -Math.PI / 2;
        disc.position.y = bottom + 0.10 + 0.34 * fill;
        disc.receiveShadow = true;
        return disc;
    }

    /** Earth for other models: vertex alpha below 1 frays it into crumbs. */
    function soil(THREE) {
        return materials(THREE).soil.clone();
    }

    InselAdventure.PitModel = {
        RADIUS: RADIUS, DEPTH: DEPTH, create: create, seedling: seedling, soil: soil,
        waterSurface: waterSurface
    };
})(typeof window !== "undefined" ? window : globalThis);
