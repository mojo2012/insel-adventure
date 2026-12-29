/**
 * Insel Adventure - the ground of the island: mesh, colours, cover, tiles and holes cut into it.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        var {
            clamp, lerp, smooth, terrain, H, VOLCANO, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_STEP, terrainHeights, vnoise, moisture, riverInfo, scene,
            photoScans, nature
        } = game;

        var groundTex = InselAdventure.GroundCover.textures(THREE, photoScans);
        /* Nearest open pits: x, z and outline phases; unused slots lie far away. */
        var pitUniform = { value: /** @type {any[]} */ ([]) };
        var pitMouths = { value: /** @type {any[]} */ ([]) };   // while a pit is being dug: moved by x, z, width up to 1
        for (var pitSlot = 0; pitSlot < 6; pitSlot++) {
            pitUniform.value.push(new THREE.Vector4(1e7, 1e7, 0, 0)); pitMouths.value.push(new THREE.Vector4(0, 0, 1, 0));
        }
        /* Cave mouths and windows: two entries each, see GroundCover.surface. */
        var doorUniform = { value: /** @type {any[]} */ ([]) };
        for (var doorSlot = 0; doorSlot < 16; doorSlot++) {
            doorUniform.value.push(new THREE.Vector4(1e7, 1e7, 1e7 + 1, 1e7));
        }
        /** Reserved for a village, temple, cave ...: nothing is planted or strewn. */
        function siteTaken(x, z, margin) {
            return terrain.places.reserved(x, z, margin || 0);
        }
        /* Ground colours and cover per terrain vertex, filled by island(). */
        var groundColors, groundAttrs, groundSoft, groundGeo, groundMaterial, groundTiles = [], trenchView = null;
        /* Metres from the camera at which the shadows of trees end and painted shade takes over. */
        var treeShade = { value: game.softwareRenderer ? -30 : 52 };
        var groundDetail = { value: (typeof game.groundDetail === "number" ? game.groundDetail : game.groundDetail === false ? 0 : 1) * 2 };   // 50 % on the slider is the old 100 %

        /* Island terrain: a fine mesh so ridges, gorges, cliffs and river banks read as real shapes. */
        (function island() {
            var size = TERRAIN_SIZE, seg = TERRAIN_SEG;
            var heights = terrainHeights;
            var row0 = seg + 1;
            var positions = new Float32Array(row0 * row0 * 3);
            var i, x, z, h;
            for (i = 0; i < row0 * row0; i++) {
                positions[i * 3] = -size / 2 + (i % row0) * TERRAIN_STEP;
                positions[i * 3 + 1] = heights[i];
                positions[i * 3 + 2] = -size / 2 + Math.floor(i / row0) * TERRAIN_STEP;
            }
            var indices = new Uint32Array(seg * seg * 6);
            var ii = 0;
            var stride = game.softwareRenderer ? 16 : 1;
            var tiles = [], tileSize = 88;
            for (var tz = 0; tz < seg; tz += tileSize) {
                for (var tx = 0; tx < seg; tx += tileSize) {
                    var tile = { from: ii, low: 1e9, high: -1e9, cell: { x: tx, z: tz, size: tileSize }, half: tileSize * TERRAIN_STEP / 2 };
                    tile.x = -size / 2 + tx * TERRAIN_STEP + tile.half; tile.z = -size / 2 + tz * TERRAIN_STEP + tile.half;
                    for (var iz2 = tz; iz2 < Math.min(seg, tz + tileSize); iz2 += stride) {
                        for (var ix2 = tx; ix2 < Math.min(seg, tx + tileSize); ix2 += stride) {
                            var a2 = iz2 * row0 + ix2, b2 = a2 + stride, c2 = a2 + row0 * stride, d2 = c2 + stride;
                            indices[ii++] = a2; indices[ii++] = c2; indices[ii++] = b2;
                            indices[ii++] = b2; indices[ii++] = c2; indices[ii++] = d2;
                            tile.low = Math.min(tile.low, heights[a2], heights[d2]); tile.high = Math.max(tile.high, heights[a2], heights[d2]);
                        }
                    }
                    tile.to = ii;
                    tiles.push(tile);
                }
            }
            var geo = groundGeo = new THREE.BufferGeometry();
            geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
            var p = geo.attributes.position;
            var colors = new Float32Array(p.count * 3);
            groundColors = colors;
            /* aGround: meadow, sand or gravel, and forest-floor amounts. */
            groundAttrs = new Float32Array(p.count * 3);
            var cSand = new THREE.Color(0xeed9a3), cSandWet = new THREE.Color(0xd9bd82);
            var cGrass = new THREE.Color(0x7c9450), cGrassDark = new THREE.Color(0x475f33);
            var cLush = new THREE.Color(0x5c8245), cDry = new THREE.Color(0xa99a62);
            var cRock = new THREE.Color(0x88837a), cRockDark = new THREE.Color(0x605c55);
            var cSnow = new THREE.Color(0xf4f7f7), cSea = new THREE.Color(0xcbb27e);
            var cFoam = new THREE.Color(0xffffff), cGravel = new THREE.Color(0xb8a888);
            var cBasalt = new THREE.Color(0x3a3633), cAsh = new THREE.Color(0x6e6862);
            var cWetBed = new THREE.Color(0x4d5a4a);
            var cMoss = new THREE.Color(0x49683a), cLichen = new THREE.Color(0xa9b189);
            var cScree = new THREE.Color(0x9a8f7a), cSoil = new THREE.Color(0x6b5638);
            var cAlpine = new THREE.Color(0x8f9558);
            var c = new THREE.Color(), cForest = new THREE.Color(0x4d4a2c);
            var step = size / seg, row = seg + 1;
            /* Forest cover on every fourth grid point, interpolated between. */
            var coverStep = 4, coverRow = Math.ceil(seg / coverStep) + 2, cover = new Float32Array(coverRow * coverRow);
            for (i = 0; i < cover.length; i++) {
                cover[i] = terrain.forestMaskAt(-size / 2 + (i % coverRow) * step * coverStep,
                    -size / 2 + Math.floor(i / coverRow) * step * coverStep);
            }
            function forestShade(gx, gz) {
                var fx = gx / coverStep, fz = gz / coverStep, x0 = Math.floor(fx), z0 = Math.floor(fz);
                var o = z0 * coverRow + x0;
                fx -= x0; fz -= z0;
                return lerp(lerp(cover[o], cover[o + 1], fx), lerp(cover[o + coverRow], cover[o + coverRow + 1], fx), fz);
            }
            for (i = 0; i < p.count; i++) {
                var gx = i % row, gz = Math.floor(i / row);
                x = -size / 2 + gx * step; z = -size / 2 + gz * step; h = heights[i];
                var hx = heights[i + (gx < seg ? 1 : -1)] - h;
                var hz = heights[i + (gz < seg ? row : -row)] - h;
                var slope = Math.hypot(hx, hz) / step;
                var moist = moisture(x, z);
                var n = 0.5 + 0.5 * vnoise(x * 0.012, z * 0.012);
                var patch = 0.5 + 0.5 * vnoise(x * 0.0035 + 61.0, z * 0.0035 + 17.0);
                var ri = riverInfo(x, z);
                var vdist = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
                if (h < -0.3) {
                    c.copy(cSea);
                } else if (h < 0.35) {
                    c.copy(cSandWet);
                } else if (h < 2.3) {
                    c.copy(cSand).lerp(cGrass, smooth(1.5, 2.6, h) * 0.5);
                } else {
                    c.copy(cGrass).lerp(cGrassDark, clamp(moist * 0.9 + 0.25, 0, 1) * 0.85);
                    if (moist < -0.18) {
                        c.lerp(cDry, clamp((-moist - 0.18) * 1.5, 0, 0.75));
                    }
                    c.lerp(cGrassDark, n * 0.30);
                    c.lerp(cDry, patch * patch * 0.22);
                    /* Meadow patches: lush and dry spots alternate over short distances. */
                    var meadowPatch = vnoise(x * 0.006 + 7.3, z * 0.006 + 3.1);
                    c.lerp(cDry, smooth(0.22, 0.85, meadowPatch) * 0.30 * (moist < 0 ? 1 : 0.45));
                    c.lerp(cLush, smooth(0.28, 0.9, -meadowPatch) * 0.32);
                    /* Lush green in the river floodplains. */
                    if (ri && !ri.dry && ri.dist < ri.valley + 40 && h < ri.bed + 26) {
                        c.lerp(cLush, smooth(ri.valley + 40, ri.valley * 0.35, ri.dist) * 0.65);
                    }
                    /* Tree line: higher ground becomes alpine and sparse. */
                    if (h > H(105)) {
                        c.lerp(cDry, smooth(H(105), H(150), h) * 0.45);
                    }
                    /* Mountain slopes: aspect, moisture, gullies and altitude break
                       the slope into moss, lichen, scree tongues, soil and dry
                       alpine grass instead of one flat tan wash. */
                    if (h > H(34)) {
                        var alpine = smooth(H(34), H(72), h);
                        var aspect = slope > 0.02 ? -(hx * 0.55 + hz * 0.83) / (slope * step) : 0;
                        var gully = 0.5 + 0.5 * vnoise(x * 0.017 + 31.0, z * 0.017 + 7.0);
                        var streak = 0.5 + 0.5 * vnoise(x * 0.045 + 13.0, z * 0.008 + 3.0);
                        var patch2 = 0.5 + 0.5 * vnoise(x * 0.006 + 47.0, z * 0.006 + 23.0);
                        c.lerp(cAlpine, alpine * smooth(0.45, 0.85, patch2) * (1 - smooth(0.4, 0.7, slope)) * 0.55);
                        c.lerp(cMoss, alpine * smooth(0.05, 0.5, moist + aspect * -0.25) *
              smooth(0.5, 0.85, gully) * (1 - smooth(0.45, 0.75, slope)) * 0.6);
                        c.lerp(cSoil, alpine * smooth(0.62, 0.92, gully) * (1 - smooth(0.5, 0.8, slope)) * 0.5);
                        c.lerp(cLichen, alpine * smooth(0.35, 0.65, slope) * smooth(0.55, 0.9, patch2) * 0.45);
                        c.lerp(cScree, alpine * smooth(0.28, 0.5, slope) * (1 - smooth(0.62, 0.9, slope)) *
              smooth(0.5, 0.88, streak) * 0.65);
                        c.lerp(cDry, alpine * smooth(0.3, 0.8, aspect) * 0.28);
                    }
                }
                /* Gravel and sand banks along the banks. */
                if (ri && ri.dist < ri.valley * 0.62 && h < ri.bed + 1.6 && h > -0.3) {
                    c.lerp(cGravel, 0.75);
                    /* Under water: dark wet gravel gives the water depth. */
                    if (!ri.dry && h < ri.bed + 0.9) {
                        c.lerp(cWetBed, 0.72);
                    }
                }
                if (slope > 0.85) {
                    c.lerp(cRock, smooth(0.85, 1.45, slope) * 0.94);
                    /* Darker and lighter rock on steep faces; the layers are the crags' (crags.js). */
                    var strata = 0.5 + 0.5 * vnoise(x * 0.031 + 17.0, z * 0.031 + 5.0);
                    c.lerp(cRockDark, strata * smooth(0.95, 1.6, slope) * 0.55);
                }
                if (h > H(120) && vdist > VOLCANO.r) {
                    c.lerp(cRock, smooth(H(120), H(160), h) * 0.75);
                }
                var snow = 0;
                if (h > H(150) && vdist > VOLCANO.r * 0.92 && slope < 0.85) {
                    /* Snow lies in hollows and on gentle ground; ribs stay bare. */
                    var drift = 26 * vnoise(x * 0.018 + 5.0, z * 0.018 + 29.0) + 14 * vnoise(x * 0.055, z * 0.055 + 12.0);
                    snow = smooth(H(150), H(190), h + H(drift)) * (1 - smooth(0.42, 0.72, slope));
                    c.lerp(cSnow, snow * 0.94);
                }
                /* Volcano: dark basalt, ash at the crater, no snow. */
                if (vdist < VOLCANO.r * 1.04 && h > 2.3) {
                    var vf = smooth(VOLCANO.r * 1.04, VOLCANO.r * 0.62, vdist);
                    c.lerp(cBasalt, vf * (0.45 + smooth(H(70), H(160), h) * 0.5));
                    if (vdist < VOLCANO.crater * 1.7) {
                        c.lerp(cAsh, smooth(VOLCANO.crater * 1.7, VOLCANO.crater * 0.5, vdist) * 0.55);
                    }
                    var ash = 0.5 + 0.5 * Math.sin(Math.atan2(z - VOLCANO.z, x - VOLCANO.x) * 23 + vdist * 0.02);
                    c.lerp(cRockDark, vf * ash * 0.30);
                }
                if (h > -0.28 && h < 0.38) {
                    c.lerp(cFoam, 0.5);
                }
                var v = 0.92 + n * 0.13;
                /* Streamed trees cast no shadows: darken the forest floor instead. */
                var shade = h > 2.2 ? forestShade(gx, gz) : 0;
                if (shade > 0) {
                    if (shade > 0.01) {
                        c.lerp(cForest, shade * 0.40);
                    }
                    v *= 1 - 0.14 * shade;
                }
                /* Scree instead of meadow where the cliff wall meets the ledge. */
                var scree = 0;
                if (terrain.places.cliffFoot(x, z)) {
                    var rise = 0;
                    for (var nb = 0; nb < 9; nb++) {
                        rise = Math.max(rise, heights[i + (nb % 3 - 1) + (Math.floor(nb / 3) - 1) * row] - h);
                    }
                    scree = smooth(2, 6, rise);
                    c.lerp(cRock, scree * 0.35);
                }
                colors[i * 3] = c.r * v; colors[i * 3 + 1] = c.g * v; colors[i * 3 + 2] = c.b * v;
                /* Meadow detail only where grass really grows: high on the mountains, too,
                   but not on beaches, truly steep faces, snow, bare volcano or river gravel. */
                var meadowAmt = smooth(1.7, 3.4, h) * (1 - smooth(H(196), H(248), h)) *
          (1 - smooth(2.6, 4.2, slope)) * (1 - snow);   // grass holds until nearly vertical
                /* The volcano is bare further up; its foot is as green as the land around. */
                if (vdist < VOLCANO.r) {
                    var foot = InselAdventure.GameData.planting.volcano.grass;
                    meadowAmt *= smooth(foot[0], foot[1], vdist / VOLCANO.r + 0.05 * vnoise(x * 0.021 + 9.0, z * 0.021 + 41.0));
                }
                if (ri && ri.dist < ri.valley * 0.62 && h < ri.bed + 1.6) {
                    meadowAmt *= 0.12;
                }
                var gritAmt = h < 2.3 ? 0.9 : 0;
                gritAmt = Math.max(gritAmt, smooth(0.36, 0.7, slope) * 0.85);
                if (ri && ri.dist < ri.valley * 0.62 && h < ri.bed + 1.6 && h > -0.3) {
                    gritAmt = Math.max(gritAmt, 0.9);
                }
                if (vdist < VOLCANO.r * 1.04 && h > 2.3) {
                    gritAmt = Math.max(gritAmt, smooth(VOLCANO.r * 1.04, VOLCANO.r * 0.62, vdist) * 0.7);
                }
                meadowAmt *= 1 - scree * 0.35;
                gritAmt = Math.max(gritAmt, scree * 0.9);
                if (h > H(150)) {
                    gritAmt *= 1 - smooth(H(150), H(178), h) * 0.85;
                }
                groundAttrs[i * 3] = meadowAmt;
                groundAttrs[i * 3 + 1] = gritAmt * (1 - meadowAmt);
                groundAttrs[i * 3 + 2] = shade * meadowAmt;
            }
            geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
            geo.setAttribute("aGround", new THREE.BufferAttribute(groundAttrs, 3));
            /* Mud, morass, bog and gravel, known once the rivers lie (layered below). */
            groundSoft = new THREE.BufferAttribute(new Uint8Array(p.count * 4), 4, true);
            geo.setAttribute("aSoft", groundSoft);
            geo.setAttribute("normal", new THREE.BufferAttribute(terrainNormals(row, step), 3));
            var terrainMat = new THREE.MeshStandardMaterial({
                vertexColors: true, roughness: 0.98, metalness: 0, envMapIntensity: 0.10
            });
            /* The hillside around a cave mouth is outside, see CAVE_GLSL. */
            terrainMat.defines = Object.assign({ OPEN_GROUND: "" }, terrainMat.defines);
            groundMaterial = terrainMat;
            /* The wind waves in the ground shader need the clock. */
            terrainMat.onBeforeRender = function () {
                var u = terrainMat.userData.groundTime;
                if (u) {
                    u.value = performance.now() / 1000;
                }
            };
            InselAdventure.GroundCover.surface(terrainMat, groundTex, pitUniform, doorUniform, treeShade, pitMouths, groundDetail);
            /* Cliffs get the same rock surface as the boulders. */
            InselAdventure.NatureModels.rock(terrainMat, nature.rockTextures,
                "(1.0 - smoothstep(0.80, 0.94, worldN.y)) * (1.0 - smoothstep(0.5, 0.9, vSoft.x))", H(118), { object: false });
            InselAdventure.VolcanoGround.dress(THREE, terrainMat, VOLCANO);
            /* Tiles share all vertices; only those in view are drawn. */
            tiles.forEach(function (tile) {
                var g = new THREE.BufferGeometry();
                ["position", "normal", "color", "aGround", "aSoft"].forEach(function (name) {
                    g.setAttribute(name, geo.attributes[name]);
                });
                g.setIndex(new THREE.BufferAttribute(indices.subarray(tile.from, tile.to), 1));
                g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tile.x, (tile.low + tile.high) / 2, tile.z),
                    Math.hypot(tile.half * 1.4143, (tile.high - tile.low) / 2) + 1);
                var m = new THREE.Mesh(g, terrainMat);
                m.receiveShadow = true;
                /* The dearest surface comes after everything that stands on it and hides it. */
                m.renderOrder = InselAdventure.DrawOrder.GROUND;
                scene.add(m);
                if (game.softwareRenderer) {
                    return;
                }
                var levels = [{ from: 0, geo: g }];
                [2, 4].forEach(function (stride) {
                    var coarse = new THREE.BufferGeometry();
                    Object.keys(g.attributes).forEach(function (name) {
                        coarse.setAttribute(name, g.attributes[name]);
                    });
                    coarse.setIndex(new THREE.BufferAttribute(new Uint32Array(InselAdventure.TerrainTiles.indices(tile.cell, row, stride)), 1));
                    coarse.boundingSphere = g.boundingSphere;
                    levels.push({ from: InselAdventure.TerrainTiles.reach(InselAdventure.TerrainTiles.error(tile.cell, row, stride, heights)), geo: coarse });
                });
                groundTiles.push({ cell: tile.cell, x: tile.x, z: tile.z, half: tile.half, mesh: m, levels: levels });
            });
        })();
        /** Distant ground gets by with fewer triangles. */
        /** Take one cell out of the finest ground, for a finer mesh in its place, or put it back. */
        function cutGround(key, open) {
            var gx = key % TERRAIN_SEG, gz = Math.floor(key / TERRAIN_SEG), row = TERRAIN_SEG + 1, a = gz * row + gx;
            var tile = groundTiles.find(function (t) {
                return gx >= t.cell.x && gx < t.cell.x + t.cell.size && gz >= t.cell.z && gz < t.cell.z + t.cell.size;
            });
            if (!tile) {
                return;
            }   // the software renderer has no fine ground
            var index = tile.levels[0].geo.index, from = ((gz - tile.cell.z) * tile.cell.size + gx - tile.cell.x) * 6;
            index.array.set(open ? [a, a, a, a, a, a] : [a, a + row, a + 1, a + 1, a + row, a + row + 1], from);
            index.addUpdateRange(from, 6);
            index.needsUpdate = true;
        }
        function updateGroundTiles(cx, cz) {
            groundTiles.forEach(function (t) {
                var away = Math.hypot(Math.max(0, Math.abs(cx - t.x) - t.half), Math.max(0, Math.abs(cz - t.z) - t.half));
                t.mesh.geometry = t.levels[InselAdventure.TerrainTiles.pick(t.levels, away)].geo;
            });
            if (trenchView) {
                trenchView.show(function (tx, tz) {
                    var tile = groundTiles.find(function (t) {
                        return t.cell.x === tx * t.cell.size && t.cell.z === tz * t.cell.size;
                    });
                    return !!tile && tile.mesh.geometry === tile.levels[0].geo;
                });
            }
        }
        function terrainNormals(row, step) {
            var normals = new Float32Array(row * row * 3);
            for (var i = 0; i < row * row; i++) {
                var gx = i % row, gz = Math.floor(i / row);
                var l = gx > 0 ? i - 1 : i, r = gx < row - 1 ? i + 1 : i, u = gz > 0 ? i - row : i, d = gz < row - 1 ? i + row : i;
                var nx = (terrainHeights[l] - terrainHeights[r]) / ((r - l) * step), nz = (terrainHeights[u] - terrainHeights[d]) / ((d - u) / row * step);
                var len = Math.hypot(nx, 1, nz);
                normals[i * 3] = nx / len; normals[i * 3 + 1] = 1 / len; normals[i * 3 + 2] = nz / len;
            }
            return normals;
        }

        return {
            groundTex, pitUniform, pitMouths, doorUniform, siteTaken, get groundColors() {
                return groundColors;
            },
            get groundAttrs() {
                return groundAttrs;
            }, get groundSoft() {
                return groundSoft;
            }, get groundGeo() {
                return groundGeo;
            },
            get groundMaterial() {
                return groundMaterial;
            }, get trenchView() {
                return trenchView;
            }, set trenchView(value) {
                trenchView = value;
            },
            cutGround, updateGroundTiles, terrainNormals, groundDetail
        };
    }

    InselAdventure.IslandGround = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.IslandGround;
    }
})(typeof window !== "undefined" ? window : globalThis);
